const assert = require('node:assert/strict');
const vscode = require('vscode');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function replaceDocument(editor, text) {
  await editor.edit((builder) => {
    const last = editor.document.lineAt(editor.document.lineCount - 1).range.end;
    builder.replace(new vscode.Range(new vscode.Position(0, 0), last), text);
  });
  await wait(400);
}

async function assertBackendReady() {
  const response = await fetch('http://127.0.0.1:8769/health');
  assert.equal(response.status, 200, 'owned backend must become healthy');
  const health = await response.json();
  assert.equal(health.version, '1.11.0', 'extension and backend versions must match');
}

async function run() {
  const extension = vscode.extensions.getExtension('harsh-singh.aether-vscode');
  assert.ok(extension, 'Aether extension must be discoverable');
  await extension.activate();

  const commands = await vscode.commands.getCommands(true);
  for (const command of [
    'aether.start',
    'aether.stop',
    'aether.restart',
    'aether.openDetection',
    'aether.openChat',
    'aether.manageConsent',
  ])
    assert.ok(commands.includes(command), `${command} must be registered`);

  await vscode.commands.executeCommand('aether.start');
  await assertBackendReady();
  await vscode.commands.executeCommand('aether.openDetection');
  await wait(300);
  assert.ok(
    vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .some((tab) => tab.label === 'Aether'),
    'Dashboard must open in an editor tab',
  );
  await vscode.commands.executeCommand('aether.openChat');
  await vscode.commands.executeCommand('aether.openDetection');

  const document = await vscode.workspace.openTextDocument({
    language: 'python',
    content: 'A = 10',
  });
  const editor = await vscode.window.showTextDocument(document);
  await replaceDocument(editor, 'A = 100');
  assert.equal(editor.document.getText(), 'A = 100', 'rapid edit must leave the newest document');
  editor.selection = new vscode.Selection(0, 3, 0, 3);
  await wait(400);

  const progressive = await vscode.workspace.openTextDocument({ language: 'python', content: '' });
  const progressiveEditor = await vscode.window.showTextDocument(progressive);
  for (const content of ['p', 'pr', 'print(', 'print("Hello', 'print("Hello")'])
    await replaceDocument(progressiveEditor, content);
  assert.equal(progressiveEditor.document.getText(), 'print("Hello")');

  const unsupported = await vscode.workspace.openTextDocument({
    language: 'plaintext',
    content: 'unsupported syntax',
  });
  await vscode.window.showTextDocument(unsupported);
  await wait(400);
  await vscode.commands.executeCommand('aether.restart');
  await assertBackendReady();
  await vscode.commands.executeCommand('aether.stop');
}

module.exports = { run };
