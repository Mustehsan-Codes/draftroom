import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as Y from 'yjs';
import { DocumentSession, type SyncRequest, type Transport } from '@/features/editor/document-session';
import { ApiFailure } from '@/lib/api';
import { fromBase64, toBase64 } from '@/lib/base64';
import type { SyncResult } from '@/shared/contracts';
import { TEXT_FIELD } from '@/shared/editor-schema';
import type { Role } from '@/shared/policy';

/** The live connection, driven by hand. */
class FakeStream extends EventTarget {
  readyState = 1;
  onerror: (() => void) | null = null;
  readonly since: number;

  constructor(since: number) {
    super();
    this.since = since;
  }

  close(): void {
    this.readyState = 2;
  }

  send(name: string, data: unknown, id = ''): void {
    this.dispatchEvent(Object.assign(new Event(name), { data: JSON.stringify(data), lastEventId: id }));
  }
}

const SAVED: SyncResult = { seq: 1, savedAt: '2026-12-29T12:00:00.000Z' };

function open(role: Role = 'editor') {
  const start = new Y.Doc();
  start.getXmlFragment(TEXT_FIELD).insert(0, [new Y.XmlElement('paragraph')]);
  const sent: SyncRequest[] = [];
  const streams: FakeStream[] = [];
  const send = vi.fn<Transport['send']>(async () => SAVED);
  const transport: Transport = {
    send: (request) => { sent.push(request); return send(request); },
    listen: (since) => { const stream = new FakeStream(since); streams.push(stream); return stream as unknown as EventSource; },
  };
  const onChanged = vi.fn();
  const session = new DocumentSession({ update: Y.encodeStateAsUpdate(start), seq: 4, role, savedAt: '2026-12-29T11:00:00.000Z', transport, onChanged });
  session.start();
  const write = (text: string) => {
    const type = session.doc.getXmlFragment(TEXT_FIELD);
    const paragraph = new Y.XmlElement('paragraph');
    paragraph.insert(0, [new Y.XmlText(text)]);
    type.insert(type.length, [paragraph]);
  };
  const edits = () => sent.filter((request) => request.update !== undefined);
  /** What the server would hold after receiving everything that was sent. */
  const stored = () => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(start));
    for (const { update } of edits()) Y.applyUpdate(doc, fromBase64(update!));
    return doc.getXmlFragment(TEXT_FIELD).toString();
  };
  return { session, send, sent, edits, streams, stored, write, onChanged };
}

