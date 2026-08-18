import type { RequestType } from '@aether/shared-types';
import { randomUUID } from 'node:crypto';
import type {
  OfficialDocumentationRecord,
  OllamaAnalysisResponse,
  UnderstandingResponse,
  WorkspaceGraphResponse,
} from '@aether/shared-types';
import * as vscode from 'vscode';

import { explainCode, type TeachingExplanation } from '../analysis/teachingEngine.js';
import { collectContext, type ContextCollectionResult } from '../context/contextCollector.js';
import { ActivityMonitor } from '../monitoring/activityMonitor.js';
import { evaluateTransmission } from '../security/transmissionPolicy.js';
import {
  ollamaChat,
  requestAssistance,
  searchKnowledge,
  validateContext,
} from '../services/apiClient.js';
import { readSettings } from '../services/settings.js';
import { readConsent } from '../state/consentStore.js';
import { DashboardState, type DashboardTab } from '../state/dashboardState.js';
export interface WorkspaceReviewSummary {
  eligibleFiles: number;
  filesReviewed: number;
  findings: number;
  intents: string[];
  skippedFiles: number;
  status: string;
}

export type AetherTab = DashboardTab;

interface DetectionSnapshot {
  blockedReason?: string;
  characters: number;
  diagnostics: unknown[];
  graph?: WorkspaceGraphResponse;
  redactions: number;
  scope: string;
  teaching: TeachingExplanation;
  understanding?: UnderstandingResponse;
  version: number;
}

