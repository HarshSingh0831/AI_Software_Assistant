export type DashboardTab = 'detection' | 'chat';
export type ChatMessageStatus = 'complete' | 'loading' | 'error' | 'cancelled';
export interface ChatMessageState {
  requestId: string;
  role: 'user' | 'assistant';
  status: ChatMessageStatus;
  text?: string;
  response?: object;
}

export class DashboardState<TDetection = unknown> {
  public activeTab: DashboardTab = 'detection';
  public minimized = false;
  public detection?: TDetection;
  public readonly chatHistory: ChatMessageState[] = [];

  public beginChat(requestId: string, question: string): void {
    this.cancelLoading();
    this.chatHistory.push(
      { requestId, role: 'user', status: 'complete', text: question },
      { requestId, role: 'assistant', status: 'loading', text: 'Analyzing…' },
    );
  }

  public completeChat(requestId: string, response: object): void {
    const pending = this.chatHistory.find(
      (message) => message.requestId === requestId && message.status === 'loading',
    );
    if (pending) Object.assign(pending, { status: 'complete', response, text: undefined });
  }

  public failChat(requestId: string, text: string): void {
    const pending = this.chatHistory.find(
      (message) => message.requestId === requestId && message.status === 'loading',
    );
    if (pending) Object.assign(pending, { status: 'error', text });
  }

  public cancelLoading(): void {
    for (const message of this.chatHistory)
      if (message.status === 'loading')
        Object.assign(message, {
          status: 'cancelled',
          text: 'Cancelled because a newer request started.',
        });
  }

  public select(tab: DashboardTab): void {
    this.activeTab = tab;
  }

  public minimize(): void {
    this.minimized = true;
  }

  public restore(): void {
    this.minimized = false;
  }
}
