import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Editor, type JSONContent } from '@tiptap/core';
import { undoDepth } from '@tiptap/pm/history';
import { editorExtensions } from '../lib/editor/extensions';
import { setSyncedContent } from '../lib/editor/sync';

const plainDoc = (text: string): JSONContent => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

function createEditor(trackChanges = true) {
  const editor = new Editor({
    element: null,
    extensions: editorExtensions({ trackChanges, userId: 'Guest', userName: 'Guest' }),
    content: plainDoc('Hello world'),
  });
  // Install the live editor's actual plugins without needing a DOM mount.
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

function markedText(editor: Editor, mark: string) {
  let text = '';
  editor.state.doc.descendants(node => {
    if (node.isText && node.marks.some(m => m.type.name === mark)) text += node.text;
  });
  return text;
}

for (const trackChanges of [true, false]) {
  const role = trackChanges ? 'guest' : 'owner';

  test(`${role}: repeated background refreshes preserve the unchanged document`, () => {
    const editor = createEditor(trackChanges);
    const before = editor.getJSON();
    let updates = 0;
    editor.on('update', () => updates++);

    for (let i = 0; i < 3; i++) setSyncedContent(editor, before);

    assert.deepEqual(editor.getJSON(), before);
    assert.equal(updates, 0, 'sync must not schedule another autosave');
    assert.equal(undoDepth(editor.state), 0, 'sync must not enter local undo history');
    editor.destroy();
  });

  test(`${role}: remote suggestions, comments, and formatting survive refresh verbatim`, () => {
    const editor = createEditor(trackChanges);
    const attrs = { 'data-op-user-id': 'Other', 'data-op-user-nickname': 'Other', 'data-op-date': 123 };
    const remote: JSONContent = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Title' }] },
        { type: 'paragraph', content: [
          { type: 'text', text: 'Keep ', marks: [{ type: 'bold' }, { type: 'comment', attrs: { id: 'thread' } }] },
          { type: 'text', text: 'old', marks: [{ type: 'deletion', attrs }] },
          { type: 'text', text: 'new', marks: [{ type: 'insertion', attrs }] },
          { type: 'footnoteAnchor', attrs: { raw: { number: 1 } } },
        ] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [plainDoc('List item').content![0]] }] },
        { type: 'paragraph' },
      ],
    };
    const expected = editor.schema.nodeFromJSON(remote).toJSON();

    setSyncedContent(editor, remote);
    setSyncedContent(editor, remote);

    assert.deepEqual(editor.getJSON(), expected);
    assert.equal(markedText(editor, 'deletion'), 'old');
    assert.equal(markedText(editor, 'insertion'), 'new');
    editor.destroy();
  });
}

test('guest: local replacement after sync tracks only the replaced word and remains undoable', () => {
  const editor = createEditor();
  setSyncedContent(editor, plainDoc('Hello world'));
  const before = editor.getJSON();
  editor.view.dispatch(editor.state.tr.insertText('friend', 7, 12));

  assert.equal(markedText(editor, 'deletion'), 'world');
  assert.equal(markedText(editor, 'insertion'), 'friend');
  assert.equal(editor.commands.undo(), true);
  assert.deepEqual(editor.getJSON(), before);
  assert.equal(editor.commands.redo(), true);
  assert.equal(markedText(editor, 'deletion'), 'world');
  assert.equal(markedText(editor, 'insertion'), 'friend');
  editor.destroy();
});

test('guest: typing after sync creates an insertion without crossing out existing text', () => {
  const editor = createEditor();
  setSyncedContent(editor, plainDoc('Hello world'));
  editor.view.dispatch(editor.state.tr.insertText('!', 12));

  assert.equal(markedText(editor, 'deletion'), '');
  assert.equal(markedText(editor, 'insertion'), '!');
  assert.equal(editor.state.doc.textContent, 'Hello world!');
  editor.destroy();
});

test('owner: direct edits after sync stay untracked', () => {
  const editor = createEditor(false);
  setSyncedContent(editor, plainDoc('Hello world'));
  editor.view.dispatch(editor.state.tr.insertText('friend', 7, 12));

  assert.equal(editor.state.doc.textContent, 'Hello friend');
  assert.equal(markedText(editor, 'deletion'), '');
  assert.equal(markedText(editor, 'insertion'), '');
  editor.destroy();
});
