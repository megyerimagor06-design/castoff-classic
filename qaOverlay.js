// CASTOFF Core-01 QA: on-device frame-pacing recorder for the real iPhone trial.
// Observes only (timestamps and counts); never changes game state, input, audio or rendering.
// Inclusion (Main, in the staged web shell, before launch.js, and listed in sw.js so it is cached offline):
//   <script src="./qaOverlay.js"></script>
// Switching it on (it must happen before PLAY, because the hooks have to be in place before Unity starts):
//   - in the Home Screen app: on the boot screen, while PLAY CASTOFF is showing, hold the logo for 2 s.
//     The choice is stored in this app's own localStorage ("castoff-qa-on") and survives restarts;
//     hold the logo 2 s again to switch it off (the page reloads without hooks).
//   - in a browser tab: ?qa=1 records for that page load only.
// Without either it installs no hook; it only listens for that one press on the boot logo.
// While recording: a small "QA REC" label shows; a 3-finger press held for 1.5 s opens the report (COPY / SHARE).
// The summary is saved every 5 s under "castoff-qa-report"; the previous session's summary moves to
// "castoff-qa-report-prev" when a new recording starts. The boot screen of the same app shows a LAST QA REPORT
// button for it (an iPhone Home Screen app has its own storage, so Safari's ?qa=report cannot see it).
(function () {
  'use strict';
  if (window.__qaOverlayLoaded) return; window.__qaOverlayLoaded = true;   // included twice: keep one
  const mode = new URLSearchParams(location.search).get('qa');
  const KEY = 'castoff-qa-report', PREV = 'castoff-qa-report-prev', ON = 'castoff-qa-on';
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
  const byId = id => document.getElementById(id);
  function panel(text) {
    let el = byId('qa-report');
    if (!el) {
      el = document.createElement('div'); el.id = 'qa-report';
      el.style.cssText = 'position:fixed;inset:8px;z-index:99;background:#10191eee;color:#ede8d8;font:12px ui-monospace,monospace;padding:10px;display:flex;flex-direction:column;gap:8px';
      const ta = document.createElement('textarea'); ta.readOnly = true; ta.style.cssText = 'flex:1;background:#000;color:#cfe;font:11px ui-monospace,monospace';
      const row = document.createElement('div');
      for (const [label, fn] of [['COPY', () => { ta.select(); (navigator.clipboard?.writeText(ta.value) ?? Promise.reject()).catch(() => document.execCommand('copy')); }],
                                 ['SHARE', () => navigator.share?.({ title: 'CASTOFF QA', text: ta.value })],
                                 ['CLOSE', () => el.remove()]]) {
        const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'margin-right:8px;padding:10px 18px'; b.onclick = fn; row.append(b);
      }
      el.append(row, ta); document.body.append(el);
    }
    el.querySelector('textarea').value = text;
  }
  if (mode === 'report') {
    const show = () => panel('last: ' + (store.get(KEY) || 'none') + '\n\nprevious: ' + (store.get(PREV) || 'none'));
    if (document.body) show(); else add.call(document, 'DOMContentLoaded', show);
    return;
  }
  const source = mode === '1' ? 'url' : store.get(ON) === '1' ? 'stored' : null;
  if (source) record(source);
  bootControls(source);

  // Boot screen: the 2 s logo press that switches recording on or off, and the LAST QA REPORT button.
  function bootControls(active) {
    const logo = document.querySelector('#boot img') || document.querySelector('#boot h1'), start = byId('start'), status = byId('status');
    if (!logo || !start) return;
    const ready = () => !start.hidden && !byId('boot')?.hidden;   // PLAY is showing: Unity has not started yet
    const say = text => { if (status) status.textContent = text; };
    const onText = 'QA recorder ON. Play normally. Three fingers held 1.5 s show the report. Hold the logo 2 s to switch it off.';
    if (active) {
      const prev = store.get(PREV);
      if (prev) {
        const b = document.createElement('button'); b.id = 'qa-last'; b.textContent = 'LAST QA REPORT';
        b.style.cssText = 'background:transparent;color:#72f5db;font-size:12px;padding:8px 26px;margin-top:4px';
        b.onclick = () => panel(prev); start.after(b);
        add.call(start, 'click', () => b.remove());
      }
      // launch.js rewrites the status line after the loader and the offline check: keep the QA line while PLAY shows.
      const keep = () => { if (ready() && status && !status.textContent.startsWith('QA')) say(onText); };
      if (status) { const mo = new MutationObserver(() => { if (byId('boot')?.hidden) mo.disconnect(); else keep(); });
        mo.observe(status, { childList: true, characterData: true, subtree: true }); mo.observe(start, { attributes: true, attributeFilter: ['hidden'] }); }
      keep();
    }
    let timer = null;
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
    add.call(logo, 'pointerdown', () => {
      if (!ready()) return;
      cancel();
      timer = setTimeout(() => {
        timer = null; if (!ready()) return;
        if (active || store.get(ON) === '1') { store.del(ON); location.reload(); return; }
        store.set(ON, '1'); active = 'gesture'; record('gesture'); say(onText);
      }, 2000);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) add.call(logo, type, cancel);
  }

  function record(how) {
    if (window.__qaOverlay) return; window.__qaOverlay = how;
    const old = store.get(KEY); if (old) store.set(PREV, old);
    const now = () => performance.now();
    const d = { raf: [], loop: [], lis: [], grow: [], draw: [], downs: [], marks: [], t0: now() };
    const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
    let phase = '-';
    (function frame(t) { d.raf.push(now()); cap(d.raf, 20000); requestAnimationFrame(frame); })(0);
    const wraps = new WeakMap();
    const timed = new Set(['touchstart', 'touchend', 'touchmove', 'touchcancel', 'pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup']);
    EventTarget.prototype.addEventListener = function (type, fn, opts) {
      if (!timed.has(type) || typeof fn !== 'function') return add.call(this, type, fn, opts);
      let w = wraps.get(fn);
      if (!w) { w = function (e) { const t = now(), p = phase; phase = 'E'; try { return fn.call(this, e); } finally { phase = p; d.lis.push([t, now() - t, type]); cap(d.lis, 20000); } }; wraps.set(fn, w); }
      return add.call(this, type, w, opts);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, opts) { return remove.call(this, type, wraps.get(fn) ?? fn, opts); };
    add.call(window, 'pointerdown', e => { d.downs.push(now()); cap(d.downs, 5000); }, true);
    const grow = WebAssembly.Memory.prototype.grow;
    WebAssembly.Memory.prototype.grow = function (p) { const t = now(), r = grow.call(this, p); d.grow.push([t, now() - t, this.buffer.byteLength]); return r; };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      const gl = getContext.call(this, kind, ...rest);
      if (gl && /webgl/.test(kind) && !gl.__qaOverlay) {
        gl.__qaOverlay = true; d.gl = gl; const clear = gl.clear;
        gl.clear = function (m) { const l = d.loop.at(-1); if (l && l[1] === undefined && d.draw.at(-1) !== l[0]) { d.draw.push(l[0]); cap(d.draw, 20000); } return clear.call(this, m); };
      }
      return gl;
    };
    const hook = setInterval(() => {
      const f = window.createUnityInstance; if (!f || f.__qaOverlay) return;
      const w = async (...a) => {
        const u = await f(...a), m = u.Module, before = m.preMainLoop, after = m.postMainLoop;
        m.preMainLoop = function (...x) { d.loop.push([now()]); cap(d.loop, 20000); return before?.apply(this, x); };
        m.postMainLoop = function (...x) { after?.apply(this, x); const l = d.loop.at(-1); if (l) l[1] = now(); };
        d.boot = now(); return u;
      };
      w.__qaOverlay = true; window.createUnityInstance = w; clearInterval(hook);
    }, 20);
    const tagEl = () => { if (byId('qa-rec') || !document.body) return; const t = document.createElement('div'); t.id = 'qa-rec'; t.textContent = 'QA REC';
      t.style.cssText = 'position:fixed;left:calc(env(safe-area-inset-left) + 4px);bottom:calc(env(safe-area-inset-bottom) + 2px);z-index:98;pointer-events:none;font:9px ui-monospace,monospace;color:#72f5db;opacity:.6';
      document.body.append(t); };
    if (document.body) tagEl(); else add.call(document, 'DOMContentLoaded', tagEl);

    const q = (a, p) => a.length ? a[Math.max(0, Math.ceil(p * a.length) - 1)] : NaN;
    const r1 = x => Number.isFinite(x) ? Math.round(x * 10) / 10 : null;
    function stats(v) { const a = [...v].sort((x, y) => x - y); const s = a.reduce((x, y) => x + y, 0);
      return { n: a.length, mean: r1(s / a.length), p50: r1(q(a, .5)), p95: r1(q(a, .95)), p99: r1(q(a, .99)), max: r1(a.at(-1)),
        over25: a.filter(x => x > 25).length, over33: a.filter(x => x > 33.4).length, over50: a.filter(x => x > 50).length }; }
    function summary() {
      const from = (d.boot ?? d.t0) + 3000, gl = d.gl;
      const draws = d.draw.filter(t => t > from), gaps = draws.slice(1).map((t, i) => t - draws[i]);
      const loops = d.loop.filter(l => l[0] > from && l[1] !== undefined);
      const drawSet = new Set(draws);
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const resp = d.downs.filter(t => t > from).map(t => { const l = loops.find(x => x[0] >= t && drawSet.has(x[0])); return l ? l[1] - t : NaN; }).filter(Number.isFinite);
      const worst = gaps.map((g, i) => [g, draws[i]]).sort((a, b) => b[0] - a[0]).slice(0, 8).map(([g, t]) => {
        const lis = d.lis.filter(([s]) => s >= t && s < t + g).reduce((x, [, ms]) => x + ms, 0);
        const work = loops.find(l => l[0] === t); const empty = loops.filter(l => l[0] > t && l[0] < t + g && !drawSet.has(l[0])).length;
        return { at: r1((t - d.t0) / 1000), gap: r1(g), prevWork: r1(work ? work[1] - work[0] : NaN), listenerMs: r1(lis), emptyTicks: empty,
          grow: d.grow.filter(([s]) => s >= t && s < t + g).length };
      });
      const rafs = d.raf.filter(t => t > from);
      return JSON.stringify({ qa: 'castoff-core01-overlay-2', on: how, at: new Date().toISOString(), url: location.pathname + location.search,
        ua: navigator.userAgent, standalone: !!navigator.standalone,
        dpr: devicePixelRatio, screen: [screen.width, screen.height], inner: [innerWidth, innerHeight], cores: navigator.hardwareConcurrency,
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER), buffer: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null,
        seconds: r1((now() - from) / 1000), renderedFrameGap: stats(gaps), rafGap: stats(rafs.slice(1).map((t, i) => t - rafs[i])),
        loopWork: stats(loops.map(l => l[1] - l[0])), emptyTicks: loops.filter(l => !drawSet.has(l[0])).length,
        listener: stats(d.lis.filter(([s]) => s > from).map(([, ms]) => ms)), touchToFrameEnd: stats(resp),
        heapGrows: d.grow.length, heapMB: d.grow.length ? Math.round(d.grow.at(-1)[2] / 1048576) : null, growMsMax: r1(Math.max(0, ...d.grow.map(g => g[1]))),
        worst }, null, 1);
    }
    window.__qaOverlaySummary = summary;
    setInterval(() => { if (d.boot) store.set(KEY, summary()); }, 5000);
    let hold = null;
    add.call(window, 'touchstart', e => { if (e.touches.length >= 3 && !hold) hold = setTimeout(() => { hold = null; panel(summary()); }, 1500); }, { capture: true, passive: true });
    add.call(window, 'touchend', e => { if (e.touches.length < 3 && hold) { clearTimeout(hold); hold = null; } }, { capture: true, passive: true });
  }
})();
