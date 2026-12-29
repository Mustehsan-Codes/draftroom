import { Awareness } from 'y-protocols/awareness';
import * as Y from 'yjs';
import { api, ApiFailure, messageOf } from '@/lib/api';
import { fromBase64, toBase64 } from '@/lib/base64';
import type { OpenTab, SyncResult } from '@/shared/contracts';
import { TEXT_FIELD } from '@/shared/editor-schema';
import { can, type Role } from '@/shared/policy';
import { keepTextSlots } from '@/shared/text-slots';

const QUIET_MS = 200;
const LONGEST_WAIT_MS = 500;
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000, 15_000];
const HEARTBEAT_MS = 10_000;
const RECONNECT_MS = 3_000;
const HIDDEN_LIMIT_MS = 60_000;
/** Browsers refuse larger bodies on requests that may outlive the page. */
const KEEPALIVE_LIMIT = 60_000;

/** Marks edits that came from the server, so they aren't sent back to it. */
const REMOTE = Symbol('remote');

export interface SessionState {
  save: 'saved' | 'unsaved' | 'saving' | 'offline' | 'failed';
  savedAt: string;
  /** Why saving failed, in words to show. */
  problem: string | null;
  live: 'connecting' | 'live' | 'reconnecting';
  /** Null once this person's access has been removed. */
  role: Role | null;
  people: OpenTab[];
  /** True when edits were turned down because the role was lowered. This page then no longer matches the document. */
  refused: boolean;
}

export interface SyncRequest {
  clientId: number;
  update?: string;
  presence?: { cursor: unknown } | null;
}

/** The network, kept separate so the rules below can be tested without one. */
export interface Transport {
  send: (request: SyncRequest) => Promise<SyncResult>;
  listen: (since: number) => EventSource;
}

export function httpTransport(documentId: string): Transport {
  const path = `/api/documents/${documentId}`;
  return {
    send: (request) => api(`${path}/sync`, { json: request, keepalive: (request.update?.length ?? 0) < KEEPALIVE_LIMIT }),
    listen: (since) => new EventSource(`${path}/stream?since=${since}`),
  };
}

interface SessionOptions {
  /** The text as the page was opened, and the number of the last edit in it. */
  update: Uint8Array;
  seq: number;
  role: Role;
  savedAt: string;
  transport: Transport;
  /** Something other than the text changed: comments, shares, versions or the title. */
  onChanged: () => void;
}

/**
 * One open document. Owns the shared text, the queue of edits waiting to be saved, the live stream and who is here.
 *
 * Edits stay in the queue until the server confirms it stored them, and go out one request at a time. Sending an
 * edit twice or out of order is harmless, so after any failure the rule is simply: keep it and try again.
 */
export class DocumentSession {
  readonly doc = new Y.Doc();
  /** Cursors, in the form the editor's caret extension reads. */
  readonly awareness = new Awareness(this.doc);

  private state: SessionState;
  private readonly listeners = new Set<() => void>();
  private readonly transport: Transport;
  private readonly onChanged: () => void;

  private outbox: Uint8Array[] = [];
  private presenceDue = false;
  private waitingSince = 0;
  private sending = false;
  private failures = 0;
  private sendTimer: ReturnType<typeof setTimeout> | undefined;

  private active = false;
  private lastSeq: number;
  private stream: EventSource | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private hiddenTimer: ReturnType<typeof setTimeout> | undefined;