beforeEach(() => {
  vi.useFakeTimers();
  const page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', page);
  vi.stubGlobal('EventSource', { CONNECTING: 0, OPEN: 1, CLOSED: 2 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('saving', () => {
  test('quick edits are sent together, and "saved" waits for the server', async () => {
    const { session, edits, stored, write } = open();
    write('one');
    write('two');
    expect(session.getState().save).toBe('unsaved');
    await vi.advanceTimersByTimeAsync(250);
    expect(edits()).toHaveLength(1);
    expect(stored()).toContain('one');
    expect(stored()).toContain('two');
    expect(session.getState()).toMatchObject({ save: 'saved', savedAt: SAVED.savedAt });
  });

  test('constant typing is still saved at least twice a second', async () => {
    const { edits, write } = open();
    for (let index = 0; index < 20; index += 1) {
      write(`w${index}`);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(edits().length).toBeGreaterThanOrEqual(3);
  });

  test('only one request is in flight; later edits wait for it', async () => {
    const { session, send, edits, stored, write } = open();
    await vi.advanceTimersByTimeAsync(1_000);
    let finish: (result: SyncResult) => void = () => {};
    send.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    write('first');
    await vi.advanceTimersByTimeAsync(1_000);
    write('second');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(edits()).toHaveLength(1);
    expect(session.getState().save).toBe('saving');
    finish(SAVED);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(edits()).toHaveLength(2);
    expect(stored()).toContain('second');
    expect(session.getState().save).toBe('saved');
  });

  test('a failed save keeps the edits, waits longer each time, then succeeds', async () => {
    const { session, send, edits, stored, write } = open();
    await vi.advanceTimersByTimeAsync(1_000);
    send.mockRejectedValue(new ApiFailure(500, 'internal', 'Something went wrong on our side.'));
    write('precious');
    await vi.advanceTimersByTimeAsync(300);
    expect(session.getState()).toMatchObject({ save: 'failed', problem: 'Something went wrong on our side.' });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(edits()).toHaveLength(3);
    write('added while failing');
    send.mockResolvedValue(SAVED);
    await vi.advanceTimersByTimeAsync(4_500);
    expect(session.getState().save).toBe('saved');
    expect(stored()).toContain('precious');
    expect(stored()).toContain('added while failing');
  });

  test('offline is shown as offline, and coming back online saves at once', async () => {
    const { session, send, write } = open();
    await vi.advanceTimersByTimeAsync(1_000);
    send.mockRejectedValue(new ApiFailure(0, 'offline', 'Can’t reach the server.'));
    write('on a train');
    await vi.advanceTimersByTimeAsync(500);
    const shown = new Set<string>();
    session.subscribe(() => shown.add(session.getState().save));
    await vi.advanceTimersByTimeAsync(20_000);
    // It keeps trying in the background without flickering between "Offline" and "Saving".
    expect([...shown]).toEqual(['offline']);
    send.mockResolvedValue(SAVED);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(10);
    expect(session.getState().save).toBe('saved');
  });

  test('leaving the document still delivers edits that were waiting', async () => {
    const { session, send, stored, write } = open();
    await vi.advanceTimersByTimeAsync(1_000);
    send.mockRejectedValueOnce(new ApiFailure(503, 'busy', 'Busy.'));
    write('last words');
    session.stop();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(stored()).toContain('last words');
    expect(session.getState().save).toBe('saved');
  });

  test('edits refused because of a lower role are reported, not retried', async () => {
    const { session, send, edits, write } = open();
    await vi.advanceTimersByTimeAsync(1_000);
    send.mockRejectedValue(new ApiFailure(403, 'forbidden', 'Your role does not allow this.'));
    write('too late');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(edits()).toHaveLength(1);
    expect(session.getState()).toMatchObject({ refused: true, save: 'failed' });
  });

  test('a viewer’s browser never tries to save text', async () => {
    const { edits, write } = open('viewer');
    write('not allowed');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(edits()).toHaveLength(0);
  });
});

describe('live updates', () => {
  const remoteEdit = (session: DocumentSession, text: string) => {
    const other = new Y.Doc();
    Y.applyUpdate(other, Y.encodeStateAsUpdate(session.doc));
    const paragraph = new Y.XmlElement('paragraph');
    paragraph.insert(0, [new Y.XmlText(text)]);
    other.getXmlFragment(TEXT_FIELD).insert(1, [paragraph]);
    return toBase64(Y.encodeStateAsUpdate(other, Y.encodeStateVector(session.doc)));
  };

  test('text from others appears, isn’t sent back, and a new connection continues after it', async () => {
    const { session, edits, streams } = open();
    streams[0]!.send('ready', { role: 'editor' });
    streams[0]!.send('update', { update: remoteEdit(session, 'from Tom') }, '7');
    expect(session.doc.getXmlFragment(TEXT_FIELD).toString()).toContain('from Tom');
    streams[0]!.send('renew', {});
    await vi.advanceTimersByTimeAsync(1_000);
    expect(streams.map((stream) => stream.since)).toEqual([4, 7]);
    expect(edits()).toHaveLength(0);
  });

  test('a refused connection is retried', async () => {
    const { session, streams } = open();
    streams[0]!.readyState = 2;
    streams[0]!.onerror?.();
    expect(session.getState().live).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(3_500);
    expect(streams).toHaveLength(2);
    streams[1]!.send('ready', { role: 'editor' });
    expect(session.getState().live).toBe('live');
  });

  test('losing access ends the session', async () => {
    const { session, sent, streams } = open();
    streams[0]!.send('people', { tabs: [{ clientId: 99, user: { id: 'tom', name: 'Tom', color: '#000' }, cursor: null }] });
    expect(session.awareness.states.has(99)).toBe(true);
    streams[0]!.send('access', { role: null });
    expect(session.getState().role).toBeNull();
    expect(session.awareness.states.has(99)).toBe(false);
    expect(streams[0]!.readyState).toBe(2);
    const before = sent.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toHaveLength(before);
  });

  test('other people’s changes to comments or shares are announced', () => {
    const { streams, onChanged } = open();
    streams[0]!.send('changed', {});
    expect(onChanged).toHaveBeenCalledOnce();
  });
});
