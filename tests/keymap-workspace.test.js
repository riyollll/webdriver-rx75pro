import test from 'node:test';
import assert from 'node:assert/strict';
import { validLayer, decodeLayer, prepareLayer, slotForCode } from '../src/keymap-workspace.js';
import { RX_KEYS } from '../src/keyboard-keys.js';

test('layer drafts preserve unknown entries and trailing bytes', () => {
  const raw = Array(512).fill(0);
  raw.splice(0, 4, 0, 0, 0, 4);
  raw.splice(4, 4, 0, 3, 0, 6);
  raw.splice(8, 4, 9, 7, 6, 5);
  raw[510] = 0x5a; raw[511] = 0xa5;
  assert.ok(validLayer(raw));
  const { actions, unknown } = decodeLayer(raw, [0, 1, 2]);
  assert.equal(actions[0], 'KeyA');
  assert.equal(actions[1], 'combo:ControlLeft+ShiftLeft+KeyC');
  assert.equal(unknown, 1);
  const draft = prepareLayer(raw, actions);
  assert.deepEqual(draft.bytes, raw);
  assert.deepEqual(prepareLayer(raw, { 0: 'MediaPlayPause', 1: 'MouseLeft' }).bytes.slice(0, 8),
    [2, 0, 0, 0xcd, 1, 1, 1, 0]);
  assert.deepEqual(prepareLayer(raw, { 0: 'command:run' }).unsupported, ['0']);
  raw[511] = 0;
  assert.equal(validLayer(raw), false);
});

test('browser key codes resolve to physical layout slots', () => {
  assert.equal(slotForCode('KeyA', RX_KEYS), RX_KEYS.find(k=>k.name==='A').slot);
  assert.equal(slotForCode('ArrowLeft', RX_KEYS), RX_KEYS.find(k=>k.name==='Left').slot);
  assert.equal(slotForCode('Unidentified', RX_KEYS), undefined);
});