export class AetherDashboard implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private activeRequest?: AbortController;
  private readonly state = new DashboardState<DetectionSnapshot>();
  private latestWorkspace?: WorkspaceReviewSummary;
  private latestDocumentation?: OfficialDocumentationRecord;
  private lifecycleState: {
    state: 'OFF' | 'STARTING' | 'READY' | 'STOPPING' | 'ERROR';
    message?: string;
  } = { state: 'OFF' };
  private readonly diagnostics = vscode.languages.createDiagnosticCollection('aether');

  public constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly monitor: ActivityMonitor,
  ) {}

  public show(tab: AetherTab = this.state.activeTab): void {
    this.state.select(tab);
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Beside, true);
      void this.panel.webview.postMessage({ type: 'selectTab', tab });
      return;
    }
    this.panel = vscode.window.createWebviewPanel(
      'aether.dashboard',
      'Aether',
      { preserveFocus: true, viewColumn: vscode.ViewColumn.Beside },
      { enableScripts: true, retainContextWhenHidden: true },
    );
    this.panel.webview.html = dashboardHtml(this.panel.webview, tab, this.state.minimized);
    this.panel.onDidDispose(() => {
      this.panel = undefined;
      this.activeRequest?.abort();
    });
    this.panel.webview.onDidReceiveMessage((message: unknown) => this.handleMessage(message));
    void this.restoreState();
  }

  public async update(
    result: ContextCollectionResult,
    document: vscode.TextDocument,
    understanding?: UnderstandingResponse,
    graph?: WorkspaceGraphResponse,
    cursorLine = 0,
    changedLine = cursorLine,
  ): Promise<void> {
    const teaching = explainCode({
      content: document.getText(),
      cursorLine,
      changedLine,
      document: vscode.workspace.asRelativePath(document.uri, false),
      language: document.languageId,
      understanding,
    });
    this.state.detection = {
      blockedReason: result.blockedReason,
      characters: document.getText().length,
      diagnostics: result.packet?.diagnostics ?? [],
      graph,
      redactions: result.redactionCount,
      scope: result.packet?.privacy.content_scope ?? 'none',
      teaching,
      understanding,
      version: document.version,
    };
    if (!this.panel) this.show('detection');
    await this.panel?.webview.postMessage({ type: 'detection', value: this.state.detection });
    this.updateEditorDiagnostics(document, understanding);
  }

  public async setAnalysisStatus(status: 'analyzing' | 'ready' | 'degraded'): Promise<void> {
    await this.panel?.webview.postMessage({ type: 'analysisStatus', status });
  }

  public async updateConsentRequired(
    document: Pick<vscode.TextDocument, 'languageId' | 'uri' | 'version'>,
    reason: string,
  ): Promise<void> {
    if (!this.panel) this.show('detection');
    await this.panel?.webview.postMessage({
      type: 'detection',
      value: {
        blockedReason: reason,
        characters: 0,
        diagnostics: [],
        redactions: 0,
        scope: 'none',
        teaching: {
          activeDocument: vscode.workspace.asRelativePath(document.uri, false),
          analysisStatus: 'limited',
          block: { title: 'Permission required', code: '', explanation: reason },
          changedLine: 0,
          complexity: {
            time: 'UNKNOWN',
            timeReason: 'Source code was not accessed.',
            space: 'UNKNOWN',
            spaceReason: 'Source code was not accessed.',
          },
          currentLine: { number: 0, code: '', explanation: reason },
          cursorLine: 0,
          language: document.languageId,
          summary: 'Source code was not accessed because permission is required.',
        },
        version: document.version,
      },
    });
  }

  public async updateWorkspace(summary: WorkspaceReviewSummary): Promise<void> {
    this.latestWorkspace = summary;
    await this.panel?.webview.postMessage({ type: 'workspace', value: summary });
  }

  public async updateOfficialDocumentation(record: OfficialDocumentationRecord): Promise<void> {
    this.latestDocumentation = record;
    this.show('detection');
    await this.panel?.webview.postMessage({ type: 'officialDocumentation', value: record });
  }

  public async showAutomaticAnalysis(
    response: OllamaAnalysisResponse | object,
    fileName: string,
  ): Promise<void> {
    await this.panel?.webview.postMessage({ type: 'deepAnalysis', fileName, response });
  }

  public async showNotice(message: string): Promise<void> {
    await this.panel?.webview.postMessage({ type: 'notice', message });
  }

  public dispose(): void {
    this.activeRequest?.abort();
    this.panel?.dispose();
    this.diagnostics.dispose();
  }

  public cancelRequests(): void {
    this.activeRequest?.abort();
    this.activeRequest = undefined;
    this.state.cancelLoading();
    void this.postChatState();
  }

  public async updateLifecycle(
    state: 'OFF' | 'STARTING' | 'READY' | 'STOPPING' | 'ERROR',
    message?: string,
  ): Promise<void> {
    this.lifecycleState = { state, message };
    await this.panel?.webview.postMessage({ type: 'lifecycle', state, message });
  }

  public async showOff(): Promise<void> {
    this.show('detection');
    await this.updateLifecycle('OFF');
  }

  public async showNoEditor(): Promise<void> {
    if (!this.panel) this.show('detection');
    await this.panel?.webview.postMessage({
      type: 'lifecycle',
      state: 'READY',
      message: 'Open a code file to start learning with Aether.',
      noEditor: true,
    });
  }

  private async restoreState(): Promise<void> {
    await this.panel?.webview.postMessage({ type: 'lifecycle', ...this.lifecycleState });
    await this.postChatState();
    if (this.lifecycleState.state === 'READY' && this.state.detection)
      await this.panel?.webview.postMessage({ type: 'detection', value: this.state.detection });
    if (this.latestWorkspace)
      await this.panel?.webview.postMessage({ type: 'workspace', value: this.latestWorkspace });
    if (this.latestDocumentation)
      await this.panel?.webview.postMessage({
        type: 'officialDocumentation',
        value: this.latestDocumentation,
      });
  }

  private updateEditorDiagnostics(
    document: vscode.TextDocument,
    understanding?: UnderstandingResponse,
  ): void {
    const editorDiagnostics = (understanding?.recommendations ?? []).map((item) => {
      const evidence = understanding?.evidence.find((entry) =>
        item.evidence_ids.includes(entry.evidence_id),
      );
      const line = Math.max(0, (evidence?.line ?? 1) - 1);
      const diagnostic = new vscode.Diagnostic(
        document.lineAt(Math.min(line, document.lineCount - 1)).range,
        `${item.message} [${item.evidence_ids.join(', ')}]`,
        vscode.DiagnosticSeverity.Information,
      );
      diagnostic.source = `Aether · ${item.producer}`;
      return diagnostic;
    });
    this.diagnostics.set(document.uri, editorDiagnostics);
  }

  private async handleMessage(value: unknown): Promise<void> {
    if (!isDashboardMessage(value)) return;
    if (value.type === 'tab') {
      this.state.select(value.tab);
      return;
    }
    if (value.type === 'minimize') {
      if (value.minimized) this.state.minimize();
      else this.state.restore();
      return;
    }
    if (value.type === 'openConsent') {
      await vscode.commands.executeCommand('aether.manageConsent');
      return;
    }
    if (value.type === 'start') {
      await vscode.commands.executeCommand('aether.start');
      return;
    }
    if (this.lifecycleState.state !== 'READY') {
      await this.showNotice('Aether is currently off. Run Aether: Start before asking a question.');
      return;
    }
    const question = value.question.trim();
    if (!question) return;
    this.activeRequest?.abort();
    const requestId = randomUUID();
    this.state.beginChat(requestId, question);
    const controller = new AbortController();
    this.activeRequest = controller;
    await this.postChatState();
    try {
      const response = await this.answer(question, controller.signal);
      if (!controller.signal.aborted) {
        this.state.completeChat(requestId, response);
        await this.postChatState();
      }
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        this.state.failChat(
          requestId,
          error instanceof Error ? error.message : 'Aether could not answer.',
        );
        await this.postChatState();
      }
    }
  }

  private async postChatState(): Promise<void> {
    await this.panel?.webview.postMessage({ type: 'chatState', messages: this.state.chatHistory });
  }

  private async answer(question: string, signal: AbortSignal): Promise<object> {
    const settings = readSettings();
    const consent = readConsent(this.context.globalState);
    const lower = question.toLowerCase();
    const detectionQuestion = /this line|this loop|why is this|current code|current block/.test(
      lower,
    );
    const enrichedQuestion =
      detectionQuestion && this.state.detection
        ? `${question}\n\nCurrent Detection context: ${this.state.detection.teaching.currentLine.code}\n${this.state.detection.teaching.currentLine.explanation}\nComplexity: ${this.state.detection.teaching.complexity.time}.`
        : question;
    const codeQuestion =
      /code|function|class|error|bug|complexity|algorithm|refactor|file|line|loop/.test(lower);
    if (!codeQuestion) {
      return settings.aiProvider === 'ollama'
        ? ollamaChat(
            settings.backendUrl,
            enrichedQuestion,
            settings.ollamaModel,
            undefined,
            'manual_file_review',
            signal,
          )
        : searchKnowledge(settings.backendUrl, enrichedQuestion);
    }
    const transmission = evaluateTransmission(settings, consent);
    if (!transmission.allowed)
      throw new Error(transmission.reason ?? 'Context access is disabled.');
    const requestType: RequestType = /complexity|algorithm|performance|optimi/.test(lower)
      ? 'analyze_algorithm'
      : /error|bug|exception|fail/.test(lower)
        ? 'explain_error'
        : 'improve_code';
    const collected = await collectContext(
      requestType,
      consent,
      settings.monitoringEnabled,
      this.monitor.getCommandCounts(),
      settings.maxContextCharacters,
      requestType === 'improve_code',
    );
    if (!collected.packet)
      throw new Error(collected.blockedReason ?? 'No editor context available.');
    const validated = await validateContext(settings.backendUrl, collected.packet, signal);
    if (settings.aiProvider === 'ollama')
      return ollamaChat(
        settings.backendUrl,
        enrichedQuestion,
        settings.ollamaModel,
        validated.packet,
        'manual_file_review',
        signal,
        this.state.detection?.understanding?.evidence ?? [],
      );
    const mode =
      requestType === 'analyze_algorithm'
        ? 'algorithm'
        : requestType === 'explain_error'
          ? 'error'
          : 'code';
    return requestAssistance(settings.backendUrl, mode, validated.packet, enrichedQuestion);
  }
}