  constructor({ update, seq, role, savedAt, transport, onChanged }: SessionOptions) {
    this.transport = transport;
    this.onChanged = onChanged;
    this.lastSeq = seq;
    this.state = { save: 'saved', savedAt, problem: null, live: 'connecting', role, people: [], refused: false };
    Y.applyUpdate(this.doc, update, REMOTE);
    this.doc.on('update', this.queueEdit);
    keepTextSlots(this.doc.getXmlFragment(TEXT_FIELD));
    this.awareness.on('change', (_change: unknown, origin: unknown) => {
      if (origin === 'local') this.queuePresence();
    });
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  readonly getState = () => this.state;

  start(): void {
    this.active = true;
    window.addEventListener('online', this.retry);
    window.addEventListener('pagehide', this.sendLastWords);
    document.addEventListener('visibilitychange', this.followVisibility);
    this.heartbeat = setInterval(this.queuePresence, HEARTBEAT_MS);
    this.connect();
    this.queuePresence();
  }

  /** Leaves the document. Edits that are still queued keep being retried until they are stored. */
  stop(): void {
    this.active = false;
    window.removeEventListener('online', this.retry);
    window.removeEventListener('pagehide', this.sendLastWords);
    document.removeEventListener('visibilitychange', this.followVisibility);
    clearInterval(this.heartbeat);
    clearTimeout(this.hiddenTimer);
    this.disconnect();
    this.presenceDue = true;
    void this.flush();
  }

  /** Tries again now instead of waiting for the next attempt. */
  readonly retry = (): void => {
    this.failures = 0;
    void this.flush();
    if (this.active && this.state.live !== 'live') this.connect();
  };

  /** Resolves once every edit made so far is stored. Rejects if saving is failing. */
  readonly settle = async (): Promise<void> => {
    this.retry();
    while (this.outbox.length > 0 || this.sending) {
      if (this.failures > 0) throw new Error('Your latest changes aren’t saved yet. Try again in a moment.');
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };

  private set(patch: Partial<SessionState>): void {
    this.state = { ...this.state, ...patch };
    if (this.outbox.length > 0 || this.sending) window.addEventListener('beforeunload', warnBeforeLeaving);
    else window.removeEventListener('beforeunload', warnBeforeLeaving);
    this.listeners.forEach((listener) => listener());
  }

  /* Saving */

  private readonly queueEdit = (update: Uint8Array, origin: unknown): void => {
    if (origin === REMOTE || !can(this.state.role, 'edit')) return;
    this.startWaiting();
    this.outbox.push(update);
    this.presenceDue = true;
    if (this.state.save === 'saved') this.set({ save: 'unsaved' });
    this.schedule();
  };

  private readonly queuePresence = (): void => {
    if (!this.active || document.hidden) return;
    this.startWaiting();
    this.presenceDue = true;
    this.schedule();
  };

  private startWaiting(): void {
    if (this.outbox.length === 0 && !this.presenceDue) this.waitingSince = Date.now();
  }

  /** Waits for a pause in typing, but never longer than the limit. */
  private schedule(): void {
    if (this.sending || (this.failures > 0 && this.sendTimer !== undefined)) return;
    clearTimeout(this.sendTimer);
    const wait = Math.max(0, Math.min(QUIET_MS, this.waitingSince + LONGEST_WAIT_MS - Date.now()));
    this.sendTimer = setTimeout(() => void this.flush(), wait);
  }

  private async flush(): Promise<void> {
    clearTimeout(this.sendTimer);
    this.sendTimer = undefined;
    if (this.sending || this.state.role === null || (this.outbox.length === 0 && !this.presenceDue)) return;

    const update = this.outbox.length > 0 ? Y.mergeUpdates(this.outbox) : null;
    this.outbox = [];
    this.presenceDue = false;
    this.sending = true;
    // While retrying, the problem stays on screen until it is solved.
    if (update && this.failures === 0) this.set({ save: 'saving', problem: null });
    try {
      const { savedAt } = await this.transport.send({
        clientId: this.doc.clientID,
        presence: this.active ? this.cursor() : null,
        ...(update && { update: toBase64(update) }),
      });
      this.sending = false;
      this.failures = 0;
      const save = this.outbox.length > 0 ? 'unsaved' : 'saved';
      if (savedAt) this.set({ save, savedAt, problem: null });
      if (this.outbox.length > 0 || this.presenceDue) this.schedule();
    } catch (error) {
      this.sending = false;
      if (update) this.outbox.unshift(update);
      this.recover(error, update !== null);
    }
  }

  private recover(error: unknown, hadEdits: boolean): void {
    const status = error instanceof ApiFailure ? error.status : 0;
    if (status === 404) {
      this.loseAccess();
      return;
    }
    // Losing a cursor position is harmless; the next heartbeat sends a new one.
    if (!hadEdits) return;
    if (status === 403) {
      this.outbox = [];
      this.set({ save: 'failed', refused: true, problem: 'Your role changed, so your last changes weren’t saved.' });
      return;
    }
    this.set({
      save: status === 0 ? 'offline' : 'failed',
      problem: status === 401 ? 'You’re signed out. Sign in again in another tab, and your changes will save.' : messageOf(error),
    });
    const canSucceedLater = status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
    if (!canSucceedLater) return;
    const delay = RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)];
    this.failures += 1;
    this.sendTimer = setTimeout(() => void this.flush(), delay);
  }

