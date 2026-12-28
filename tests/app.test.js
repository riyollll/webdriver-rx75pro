import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';

test('Preact app renders and preserves lighting selections', async () => {
  const window = new Window({ url: 'https://example.test/' });
  for (const key of ['window', 'document', 'navigator', 'localStorage']) {
    Object.defineProperty(globalThis, key, { value: key === 'window' ? window : window[key], configurable: true });
  }
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => null;
  document.body.innerHTML = '<div id="app"></div>';
  const { h, render } = await import('preact');
  const { default: App } = await import('../src/app.js');
  render(h(App), document.getElementById('app'));
  const tick = () => new Promise(resolve => setTimeout(resolve, 20));
  await tick();
  const button = label => [...document.querySelectorAll('button')].find(b => b.textContent.includes(label));
  assert.ok(button('Menyala tetap'));
  button('Menyala tetap').click();
  await tick();
  const green = document.querySelector('[aria-label="Warna #00ff00"]');
  assert.ok(green);
  green.click();
  await tick();
  button('Bernapas').click();
  await tick();
  button('Menyala tetap').click();
  await tick();
  assert.equal(document.querySelector('input[type="color"]').value, '#00ff00');
  button('Pelangi').click();
  await tick();
  const cycle = [...document.querySelectorAll('label')].find(l => l.textContent.includes('Warna berganti'))?.querySelector('input');
  assert.ok(cycle?.disabled && cycle.checked);
  render(null, document.getElementById('app'));
  await window.happyDOM.abort();
});
