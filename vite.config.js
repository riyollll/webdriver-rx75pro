import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';

function offlineShell() {
  return {
    name: 'rx-offline-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
        ...Object.keys(bundle).filter(name => !name.endsWith('.html')).map(name => './' + name)];
      const version = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const prefix = 'rx75-' + encodeURIComponent(self.registration.scope) + '-';
const cacheName = prefix + '${version}';
const files = ${JSON.stringify(assets)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match(new URL('./index.html', self.registration.scope))));
  } else {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
  }
});` });
    }
  };
}

export default defineConfig({ base: './', plugins: [offlineShell()] });
