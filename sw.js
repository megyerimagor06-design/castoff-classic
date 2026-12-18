'use strict';
// A new worker waits until the previous game's windows are closed.
const prefix = 'castoff03-web-';
const cacheName = prefix + '435f85f37be0ea35';
const files = {
  "Build/Web.data": "bc75f578e8687beb20d36bace2c7215d70ac2c8cb5289e2972ae8ecf4b64fab3",
  "Build/Web.wasm": "8d5d6e7ae9e869225f32a172a003c381261d8e4e3d810ae5bf028baeb8970142",
  "Build/Web.framework.js": "ece91cf1163c9cc1f2b45eeb7536a3f864939f4e812cf9a58674d28205c51749",
  "Build/Web.loader.js": "60a05db8d099ebac89ce8ac54bd40ca96c77b3a02174047e71d91bf939810682",
  "apple-touch-icon.png": "5eb6beafbc963727c67dd0d27565910a62608e06ea7bf007f09d0c1fe19f43a3",
  "icon-192.png": "e864d7e2349cb777f2df81ca776c7ed69b960f78ee2db2f4175ab1a76cedeaf1",
  "icon-512.png": "5aee880301aeb1c02f20aeacc02a3790e29fd7a4ab9120e49b503ff441321307",
  "app.webmanifest": "653361a956349c078ae0cae6ea1f67033b2643fe41412082b21eabf3c2ea07dd",
  "launch.js": "7786a265f52c96f0c84ea8072ea075a48b2813e3b1f809bdfee09f0792cda7fb",
  "index.html": "08442ca6a2c7898d6a04a0d3ad40dc426c7ebe65023d99a97c537563a53c780e",
  "qaOverlay.js": "52492e370274eece433fb7c8862e642b3653128869b650db8fc777677ba06f06"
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
