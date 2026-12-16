'use strict';
// A new worker waits until the previous game's windows are closed.
const prefix = 'castoff03-web-';
const cacheName = prefix + '3f8b06e1e1d474c0';
const files = {
  "Build/Web.data": "df31a8f7808ed45922b70069bef932173e40d0d4e6d213388baf283ee4fde6e7",
  "Build/Web.wasm": "ba5d19403449d817e1045638cf3e9bc1ddef041d8e01e8c421675d01945905a8",
  "Build/Web.framework.js": "b3c62fb089d2bf87e1fc209d9bf5dbae39a18b3156713623e0a3bcb03608e6a5",
  "Build/Web.loader.js": "9ef2fde6f775a7c64e3bb154f97d3d0873647214a46a117d02ad5abb4bb764d8",
  "apple-touch-icon.png": "5eb6beafbc963727c67dd0d27565910a62608e06ea7bf007f09d0c1fe19f43a3",
  "icon-192.png": "e864d7e2349cb777f2df81ca776c7ed69b960f78ee2db2f4175ab1a76cedeaf1",
  "icon-512.png": "5aee880301aeb1c02f20aeacc02a3790e29fd7a4ab9120e49b503ff441321307",
  "app.webmanifest": "653361a956349c078ae0cae6ea1f67033b2643fe41412082b21eabf3c2ea07dd",
  "launch.js": "0f0e424a845d668b314c8b159ad7d4ec1888bb8e27254b4b7ccf48f6aa4c5d22",
  "index.html": "8d4306445ae98c721b0599bc9b88ac60aaccc7b734e803e8a31af742348f277a"
};
const url = path => new URL(path, self.registration.scope).href;
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  for (const [path, expected] of Object.entries(files)) {
    const response = await fetch(url(path), {cache:'no-store', redirect:'error'});
    if (!response.ok) throw Error(path);
    const bytes = await response.clone().arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, b => b.toString(16).padStart(2,'0')).join('');
    if (hash !== expected) throw Error('Incomplete update: ' + path);
    await cache.put(url(path), response);
  }
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
  }
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (new URL(request.url).searchParams.has('online') ||
      (request.referrer && new URL(request.referrer).searchParams.has('online'))) return;
  const path = request.url.split('?')[0];
  const key = path === self.registration.scope ? url('index.html') : path;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(key))
    .then(hit => hit || fetch(request)));
});