type DashboardMessage =
  | { type: 'ask'; question: string }
  | { type: 'openConsent' }
  | { type: 'start' }
  | { type: 'tab'; tab: AetherTab }
  | { type: 'minimize'; minimized: boolean };

function isDashboardMessage(value: unknown): value is DashboardMessage {
  if (typeof value !== 'object' || value === null || !('type' in value)) return false;
  const message = value as Record<string, unknown>;
  return (
    message.type === 'openConsent' ||
    message.type === 'start' ||
    (message.type === 'ask' && typeof message.question === 'string') ||
    (message.type === 'tab' && (message.tab === 'detection' || message.tab === 'chat')) ||
    (message.type === 'minimize' && typeof message.minimized === 'boolean')
  );
}

function dashboardHtml(webview: vscode.Webview, initialTab: AetherTab, minimized: boolean): string {
  const nonce = Math.random().toString(36).slice(2);
  return `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src ${webview.cspSource} 'nonce-${nonce}';script-src 'nonce-${nonce}';">
  <style nonce="${nonce}">
  *{box-sizing:border-box}body{margin:0;color:var(--vscode-foreground);background:var(--vscode-editor-background);font:var(--vscode-font-size)/1.5 var(--vscode-font-family);overflow:hidden}.shell{width:min(760px,100%);height:100vh;min-height:420px;margin:0 auto;display:grid;grid-template-rows:auto auto minmax(0,1fr);border-inline:1px solid var(--vscode-widget-border);background:var(--vscode-editor-background)}header{height:48px;padding:0 14px;display:flex;align-items:center;border-bottom:1px solid var(--vscode-widget-border)}.logo{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;color:#fff;background:linear-gradient(135deg,#3b82f6,#8b5cf6);font-weight:800}h1{font-size:15px;margin:0 0 0 9px;letter-spacing:.08em}.minimize{margin-left:auto;width:30px;height:30px;padding:0;border:0;border-radius:6px;color:var(--vscode-foreground);background:transparent;cursor:pointer}.minimize:hover,.tab:hover{background:var(--vscode-toolbar-hoverBackground)}.tabs{height:42px;display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--vscode-widget-border)}.tab{border:0;color:var(--vscode-descriptionForeground);background:transparent;cursor:pointer}.tab.active{color:var(--vscode-foreground);font-weight:700;border-bottom:2px solid #8b5cf6}.viewport{min-height:0;overflow:hidden}.mode{display:none;height:100%;min-height:0}.mode.active{display:flex;flex-direction:column}.scroll{flex:1;overflow:auto;padding:14px}.meta{display:flex;gap:6px;flex-wrap:wrap;color:var(--vscode-descriptionForeground);font-size:11px}.pill{padding:3px 7px;border:1px solid var(--vscode-widget-border);border-radius:999px}.section{margin:0 0 12px;padding:12px;border:1px solid var(--vscode-widget-border);border-radius:8px;background:var(--vscode-editorWidget-background)}.section.primary{border-left:3px solid #8b5cf6}.section h2{font-size:11px;letter-spacing:.08em;margin:0 0 8px;color:var(--vscode-descriptionForeground)}.section h3{font-size:14px;margin:0 0 7px}.code{padding:8px;border-radius:5px;white-space:pre-wrap;overflow:auto;background:var(--vscode-textCodeBlock-background);font-family:var(--vscode-editor-font-family)}.explanation{white-space:pre-wrap}.complexity{display:grid;grid-template-columns:1fr 1fr;gap:8px}.metric{padding:9px;border-radius:6px;background:var(--vscode-textCodeBlock-background)}.status{font-size:11px;color:var(--vscode-descriptionForeground)}.status.analyzing::before{content:'● ';color:#f59e0b}.status.ready::before{content:'● ';color:#22c55e}.status.degraded::before{content:'● ';color:#ef4444}#messages{flex:1;overflow:auto;padding:14px}.message{padding:10px 12px;margin:8px 0;border-radius:9px;background:var(--vscode-editorWidget-background);border:1px solid var(--vscode-widget-border)}.user{margin-left:20%;background:var(--vscode-inputOption-activeBackground)}.auto{border-left:3px solid #8b5cf6}.label{font-size:10px;text-transform:uppercase;color:var(--vscode-descriptionForeground)}form{display:flex;gap:7px;padding:10px 14px;border-top:1px solid var(--vscode-widget-border)}textarea{flex:1;resize:none;min-height:54px;max-height:110px;padding:8px;color:var(--vscode-input-foreground);background:var(--vscode-input-background);border:1px solid var(--vscode-input-border)}button.send{border:0;border-radius:5px;padding:8px 12px;color:var(--vscode-button-foreground);background:var(--vscode-button-background);cursor:pointer}.link{border:0;background:transparent;color:var(--vscode-textLink-foreground);cursor:pointer}.launcher{display:none;width:100%;height:100vh;place-items:center}.launcher button{width:58px;height:58px;border:0;border-radius:16px;color:#fff;background:linear-gradient(135deg,#3b82f6,#8b5cf6);font-size:24px;font-weight:800;cursor:pointer;box-shadow:0 8px 24px #0005}.minimized .shell{display:none}.minimized .launcher{display:grid}@media(max-width:520px){.complexity{grid-template-columns:1fr}.shell{border:0}}
  </style></head><body class="${minimized ? 'minimized' : ''}"><main class="shell"><header><div class="logo">A</div><h1>AETHER</h1><span id="analysisStatus" class="status ready" style="margin-left:12px">Ready</span><button class="minimize" id="minimize" title="Minimize Aether">—</button></header><nav class="tabs"><button data-tab="detection" class="tab ${initialTab === 'detection' ? 'active' : ''}">Detection</button><button data-tab="chat" class="tab ${initialTab === 'chat' ? 'active' : ''}">Chat</button></nav><div class="viewport"><section id="detection" class="mode ${initialTab === 'detection' ? 'active' : ''}"><div class="scroll"><div id="detectionContent"><div class="section"><b>Waiting for editor activity…</b><p>Enable monitoring and permitted workspace parsing to begin.</p></div></div><div id="workspace"></div><div id="official"></div><div id="deep"></div></div></section><section id="chat" class="mode ${initialTab === 'chat' ? 'active' : ''}"><div id="messages"><div class="message"><b>Ready.</b> Ask about your code or VS Code. Detection context is available for questions such as “What does this line mean?”<br><button class="link" id="consent">Configure consent</button></div></div><form id="form"><textarea id="question" placeholder="Ask Aether…" aria-label="Question"></textarea><button class="send">Send</button></form></section></div></main><div class="launcher"><button id="restore" title="Restore Aether">A</button></div>
  <script nonce="${nonce}">const vscode=acquireVsCodeApi(),body=document.body,messages=document.getElementById('messages'),question=document.getElementById('question'),esc=v=>{const n=document.createElement('span');n.textContent=String(v??'');return n.innerHTML};body.style.overflow='auto';document.querySelector('.shell').style.minHeight='0';let activeTab='${initialTab}';
  function selectTab(tab,notify=true){activeTab=tab;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));document.querySelectorAll('.mode').forEach(x=>x.classList.toggle('active',x.id===tab));if(notify)vscode.postMessage({type:'tab',tab})}document.querySelectorAll('.tab').forEach(x=>x.onclick=()=>selectTab(x.dataset.tab));
  document.getElementById('minimize').onclick=()=>{body.classList.add('minimized');vscode.postMessage({type:'minimize',minimized:true})};document.getElementById('restore').onclick=()=>{body.classList.remove('minimized');vscode.postMessage({type:'minimize',minimized:false})};document.getElementById('consent').onclick=()=>vscode.postMessage({type:'openConsent'});document.getElementById('form').onsubmit=e=>{e.preventDefault();const q=question.value.trim();if(!q)return;vscode.postMessage({type:'ask',question:q});question.value=''};
  function add(text,kind=''){const node=document.createElement('div');node.className='message '+kind;node.textContent=text;messages.appendChild(node);messages.scrollTop=messages.scrollHeight}function section(title,body,cls=''){return '<article class="section '+cls+'"><h2>'+esc(title)+'</h2>'+body+'</article>'}
  window.addEventListener('message',({data})=>{if(data.type!=='chatState')return;messages.innerHTML='';for(const item of data.messages){if(item.response){renderAnswer(item.response);continue}add(item.text||'',item.role==='user'?'user':item.status==='error'?'error':item.status==='loading'?'thinking':'auto')}});
  window.addEventListener('message',({data})=>{if(data.type!=='lifecycle')return;const target=document.getElementById('detectionContent');if(data.state==='OFF')target.innerHTML=section('AETHER IS OFF','<p>Aether is inactive for this VS Code session.</p><button class="send" id="startAether">Start Aether</button>');else if(data.state==='STARTING')target.innerHTML=section('STARTING AETHER','<p>'+esc(data.message||'Checking and connecting to the local backend…')+'</p>');else if(data.state==='ERROR')target.innerHTML=section('AETHER COULD NOT START','<p>'+esc(data.message||'Open logs or retry startup.')+'</p><button class="send" id="startAether">Retry</button>');else if(data.noEditor)target.innerHTML=section('AETHER IS READY','<p>'+esc(data.message)+'</p>');document.getElementById('startAether')?.addEventListener('click',()=>vscode.postMessage({type:'start'}))});
  window.addEventListener('message',({data})=>{if(data.type==='selectTab'){selectTab(data.tab,false);return}if(data.type==='analysisStatus'){const n=document.getElementById('analysisStatus');n.className='status '+data.status;n.textContent=data.status==='analyzing'?'Updating…':data.status==='degraded'?'Basic analysis only':'Ready';return}if(data.type==='detection'){const v=data.value,t=v.teaching,c=t.complexity;document.getElementById('detectionContent').innerHTML='<div class="meta"><span class="pill">'+esc(t.activeDocument)+'</span><span class="pill">'+esc(t.language)+'</span><span class="pill">Cursor line '+esc(t.cursorLine)+'</span><span class="pill">Changed line '+esc(t.changedLine)+'</span><span class="pill">'+esc(t.analysisStatus)+'</span></div><br>'+section('CURRENT LINE · LINE '+t.currentLine.number,'<div class="code">'+esc(t.currentLine.code||'(empty line)')+'</div><p class="explanation">'+esc(t.currentLine.explanation)+'</p>','primary')+section('CURRENT BLOCK / FUNCTION · '+t.block.title,'<div class="code">'+esc(t.block.code||'(top-level)')+'</div><p class="explanation">'+esc(t.block.explanation)+'</p>')+section('CODE SUMMARY','<p class="explanation">'+esc(t.summary)+'</p>')+section('COMPLEXITY','<div class="complexity"><div class="metric"><b>Time: '+esc(c.time)+'</b><p>'+esc(c.timeReason)+'</p></div><div class="metric"><b>Space: '+esc(c.space)+' additional space</b><p>'+esc(c.spaceReason)+'</p></div></div>')+(v.blockedReason?section('LIMITED MODE','<p>'+esc(v.blockedReason)+'</p>'):'');return}if(data.type==='workspace'){const v=data.value;document.getElementById('workspace').innerHTML=section('WORKSPACE','<p>'+esc(v.status)+'</p><div class="meta"><span class="pill">'+esc(v.filesReviewed)+' files</span><span class="pill">'+esc(v.findings)+' suggestions</span></div>');return}if(data.type==='officialDocumentation'){const v=data.value;document.getElementById('official').innerHTML=section('OFFICIAL DOCUMENTATION','<h3>'+esc(v.title)+'</h3><p>'+esc(v.passage)+'</p>');return}if(data.type==='deepAnalysis'){const r=data.response||{};document.getElementById('deep').innerHTML=section('DEEP ANALYSIS · '+esc(r.model||'Aether'),'<p>'+esc(r.inferred_intent||'Additional semantic analysis is available.')+'</p><p>'+esc((r.recommendations||[]).join(' '))+'</p>');return}if(data.type==='thinking'){add('Analyzing…','thinking');return}if(data.type==='notice'){add(data.message,'auto');return}if(data.type==='error'){document.querySelector('.thinking')?.remove();add(data.message,'error');return}if(data.type==='answer'){document.querySelector('.thinking')?.remove();renderAnswer(data.response)}});
  function renderAnswer(r){const node=document.createElement('div');node.className='message';const findings=(r.findings||r.explanation||[]).map(x=>'<li>'+esc(typeof x==='string'?x:(x.claim||x))+'</li>').join('');node.innerHTML='<div class="label">Aether · '+esc(r.model||r.provider||'local')+'</div><p><b>'+esc(r.title||r.inferred_intent||'Answer')+'</b></p><p>'+esc(r.answer||r.summary||r.fallback_message||'')+'</p>'+(findings?'<ul>'+findings+'</ul>':'')+(r.time_complexity?'<div class="complexity"><div class="metric"><b>Time</b><br>'+esc(r.time_complexity)+'</div><div class="metric"><b>Space</b><br>'+esc(r.space_complexity)+'</div></div>':'');messages.appendChild(node);messages.scrollTop=messages.scrollHeight}
  </script></body></html>`;
}
