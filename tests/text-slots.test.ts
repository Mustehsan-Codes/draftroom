import { initProseMirrorDoc, updateYFragment } from '@tiptap/y-tiptap';
import { Transform } from '@tiptap/pm/transform';
import { expect, test } from 'vitest';
import * as Y from 'yjs';
import { contentToYDoc, yDocToContent } from '@/server/documents/store';
import { documentSchema, EMPTY_DOCUMENT, plainTextOf, TEXT_FIELD } from '@/shared/editor-schema';
import { keepTextSlots } from '@/shared/text-slots';

/** One person's browser: edits go through the same binding function the editor uses. */
class Writer {
  readonly doc = new Y.Doc();
  private readonly type = this.doc.getXmlFragment(TEXT_FIELD);

  constructor(state: Uint8Array) {
    Y.applyUpdate(this.doc, state);
    keepTextSlots(this.type);
  }

  edit(change: (transform: Transform) => void): void {
    const { doc: root, meta } = initProseMirrorDoc(this.type, documentSchema);
    const transform = new Transform(root);
    change(transform);
    this.doc.transact(() => updateYFragment(this.doc, this.type, transform.doc, meta));
  }

  /** Types at the end of the last paragraph. */
  write(letters: string): void {
    for (const letter of letters) this.edit((transform) => transform.insert(transform.doc.content.size - 1, documentSchema.text(letter)));
  }

  get text(): string {
    return plainTextOf(yDocToContent(this.doc));
  }
}

const sync = (a: Writer, b: Writer) => {
  const [fromA, fromB] = [Y.encodeStateAsUpdate(a.doc), Y.encodeStateAsUpdate(b.doc)];
  Y.applyUpdate(a.doc, fromB);
  Y.applyUpdate(b.doc, fromA);
};

function typeTogether(a: Writer, b: Writer): void {
  for (const [lower, upper] of [['one', 'ONE'], ['two', 'TWO'], ['three', 'THREE']] as const) {
    a.write(lower);
    b.write(upper);
    sync(a, b);
  }
  expect(a.text).toBe(b.text);
  const last = a.text.split('\n').at(-1)!;
  expect(last.replace(/[^a-z]/g, '')).toBe('onetwothree');
  expect(last.replace(/[^A-Z]/g, '')).toBe('ONETWOTHREE');
}

test('two people starting in the same empty document lose and repeat nothing', () => {
  const state = Y.encodeStateAsUpdate(contentToYDoc(EMPTY_DOCUMENT));
  typeTogether(new Writer(state), new Writer(state));
});

test('the same holds in a paragraph one of them has just added', () => {
  const state = Y.encodeStateAsUpdate(contentToYDoc({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First.' }] }] }));
  const [a, b] = [new Writer(state), new Writer(state)];
  a.edit((transform) => transform.split(transform.doc.content.size - 1));
  sync(a, b);
  typeTogether(a, b);
});
