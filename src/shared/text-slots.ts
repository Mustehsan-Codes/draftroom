import * as Y from 'yjs';
import { documentSchema } from './editor-schema';

/**
 * Gives every empty paragraph or heading its Yjs text object before anyone types in it.
 *
 * Without this, the first letter creates that object. Two people starting in the same empty paragraph at the same
 * moment would create two, and the editor binding repeats or reorders letters when it merges them into one.
 */
export function addTextSlots(node: Y.XmlFragment): void {
  if (node instanceof Y.XmlElement && node.length === 0) {
    if (documentSchema.nodes[node.nodeName]?.isTextblock) node.insert(0, [new Y.XmlText()]);
    return;
  }
  for (const child of node.toArray()) if (child instanceof Y.XmlElement) addTextSlots(child);
}

/** Does the same for blocks this browser adds later, for example by pressing Enter. */
export function keepTextSlots(text: Y.XmlFragment): void {
  text.observeDeep((events, transaction) => {
    if (!transaction.local) return;
    for (const event of events) {
      for (const item of event.changes.added) {
        for (const added of item.content.getContent()) if (added instanceof Y.XmlElement) addTextSlots(added);
      }
    }
  });
}
