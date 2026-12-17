'use strict';
// A new worker waits until the previous game's windows are closed.
const prefix = 'castoff03-web-';
const cacheName = prefix + '010c42ac746ff6a8';
const files = {
  "Build/Web.data": "68f3ed0c7f0a22a928bd7778d9548b9c125e41c04c37c5f839284f6c1fd909e6",
  "Build/Web.wasm": "1bd711e89dbfdc59cdb1b0a6a58021028f226a38d013dddff77717db5d6ed17b",
  "Build/Web.framework.js": "f83af01babaf3661c95c448d8956ba1fb5f7af058e5b9f4c963a2d0706ad27be",
  "Build/Web.loader.js": "2bf0b6c79c0037cb0a062e8297abf9d69373580e4c4b41f0f2e0b02e1ac59a4b",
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
