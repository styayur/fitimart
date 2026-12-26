const CHANNEL_NAME = "fitimart-market-sync";

export interface TabSyncMessage {
  type: "state-changed";
  revision: string;
  at: string;
}

/** Lightweight cross-tab state-change notification using BroadcastChannel. Degrades silently when unsupported. */
export class TabSync {
  private channel: BroadcastChannel | null = null;
  private readonly listeners = new Set<(message: TabSyncMessage) => void>();

  constructor() {
    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
      } catch {
        // Revision checks in IndexedDB still protect writes.
        return;
      }
      this.channel.onmessage = (event: MessageEvent<TabSyncMessage>) => {
        const message = event.data;
        if (message?.type === "state-changed") {
          for (const listener of this.listeners) listener(message);
        }
      };
    }
  }

  get supported(): boolean {
    return this.channel !== null;
  }

  broadcast(revision: string): void {
    try {
      this.channel?.postMessage({ type: "state-changed", revision, at: new Date().toISOString() } satisfies TabSyncMessage);
    } catch {
      // A notification failure cannot undo a committed order.
      this.channel = null;
    }
  }

  onStateChange(listener: (message: TabSyncMessage) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  close(): void {
    this.channel?.close();
    this.channel = null;
    this.listeners.clear();
  }
}