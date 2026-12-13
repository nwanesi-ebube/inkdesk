const LOCK_KEY = 'inkdesk-writer-lock-v1';
const CHANNEL_NAME = 'inkdesk-tab-lock-channel';
const HEARTBEAT_MS = 2000;
const STALE_LOCK_MS = 6000;

interface WriterLockRecord {
  tabId: string;
  updatedAt: number;
}

type LockChannelMessage =
  | { type: 'LOCK_CLAIM'; tabId: string; timestamp: number }
  | { type: 'LOCK_YIELD'; fromTabId: string; toTabId: string }
  | { type: 'LOCK_RELEASE'; tabId: string };

export class TabLockManager {
  readonly tabId: string;
  private channel: BroadcastChannel | null = null;
  private heartbeatTimer: number | null = null;
  private isWriter = false;
  private onChange: (isReadOnly: boolean) => void;

  constructor(onChange: (isReadOnly: boolean) => void) {
    this.tabId = crypto.randomUUID();
    this.onChange = onChange;
  }

  start(): boolean {
    const acquired = this.tryAcquire();
    this.isWriter = acquired;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<LockChannelMessage>) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'LOCK_CLAIM' && msg.tabId !== this.tabId) {
          // Another tab took over writing explicitly
          if (this.isWriter) {
            this.isWriter = false;
            this.stopHeartbeat();
            this.onChange(true);
          }
        } else if (msg.type === 'LOCK_RELEASE' && msg.tabId !== this.tabId) {
          // Writer closed; stay read-only unless user chooses or auto-check
        }
      };
    }

    window.addEventListener('storage', this.handleStorageEvent);
    window.addEventListener('beforeunload', this.release);

    if (this.isWriter) {
      this.startHeartbeat();
    }

    return !this.isWriter;
  }

  private handleStorageEvent = (event: StorageEvent) => {
    if (event.key !== LOCK_KEY) return;
    if (!event.newValue) return;
    try {
      const record = JSON.parse(event.newValue) as WriterLockRecord;
      if (record.tabId !== this.tabId && this.isWriter) {
        this.isWriter = false;
        this.stopHeartbeat();
        this.onChange(true);
      }
    } catch {
      // Ignore malformed storage data
    }
  };

  private readLock(): WriterLockRecord | null {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as WriterLockRecord;
    } catch {
      return null;
    }
  }

  private writeLock() {
    try {
      const payload: WriterLockRecord = { tabId: this.tabId, updatedAt: Date.now() };
      localStorage.setItem(LOCK_KEY, JSON.stringify(payload));
    } catch {
      // Ignore localStorage quota issues
    }
  }

  tryAcquire(): boolean {
    const current = this.readLock();
    const now = Date.now();
    if (!current || current.tabId === this.tabId || now - current.updatedAt > STALE_LOCK_MS) {
      this.writeLock();
      this.isWriter = true;
      this.startHeartbeat();
      this.onChange(false);
      return true;
    }
    this.isWriter = false;
    this.stopHeartbeat();
    this.onChange(true);
    return false;
  }

  takeOver(): void {
    this.writeLock();
    this.isWriter = true;
    this.startHeartbeat();
    this.channel?.postMessage({
      type: 'LOCK_CLAIM',
      tabId: this.tabId,
      timestamp: Date.now(),
    } satisfies LockChannelMessage);
    this.onChange(false);
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.isWriter) {
        this.writeLock();
      }
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  release = () => {
    this.stopHeartbeat();
    if (this.isWriter) {
      const current = this.readLock();
      if (current?.tabId === this.tabId) {
        try {
          localStorage.removeItem(LOCK_KEY);
        } catch {
          // Ignore
        }
      }
      this.channel?.postMessage({
        type: 'LOCK_RELEASE',
        tabId: this.tabId,
      } satisfies LockChannelMessage);
      this.isWriter = false;
    }
  };

  destroy() {
    this.release();
    window.removeEventListener('storage', this.handleStorageEvent);
    window.removeEventListener('beforeunload', this.release);
    this.channel?.close();
    this.channel = null;
  }
}