  /** The page is closing: send what is left without waiting for an answer. */
  private readonly sendLastWords = (): void => {
    const update = this.outbox.length > 0 ? toBase64(Y.mergeUpdates(this.outbox)) : undefined;
    this.transport.send({ clientId: this.doc.clientID, presence: null, ...(update && { update }) }).catch(() => undefined);
  };

  private cursor(): { cursor: unknown } {
    return { cursor: (this.awareness.getLocalState()?.cursor as unknown) ?? null };
  }

  /* Live updates */

  private connect(): void {
    this.disconnect();
    const stream = this.transport.listen(this.lastSeq);
    this.stream = stream;
    const on = <T>(name: string, handle: (data: T, id: string) => void) =>
      stream.addEventListener(name, (event: MessageEvent<string>) => handle(JSON.parse(event.data) as T, event.lastEventId));

    on<{ role: Role }>('ready', ({ role }) => {
      this.set({ live: 'live', role });
      this.onChanged();
    });
    on<{ update: string }>('update', ({ update }, id) => {
      Y.applyUpdate(this.doc, fromBase64(update), REMOTE);
      this.lastSeq = Number(id);
    });
    on<{ tabs: OpenTab[] }>('people', ({ tabs }) => this.showPeople(tabs));
    on<{ role: Role | null }>('access', ({ role }) => {
      if (role === null) this.loseAccess();
      else this.set({ role });
    });
    on('changed', () => this.onChanged());
    on('renew', () => this.connect());
    stream.onerror = () => {
      this.set({ live: 'reconnecting' });
      // After a dropped connection the browser reconnects by itself, and says which edit it saw last.
      // After an error answer it gives up. A cursor update then finds out whether access is gone.
      if (stream.readyState !== EventSource.CLOSED) return;
      this.queuePresence();
      this.reconnectTimer = setTimeout(() => this.connect(), RECONNECT_MS);
    };
  }

  private disconnect(): void {
    clearTimeout(this.reconnectTimer);
    this.stream?.close();
    this.stream = null;
  }

  private loseAccess(): void {
    this.outbox = [];
    this.disconnect();
    clearInterval(this.heartbeat);
    this.showPeople([]);
    this.set({ role: null });
  }

  private showPeople(tabs: OpenTab[]): void {
    const { states } = this.awareness;
    const here = new Set(tabs.map((tab) => tab.clientId));
    const added = [...here].filter((id) => !states.has(id));
    const removed = [...states.keys()].filter((id) => id !== this.doc.clientID && !here.has(id));
    for (const id of removed) states.delete(id);
    for (const { clientId, user, cursor } of tabs) {
      if (clientId !== this.doc.clientID) states.set(clientId, { user, cursor });
    }
    const change = { added, updated: [...here].filter((id) => !added.includes(id)), removed };
    this.awareness.emit('change', [change, REMOTE]);
    this.awareness.emit('update', [change, REMOTE]);
    this.set({ people: tabs });
  }

  /** A tab left in the background stops listening after a minute, and catches up when it is looked at again. */
  private readonly followVisibility = (): void => {
    clearTimeout(this.hiddenTimer);
    if (document.hidden) {
      this.hiddenTimer = setTimeout(() => {
        this.disconnect();
        this.set({ live: 'reconnecting' });
      }, HIDDEN_LIMIT_MS);
      return;
    }
    if (this.stream === null && this.state.role !== null) this.connect();
    this.queuePresence();
  };
}

function warnBeforeLeaving(event: BeforeUnloadEvent): void {
  event.preventDefault();
}
