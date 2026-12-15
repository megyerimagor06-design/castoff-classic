'use strict';
const byId = id => document.getElementById(id);
const start = byId('start'), statusLine = byId('status'), bar = byId('progress');
const canvas = byId('game'), note = byId('update');
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const worker = navigator.serviceWorker;
const revealUpdate = () => {
  note.hidden = false;
  setTimeout(() => {note.hidden = true;}, 6000);
};
function failed(error) {
  console.error(error);
  byId('boot').hidden = false;
  statusLine.textContent = 'Could not load CASTOFF. Check your connection and retry.';
  bar.hidden = true;
  start.textContent = 'RETRY';
  start.onclick = () => location.reload();
  start.hidden = false;
}
async function prepare() {
  start.hidden = true;
  statusLine.textContent = 'Preparing workshop…';
  bar.hidden = false;
  // Online launch never waits for a service worker or a large cache download.
  const install = byId('install');
  const help = standalone ? 'Online' : 'On iPhone, use Share → Add to Home Screen. Open the icon while connected.';
  const direct = new URLSearchParams(location.search).has('online');
  let playing = false;
  function showMessage(message) { if (!playing) statusLine.textContent = message; }
  async function checkCache() {
    if (!worker || direct) return;
    let reg = await worker.getRegistration('./');
    if (!reg || !reg.active) {
      install.hidden = false;
      install.onclick = async () => {
        install.hidden = true;
        showMessage('Saving offline files… You can start playing now.');
        try {
          reg = await worker.register('./sw.js', { updateViaCache:'none' });
          const first = reg.installing || reg.waiting;
          if (first) await new Promise((resolve,reject) => {
            const check = () => {
              if (first.state === 'activated') resolve();
              if (first.state === 'redundant') reject(Error('Cache installation failed'));
            };
            first.addEventListener('statechange',check);
            check();
          });
          if(!reg.active) throw Error('No active cache');
        } catch(e) {
          console.warn(e);
          showMessage('Online only. Check available storage and reconnect.');
          if (!playing) install.hidden = false;
          return;
        }
        watch(reg);
      };
    } else watch(reg);
    function watch(reg) {
      showMessage('Ready for offline play');
      if (reg.waiting) revealUpdate();
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if(next) next.addEventListener('statechange', () => {
          if (next.state === 'installed' && reg.active) revealUpdate();
        });
      });
      const update = () => {if (!document.hidden && navigator.onLine) reg.update().catch(() => {})};
      document.addEventListener('visibilitychange',update);
      update();
    }
  }
  await new Promise((resolve, reject) => {
    const loader = document.createElement('script');
    loader.src = './Build/Web.loader.js';
    loader.onload = resolve;
    loader.onerror = reject;
    document.head.append(loader);
  });
  bar.hidden = true;
  start.hidden = false;
  statusLine.textContent = help;
  checkCache().catch(e=>console.warn(e));
  start.onclick = async () => {
    playing = true;
    install.hidden = true;
    start.hidden = true;
    bar.hidden = false;
    statusLine.textContent = 'Starting the foundry…';
    canvas.focus();
    try {
      await createUnityInstance(canvas, {
        dataUrl:'./Build/Web.data',
        frameworkUrl:'./Build/Web.framework.js',
        codeUrl:'./Build/Web.wasm',
        streamingAssetsUrl:'StreamingAssets',
        companyName:'Castoff', productName:'CASTOFF', productVersion:'03',
        autoSyncPersistentDataPath:true,
        devicePixelRatio:Math.min(devicePixelRatio || 1, 1.0)
      }, p => { bar.value = p; });
      byId('boot').hidden = true;
      canvas.focus();
    } catch (e) { failed(e); }
  };
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault(), {passive:false});
prepare().catch(failed);
