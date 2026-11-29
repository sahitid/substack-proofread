import type { Editor, JSONContent } from '@tiptap/core';
import { TRACK_REMOTE_SYNC_META } from './trackchange';

/** Adopt saved content verbatim, without generating suggestions, saves, or undo entries. */
export function setSyncedContent(editor: Editor, doc: JSONContent): void {
  editor.chain()
    .setMeta(TRACK_REMOTE_SYNC_META, true)
    .setMeta('addToHistory', false)
    .setContent(doc, { emitUpdate: false })
    .run();
}
