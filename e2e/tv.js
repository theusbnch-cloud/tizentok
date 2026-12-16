'use strict';
// Simulador de TV para o TikTizen: abre o tiktok.com de verdade num Chromium como o da TV,
// injeta o userScript.js do jeito que o TizenBrew injeta (Runtime.evaluate em cada contexto
// novo), aperta as teclas do controle com eventos reais (Input.dispatchKeyEvent) e grava
// fotos, tempos e erros de cada passo em e2e/out/<perfil>/.
//
// Uso: node tv.js [--profile tv94|tv85|perf] [--cpu 4] [--only nome,nome] [--headless]
//   tv94 / tv85: Chromium 94 / 85 (motor das TVs Tizen 7 / 6.5). Sem H.264: o video nao toca,
//                serve para ver se o TikTok e o modulo funcionam num navegador antigo.
//   perf:        Chrome instalado (toca video) com a CPU mais lenta, para medir fluidez.

const fs = require('fs');
const path = require('path');
const os = require('os');
let puppeteer = require('puppeteer-core');

const args = process.argv.slice(2);
function arg(name, def) { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def; }

const PROFILES = {
  tv94: { exe: path.join(__dirname, '.browsers/chromium/win64-911519/chrome-win/chrome.exe'), chrome: '94.0.4606.0', tizen: '7.0' },
  tv85: { exe: path.join(__dirname, '.browsers/chromium/win64-782560/chrome-win/chrome.exe'), chrome: '85.0.4183.0', tizen: '6.5' },
  perf: { exe: 'C:/Program Files/Google/Chrome/Application/chrome.exe', chrome: '94.0.4606.0', tizen: '7.0' },
  // o mais perto da TV: Chromium 94 com H.264 (Electron 15), CPU mais lenta
  tv: { electron: path.join(__dirname, 'el94/node_modules/electron/dist/electron.exe'), main: 'el94/main.js', chrome: '94.0.4606.31', tizen: '7.0' },
  // Tizen 6.5 (TVs 2021): Chromium 85 com H.264 (Electron 10); precisa do puppeteer da mesma epoca
  tv65: { electron: path.join(__dirname, 'el85/node_modules/electron/dist/electron.exe'), main: 'el85/main.js', legacy: true, chrome: '85.0.4183.93', tizen: '6.5' },
  // Tizen 5.5 (TVs 2020, ex.: Q60T): Chromium 69 com H.264 (Electron 4); puppeteer 1.9, da mesma epoca
  tv55: { electron: path.join(__dirname, 'el69/node_modules/electron/dist/electron.exe'), main: 'el69/main.js', legacy: '69', chrome: '69.0.3497.106.1', tizen: '5.5' }
};
const profName = arg('profile', 'tv94');
const prof = PROFILES[profName];
if (!prof) { console.error('perfil desconhecido: ' + profName); process.exit(1); }
if (prof.legacy) puppeteer = require(prof.legacy === '69' ? 'puppeteer-core-69' : 'puppeteer-core-legacy');
if (prof.legacy === '69') {                     // o Chromium 69 do Electron 4 nao tem contextos separados: responde a lista vazia
  const C = require('puppeteer-core-69/lib/Connection').Connection, send0 = C.prototype.send;
  C.prototype.send = function (m, p) { return m === 'Target.getBrowserContexts' ? Promise.resolve({ browserContextIds: [] }) : send0.call(this, m, p); };
}
const CPU = Number(arg('cpu', /^(perf|tv|tv65|tv55)$/.test(profName) ? 4 : 2));
const ONLY = arg('only', '') ? String(arg('only')).split(',') : null;
const HEADLESS = !!arg('headless', false);
const NO_MOD = !!arg('sem-modulo', false);
if (arg('autoplay-estrito', false)) process.env.TTF_AUTOPLAY = 'document-user-activation-required';   // regra padrao do Chromium: som so depois de interagir        // comparacao: o mesmo TikTok sem o TikTizen
const UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen ' + prof.tizen + ') AppleWebKit/537.36 (KHTML, like Gecko) ' +
  prof.chrome + '/' + prof.tizen + ' TV Safari/537.36';
const SRC = fs.readFileSync(path.join(__dirname, '..', 'userScript.js'), 'utf8') + '\n//# sourceURL=tiktizen.js';
const CPU_PROF = !!arg('cpu-perfil', false);     // grava o perfil de CPU e lista as funcoes do modulo que mais pesam
// so no teste: guarda cada pause() de video com a origem, para achar quem pausa o video novo
const PAUSE_LOG = "try{if(!window.__pz){window.__pz=[];var P=HTMLMediaElement.prototype,op=P.pause;P.pause=function(){try{var r=this.getBoundingClientRect(),c=r.top<540&&r.bottom>540&&r.height>200;" +
  "var st=String(new Error().stack||'').split('\\n').slice(2,7).map(function(x){return x.trim().replace(/https?:\\/\\/[^ )]*\\//,'').slice(0,90)}).join(' < ');" +
  "window.__pz.push({t:Math.round(performance.now()),c:c,ct:Math.round(this.currentTime*10)/10,st:st});if(window.__pz.length>200)window.__pz.shift()}catch(e){}return op.apply(this,arguments)}}}catch(e){}";
const OUT = path.join(__dirname, 'out', profName + (NO_MOD ? '-sem-modulo' : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const KEYS = { up: 38, down: 40, left: 37, right: 39, ok: 13, back: 10009, red: 403, green: 404, yellow: 405, blue: 406, play: 10252 };
const report = { profile: profName, chrome: prof.chrome, cpu: CPU, ua: UA, steps: [], console: [], pageErrors: [], findings: [] };
let shotN = 0;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// o puppeteer 1.9 (Chromium 69) nao aceita browserURL: pega o endereco do websocket em /json/version
async function connectEl() {
  if (prof.legacy !== '69') return puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null, protocolTimeout: 120000 });
  const ws = await new Promise((ok, bad) => require('http').get('http://127.0.0.1:9333/json/version', (r) => { let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => { try { ok(JSON.parse(b).webSocketDebuggerUrl); } catch (e) { bad(e); } }); }).on('error', bad));
  return puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: null });
}
async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttf-tv-'));
  let browser, elProc = null;
  if (prof.electron) {
    elProc = require('child_process').spawn(prof.electron, [path.join(__dirname, prof.main), '--user-data-dir=' + userDir], { stdio: 'ignore', env: Object.assign({}, process.env, { TTF_PORT: '9333' }) });
    for (let i = 0; i < 40 && !browser; i++) { await sleep(500); browser = await connectEl().catch(() => null); }
    if (!browser) throw new Error('Electron nao abriu');
  } else browser = await puppeteer.launch({
    executablePath: prof.exe,
    headless: HEADLESS ? 'shell' : false,
    defaultViewport: null,
    userDataDir: userDir,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--window-size=1920,1080', '--window-position=0,0', '--autoplay-policy=no-user-gesture-required',
      '--lang=pt-BR', '--force-device-scale-factor=1', '--no-first-run', '--no-default-browser-check'],
    protocolTimeout: 120000
  });
  let page = null;
  for (let i = 0; i < 20 && !page; i++) { page = (await browser.pages())[0]; if (!page) await sleep(300); }
  if (!page) page = await browser.newPage();
  if (!prof.electron) await page.setViewport({ width: 1920, height: 1080 });
  const cdp = await page.target().createCDPSession();

  await cdp.send('Network.enable');
  await cdp.send('Network.setUserAgentOverride', { userAgent: UA, acceptLanguage: 'pt-BR,pt;q=0.9' });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  // a TV da foto do usuario abre o TikTok no tema claro: o simulador tambem (--escuro para o outro)
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: arg('escuro', false) ? 'dark' : 'light' }] }).catch(() => {});
  // a TV mostra a pagina em 1920x1080; a janela do Windows pode sair menor (barra de tarefas, escala): fixa por emulacao
  { const wh = String(arg('tela', '1920x1080')).split('x').map(Number); await cdp.send('Emulation.setDeviceMetricsOverride', { width: wh[0], height: wh[1], deviceScaleFactor: 1920 / wh[0], mobile: false }); }
  // rede de uma TV no Wi-Fi: 25 Mbit/s, 40 ms
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });

  // Igual ao TizenBrew: avalia o modulo em cada contexto de execucao novo (o script ignora iframes)
  await cdp.send('Runtime.enable');
  const netLog = [];
  if (arg('rede-log', false)) {
    await cdp.send('Network.enable');
    const reqs = {};
    cdp.on('Network.requestWillBeSent', (e) => { const u = e.request.url; if (/webapp-prime|mime_type=video/.test(u) && e.type !== 'Preflight') { const fr = e.initiator && e.initiator.stack && e.initiator.stack.callFrames; let who = 'tiktok'; (function chk(st) { for (; st; st = st.parent) for (const f of st.callFrames || []) if (/tiktizen/.test(f.url) || /preFetch/.test(f.functionName)) who = 'MODULO'; })(e.initiator && e.initiator.stack); reqs[e.requestId] = { t: Math.round(e.timestamp * 1000), type: e.type, host: u.split('/')[2], path: u.split('?')[0].slice(-24), range: e.request.headers.Range || e.request.headers.range || '', init: who }; } });
    cdp.on('Network.responseReceived', (e) => { const r = reqs[e.requestId]; if (r) { r.status = e.response.status; r.cache = (r.cache || '') + (e.response.fromDiskCache ? 'disco' : e.response.fromPrefetchCache ? 'prefetch' : ''); r.cr = e.response.headers['content-range'] || e.response.headers['Content-Range'] || ''; r.cc = (e.response.headers['cache-control'] || e.response.headers['Cache-Control'] || '').slice(0, 40); } });
    cdp.on('Network.requestServedFromCache', (e) => { const r = reqs[e.requestId]; if (r) r.cache = 'CACHE'; });
    cdp.on('Network.loadingFailed', (e) => { const r = reqs[e.requestId]; if (r) { r.kb = 'falhou:' + (e.canceled ? 'cancelado' : e.errorText); if (netLog.length < 300) netLog.push(r); delete reqs[e.requestId]; } });
    cdp.on('Network.loadingFinished', (e) => { const r = reqs[e.requestId]; if (r) { r.kb = Math.round(e.encodedDataLength / 1024); if (netLog.length < 200) netLog.push(r); delete reqs[e.requestId]; } });
  }
  cdp.on('Runtime.executionContextCreated', (e) => {
    const aux = e.context.auxData || {};
    if (aux.isDefault === false) return;          // mundos isolados do proprio puppeteer
    cdp.send('Runtime.evaluate', { contextId: e.context.id, expression: PAUSE_LOG }).catch(() => {});
    if (arg('ls', '')) cdp.send('Runtime.evaluate', { contextId: e.context.id, expression: String(arg('ls')).split(',').map((kv) => { const [k, v] = kv.split('='); return "try{localStorage.setItem('ttf." + k + "'," + JSON.stringify(v) + ")}catch(e){}"; }).join(';') }).catch(() => {});
    if (arg('pre', '')) cdp.send('Runtime.evaluate', { contextId: e.context.id, expression: fs.readFileSync(path.resolve(String(arg('pre'))), 'utf8') }).catch(() => {});
    if (!NO_MOD) cdp.send('Runtime.evaluate', { expression: SRC, contextId: e.context.id }).catch(() => {});
    if (arg('troca-detalhe', false)) cdp.send('Runtime.evaluate', { contextId: e.context.id, expression:
      "try{window.__sc=[];var st=function(){return (new Error().stack||'').split('\\n').slice(2,6).map(function(l){return l.replace(/^\\s+at /,'').replace(/https?:[^ )]*\\//,'').slice(0,70)}).join(' < ')};" +
      "var d=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');Object.defineProperty(Element.prototype,'scrollTop',{configurable:true,get:d.get,set:function(v){if(this.id==='column-list-container')window.__sc.push(Math.round(performance.now())+' top='+Math.round(v)+' '+st());return d.set.call(this,v)}});" +
      "var fo=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(){var a=this.closest&&this.closest('#column-list-container');if(a)window.__sc.push(Math.round(performance.now())+' focus '+this.tagName+'.'+String(this.className).slice(0,30)+' '+JSON.stringify(arguments[0]||'')+' '+st());return fo.apply(this,arguments)};document.addEventListener('scroll',function(e){var t=e.target;if(t&&t.id==='column-list-container')window.__sc.push(Math.round(performance.now())+' evento-scroll top='+Math.round(t.scrollTop)+' foco='+(document.activeElement&&document.activeElement.tagName))},true);['scrollTo','scrollBy','scrollIntoView'].forEach(function(k){var f=Element.prototype[k];if(f)Element.prototype[k]=function(){var a=this.closest&&this.closest('#column-list-container');if(a||this.id==='column-list-container')window.__sc.push(Math.round(performance.now())+' '+k+' '+(this.tagName)+' '+JSON.stringify(arguments[0]||'').slice(0,40)+' '+st());return f.apply(this,arguments)}})}catch(e){}" }).catch(() => {});
    cdp.send('Runtime.evaluate', { contextId: e.context.id, expression:
      "try{window.__lt=[];new PerformanceObserver(function(l){l.getEntries().forEach(function(x){window.__lt.push(Math.round(x.duration))})}).observe({entryTypes:['longtask']})}catch(e){}" }).catch(() => {});
  });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message || e).slice(0, 300)));

  async function key(name, holdMs) {
    const code = KEYS[name];
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, key: name === 'ok' ? 'Enter' : '' });
    if (holdMs) {                                   // segurar: repeticoes como o controle da TV
      const t0 = Date.now();
      while (Date.now() - t0 < holdMs) { await sleep(100); await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', autoRepeat: true, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code }); }
    }
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
    await sleep(250);
  }
  async function typeText(t) { for (const ch of t) { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) }); await sleep(80); } }
  async function state() {
    return page.evaluate(function () {
      var v = null, vs = document.querySelectorAll('video'), i;
      var s = window.__ttf ? window.__ttf.state() : null;
      for (i = 0; i < vs.length; i++) { var r = vs[i].getBoundingClientRect(); if (r.top < 540 && r.bottom > 540 && r.height > 200) { v = vs[i]; break; } }
      var q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
      var ring = document.getElementById('ttf-ring');
      var list = document.getElementById('column-list-container');
      return { ttf: s, ready: document.documentElement.getAttribute('data-ready'), path: location.pathname,
        video: v ? { paused: v.paused, ended: v.ended, d: Math.round(v.duration * 10) / 10, t: Math.round(v.currentTime * 10) / 10, rs: v.readyState, w: v.videoWidth, h: v.videoHeight, err: v.error ? v.error.code : 0, dropped: q ? q.droppedVideoFrames : null, total: q ? q.totalVideoFrames : null } : null,
        ring: ring && ring.style.display === 'block' ? ring.getBoundingClientRect().toJSON() : null,
        scrollTop: list ? list.scrollTop : null, longtasks: (window.__lt || []).length, longMax: Math.max.apply(null, [0].concat(window.__lt || [])),
        dialogs: Array.prototype.slice.call(document.querySelectorAll('[role="dialog"],[aria-modal="true"],[class*="DivModalContainer"],[class*="TUXModal"]')).filter(function (e) { return e.getClientRects().length; }).map(function (e) { return (e.id || '') + '.' + String(e.className).slice(0, 60) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + ' "' + e.textContent.replace(/\s+/g, ' ').slice(0, 60) + '"'; }) };
    }).catch((e) => ({ error: e.message }));
  }
  async function step(name, fn, force) {
    if (!force && ONLY && !ONLY.some((o) => name.indexOf(o) === 0)) return;
    const t0 = Date.now();
    let err = null, extra;
    try { extra = await fn(); } catch (e) { err = e.message; }
    const st = await state();
    const file = String(++shotN).padStart(2, '0') + '-' + name.replace(/[^a-z0-9]+/gi, '-') + '.png';
    await page.screenshot({ path: path.join(OUT, file) }).catch(() => {});
    if (st.dialogs && st.dialogs.length) {        // guarda o HTML dos avisos do TikTok para ajustar os seletores
      const html = await page.evaluate(function () {
        return Array.prototype.slice.call(document.querySelectorAll('[role="dialog"],[aria-modal="true"],[class*="DivModalContainer"],[class*="TUXModal"],#loginModalContentContainer'))
          .filter(function (e) { return e.getClientRects().length; })
          .map(function (e) { var r = e.getBoundingClientRect(); return '<!-- ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' pos=' + getComputedStyle(e).position + ' -->\n' + e.outerHTML.replace(/<path[^>]*>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').slice(0, 30000); }).join('\n\n');
      }).catch(() => '');
      fs.writeFileSync(path.join(OUT, file.replace('.png', '.html')), html);
    }
    const rec = { name, ms: Date.now() - t0, shot: file, err, extra, state: st };
    report.steps.push(rec);
    console.log('[' + profName + '] ' + name + (err ? ' ERRO ' + err : '') + ' -> ' + JSON.stringify({ mode: st.ttf && st.ttf.mode, modal: st.ttf && st.ttf.modal, video: st.video, ring: !!st.ring, extra }).slice(0, 400));
    return rec;
  }
  function find(msg) { report.findings.push(msg); console.log('  ! ' + msg); }

  // Resolve os avisos do TikTok so com teclas, como uma pessoa faria no controle
  async function resolveModals(where) {
    for (let k = 0; k < 10; k++) {
      const st = await state();
      const t = st.ttf || {};
      if (!t.modal) return true;
      const targets = t.targets || [];
      const focus = t.focus || '';
      let action;
      if (targets.indexOf('Pular') >= 0) action = 'voltar (Pular)';
      else if (targets.some((x) => /^(Mês|Dia|Ano)/.test(x)) || /^(Janeiro|Fevereiro|Mês)/.test(focus)) action = 'aniversario';
      else if (/Concordar|Continuar|Aceitar/i.test(focus)) action = 'ok (' + focus + ')';
      else action = 'voltar';
      await step('aviso-' + t.modal + '-' + action.split(' ')[0], async () => {
        if (action === 'aniversario' || action.indexOf('ok') === 0) {
          // Nao preenche data nem aceita termos em nome de ninguem: confere a navegacao e tira o aviso so da pagina de teste
          let nav = {};
          if (action === 'aniversario') {
            await key('ok'); await sleep(500);
            const open = await state(); nav.abriu = (open.ttf.targets || []).length;
            await key('down'); await key('down'); await sleep(300);
            nav.foco = ((await state()).ttf || {}).focus;
            await key('back'); await sleep(500);
            const closed = await state(); nav.fechou = (closed.ttf.targets || []).length;
            if (!(nav.abriu > 6 && nav.fechou < 8)) find('lista do aniversario nao abriu/fechou pelo controle: ' + JSON.stringify(nav));
          }
          await page.evaluate(() => { ['#loginModalContentContainer', '[class*="DivModalContainer"]', '[class*="PCBackdrop"]'].forEach(function (q) { Array.prototype.forEach.call(document.querySelectorAll(q), function (e) { var top = e.closest('[class*="DivModalContainer"]') || e; if (top.parentNode) top.parentNode.removeChild(top); }); }); });
          await sleep(1000);
          return { where, action: action + ' (removido so no teste)', nav, targets: targets.slice(0, 8), focus };
        }
        else { await key('back'); await sleep(1500); }
        return { where, action, targets: targets.slice(0, 8), focus };
      }, true);
    }
    find('aviso do TikTok nao saiu com o controle (' + where + ')');
    return false;
  }

  // ---------- roteiro ----------
  const tStart = Date.now();
  await step('abertura', async () => {
    await page.goto('https://www.tiktok.com/foryou', { waitUntil: 'domcontentloaded', timeout: 60000 });
    let ready = 0, playing = 0;
    for (let i = 0; i < 120; i++) {
      const s = await page.evaluate(() => ({ r: document.documentElement.getAttribute('data-ready'), p: Array.prototype.some.call(document.querySelectorAll('video'), (v) => !v.paused && v.readyState >= 3), m: !!window.__ttf })).catch(() => ({}));
      if (s.r && !ready) ready = Date.now() - tStart;
      if (s.p && !playing) playing = Date.now() - tStart;
      if (ready && (playing || i > 40)) break;
      await sleep(250);
    }
    if (!ready) find('a tela de abertura nunca saiu (data-ready ausente)');
    return { readyMs: ready, playingMs: playing };
  });
  await step('feed-parado-8s', async () => { await sleep(8000); });
  if (arg('buffer-longo', false)) {
    let d = 0;
    for (let i = 0; i < 25 && d < 60; i++) {
      await resolveModals('buffer');
      d = await page.evaluate(() => { var v = window.__ttf && document.querySelectorAll('video'); var arts = document.querySelectorAll('article[data-e2e="recommend-list-item-container"]'), cur = null; [].forEach.call(arts, function (a) { var b = a.getBoundingClientRect(); if (b.top < 540 && b.bottom > 540) cur = a; }); var cv = cur && cur.querySelector('video'); return cv && isFinite(cv.duration) ? cv.duration : 0; });
      if (d < 60) { await key('down'); await sleep(2500); }
    }
    await step('buffer-longo', async () => {
      const out = [];
      for (let i = 0; i < 25; i++) {
        await sleep(2000);
        out.push(await page.evaluate(() => {
          var arts = document.querySelectorAll('article[data-e2e="recommend-list-item-container"]'), cur = null; [].forEach.call(arts, function (a) { var b = a.getBoundingClientRect(); if (b.top < 540 && b.bottom > 540) cur = a; });
          var v = cur && cur.querySelector('video'); if (!v) return 'sem video';
          var ah = 0, b = v.buffered; for (var k = 0; k < b.length; k++) if (b.start(k) <= v.currentTime + 0.5 && b.end(k) > v.currentTime) ah = b.end(k) - v.currentTime;
          var st = window.__ttf.state();
          return 't=' + v.currentTime.toFixed(1) + '/' + Math.round(v.duration) + ' adiantado=' + ah.toFixed(0) + ' rs=' + v.readyState + (v.paused ? ' PAUSADO' : '') + ' esperas=' + st.cap + ' fila=' + st.capQ + ' heap=' + Math.round(performance.memory.usedJSHeapSize / 1048576);
        }));
        if (i === 8) await page.evaluate(() => { var arts = document.querySelectorAll('article[data-e2e="recommend-list-item-container"]'); [].forEach.call(arts, function (a) { var b = a.getBoundingClientRect(); var v = a.querySelector('video'); if (v && b.top < 540 && b.bottom > 540) v.currentTime += 90; }); });   // salto para fora do que esta guardado
      }
      return { duracao: d, amostras: out };
    });
  }
  if (arg('troca-detalhe', false)) for (let n = 1; n <= Number(arg('trocas', 5)); n++) {
    await resolveModals('detalhe');
    await step('troca-detalhe-' + n, async () => {
    await page.evaluate(() => { window.__sc = []; });
    await key('down'); const tr = [];
    for (let i = 0; i < 40; i++) {
      await sleep(250);
      if (arg('volta-forcada', false) && n === 3 && i === 2) await page.evaluate(() => { var l = document.getElementById('column-list-container'); l.scrollTop -= l.clientHeight; });   // simula o TikTok voltando a lista
      const r = await page.evaluate(() => {
        var arts = [].slice.call(document.querySelectorAll('article[data-e2e="recommend-list-item-container"]')), cur = -1;
        arts.forEach(function (a, i) { var b = a.getBoundingClientRect(); if (b.top < 540 && b.bottom > 540) cur = i; });
        var vs = [].map.call(document.querySelectorAll('video'), function (v) { var a = v.closest('article'); return (a ? arts.indexOf(a) : 'x') + ':' + (v.__ttfSrc != null ? 'H' : (v.getAttribute('src') ? 'S' : '-')) + v.readyState + (v.paused ? 'p' : 'P') + Math.round(v.currentTime * 10) / 10; });
        var ca = arts[cur], id = '';
        if (ca) { var lk = ca.querySelector('a[href*="/video/"]'), au = ca.querySelector('[data-e2e="video-author-uniqueid"],[data-e2e="feed-video-nickname"]'); id = lk ? lk.getAttribute('href').slice(-4) : au ? au.textContent.slice(0, 8) : (ca.querySelector('video') ? 'v' : '?'); }
        var l = document.getElementById('column-list-container');
        return cur + ' ' + vs.join(' ') + ' | n=' + arts.length + ' id=' + id + ' top=' + (l ? l.scrollTop : '?');
      });
      if (!tr.length || tr[tr.length - 1].s !== r) tr.push({ t: (i + 1) * 250, s: r });
    }
    const mem = await page.evaluate(() => { var m = performance.memory || {}; var b = 0; [].forEach.call(document.querySelectorAll('video'), function (v) { for (var k = 0; k < v.buffered.length; k++) b += v.buffered.end(k) - v.buffered.start(k); }); return 'MEM heap=' + Math.round((m.usedJSHeapSize || 0) / 1048576) + 'MB videos=' + document.querySelectorAll('video').length + ' buffer=' + b.toFixed(0) + 's'; });
    tr.push({ t: 0, s: mem });
    const sc = await page.evaluate(() => (window.__sc || []).slice(0, 40));
    return tr.slice(0, 10).concat(tr.slice(-1)).map((x) => x.t + 'ms ' + x.s).concat(sc.map((x) => 'SCROLL ' + x));
  }); }
  if (arg('rede-lenta', false)) await step('carregando-lento', async () => {   // rede ruim na troca: quem desenha "carregando" na tela
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 40e3, uploadThroughput: 20e3 });
    await key('down');
    const found = {}; let ours = 0;
    for (let i = 0; i < 50; i++) {
      await sleep(150);
      const r = await page.evaluate(() => {
        var out = [], ld = document.getElementById('ttf-load');
        [].forEach.call(document.querySelectorAll('body *'), function (e) {
          if (e.closest('#ttf-load,#ttf-nav,#ttf-ctl,#ttf-toast')) return;
          var b = e.getBoundingClientRect(); if (b.width < 8 || b.width > 260 || b.height < 8 || b.height > 260) return;
          if (Math.abs(b.left + b.width / 2 - 960) > 500 || Math.abs(b.top + b.height / 2 - 540) > 300) return;
          var c = typeof e.className === 'string' ? e.className : (e.className && e.className.baseVal) || '';
          if (!/load|spin|lottie|buffer|wait|indicator/i.test(c + ' ' + (e.getAttribute('data-e2e') || ''))) return;
          var cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return;
          out.push(e.tagName + '.' + c.replace(/css-[a-z0-9]+-[a-z0-9]+--/g, '').slice(0, 60) + (e.getAttribute('data-e2e') ? '[' + e.getAttribute('data-e2e') + ']' : '') + ' ' + [b.left, b.top, b.width, b.height].map(Math.round));
        });
        return { out: out, ours: !!ld && ld.style.display === 'block' };
      });
      if (r.ours) ours++;
      r.out.forEach((k) => { found[k] = (found[k] || 0) + 1; });
    }
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });
    await sleep(3000);
    return { doTikTok: found, nossas: ours };
  });
  if (arg('fantasma', false)) await step('anel-fantasma', async () => {   // o anel ou um aviso invisivel aparecendo sozinho no feed
    const seen = {}; let ringN = 0, modalN = 0, n = 0; const det = [];
    for (let i = 0; i < 125; i++) {
      const r = await page.evaluate(() => {
        var st = window.__ttf && window.__ttf.state(), ring = document.getElementById('ttf-ring');
        var on = !!ring && ring.style.display === 'block', rr = on ? ring.getBoundingClientRect() : null, d = null;
        if (st && st.modal) {
          var c = Array.prototype.filter.call(document.querySelectorAll('[class*="TUXModal"],[role="dialog"],[aria-modal="true"]'), function (e) { return e.getClientRects().length; });
          d = c.slice(-3).map(function (e) { var b = e.getBoundingClientRect(), ch = [], x = e; for (var k = 0; x && k < 8; k++, x = x.parentElement) { var cs = getComputedStyle(x); ch.push(cs.opacity + '/' + cs.visibility + '/' + (x.getAttribute('data-transition-status') || '')); }
            var hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            return { cls: String(e.className).slice(-40), r: [b.left, b.top, b.width, b.height].map(Math.round), chain: ch.join(' '), hit: hit ? (hit.tagName + '.' + String(hit.className).slice(-30)) : null, dentro: !!hit && e.contains(hit), txt: (e.textContent || '').slice(0, 40) }; });
        }
        return { modal: st && st.modal, focus: st && st.focus, ring: rr && [rr.left, rr.top, rr.width, rr.height].map(Math.round), d: d };
      });
      n++; if (r.ring) ringN++; if (r.modal) { modalN++; seen[r.modal] = (seen[r.modal] || 0) + 1; if (det.length < 3) det.push(r); }
      await sleep(200);
    }
    if (ringN) find('feed: anel apareceu ' + ringN + '/' + n + ' amostras ' + JSON.stringify(det[0] || {}).slice(0, 400));
    return { amostras: n, anel: ringN, aviso: modalN, tipos: seen, exemplos: det };
  });
  await step('barra-cheia', async () => {        // Voltar abre a barra; ▲▲ chega em Expandir; OK
    await key('back'); await sleep(300); await key('up'); await key('up'); await sleep(200); await key('ok'); await sleep(1500);
    return page.evaluate(() => document.documentElement.getAttribute('data-rail'));
  });
  await step('sonda-modal', async () => page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('[class*="TUXModal"]:not([class*="TUXModal-"]),[class*="TUXModal-wrapper"]'), function (m) {
    var chain = [], e = m;
    while (e && e !== document.body) { var cs = getComputedStyle(e); chain.push(String(e.className).replace(/css-\w+-\w+--/g, '').slice(0, 40) + ' op=' + cs.opacity + ' vis=' + cs.visibility + ' disp=' + cs.display + ' pe=' + cs.pointerEvents + ' tf=' + cs.transform.slice(0, 30) + (e.getAttribute('aria-hidden') ? ' ah=' + e.getAttribute('aria-hidden') : '') + (e.getAttribute('data-transition-status') ? ' ts=' + e.getAttribute('data-transition-status') : '')); e = e.parentElement; }
    var r = m.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { txt: m.textContent.slice(0, 40), rect: [r.left, r.top, r.width, r.height].map(Math.round), topEl: at ? String(at.className).slice(0, 50) : null, inside: !!(at && m.contains(at)), chain: chain };
  })));
  // --sonda arquivo.js: roda o codigo na pagina e guarda o resultado (para investigar o DOM do TikTok)
  if (arg('sonda', '')) {
    const code = fs.readFileSync(path.resolve(String(arg('sonda'))), 'utf8');
    const times = Number(arg('sonda-vezes', 1));
    for (let i = 0; i < times; i++) {
      await step('sonda-' + i, async () => page.evaluate(code), true);
      if (i < times - 1) { await key('down'); await sleep(2500); }
    }
  }
  const s0 = report.steps[report.steps.length - 1];
  if (s0 && s0.state.ttf && s0.state.ttf.modal) find('modal detectado sem nada na tela? kind=' + s0.state.ttf.modal + ' dialogs=' + JSON.stringify(s0.state.dialogs));

  if (CPU_PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  // troca de videos: mede quanto o proximo leva para tocar
  for (let i = 1; i <= 6; i++) {
    await step('baixo-' + i, async () => {
      const before = await state();
      await page.evaluate(() => {
        window.__ui = { t0: performance.now() };
        var u = window.__ui;
        (function poll() {
          var vs = document.querySelectorAll('video'), v = null, art = null;
          for (var i = 0; i < vs.length; i++) { var r = vs[i].getBoundingClientRect(); if (r.top < 540 && r.bottom > 540 && r.height > 200) { v = vs[i]; break; } }
          var t = Math.round(performance.now() - u.t0);
          // o que estiver na faixa da tela (o TikTok poe a barra lateral fora do <article> do video)
          function vis(q) { var l = document.querySelectorAll(q); for (var j = 0; j < l.length; j++) { var b = l[j].getBoundingClientRect(); if (b.width > 0 && b.top >= 0 && b.bottom <= window.innerHeight) return l[j]; } return null; }
          art = { querySelector: vis };
          if (v && !u.play && !v.paused && v.readyState >= 3 && t > 30) u.play = t;
          if (art) {
            var lk = art.querySelector('[data-e2e="like-icon"]'), lr = lk && lk.getBoundingClientRect();
            if (!u.like && lr && lr.width > 0) u.like = t;
            var cnt = art.querySelector('[data-e2e="like-count"]');
            if (!u.count && cnt && /\d/.test(cnt.textContent)) u.count = t;
            var av = art.querySelector('[data-e2e="video-author-avatar"] img,[data-e2e="cinema-creator-avatar"] img');
            if (!u.avatar && av && av.complete && av.naturalWidth > 0) u.avatar = t;
            var nm = art.querySelector('[data-e2e="video-author-uniqueid"],[data-e2e="video-desc"]');
            if (!u.name && nm && nm.textContent.trim()) u.name = t;
          }
          if (t < 8000 && !(u.play && u.like && u.avatar && u.count && u.name)) setTimeout(poll, 30);
        })();
      });
      await key('down');
      const t0 = Date.now();
      let st, pausedFirst = false;
      for (let k = 0; k < 40; k++) { st = await state(); if (st.video && !st.video.paused && st.video.rs >= 3 && st.scrollTop !== before.scrollTop) break; await sleep(150); }
      if (!pausedFirst && st.video && st.video.paused) pausedFirst = true;
      if (st.scrollTop === before.scrollTop && !(st.ttf && st.ttf.modal)) find('▼ nao trocou de video no passo ' + i);
      const switchMs = Date.now() - t0;
      let pausedAt = null;
      for (let k = 0; k < 16; k++) {
        await sleep(250);
        const s2 = await state();
        if (s2.ttf && s2.ttf.modal) break;
        if (s2.video && s2.video.paused) { await sleep(600); const s3 = await state(); if (s3.video && s3.video.paused) { pausedAt = Date.now() - t0; break; } }
      }
      const pz = await page.evaluate(() => (window.__pz || []).filter((x) => x.c).slice(-3)).catch(() => []);
      const vEnd = await state();
      if (pausedAt && vEnd.video && (vEnd.video.ended || (vEnd.video.d && vEnd.video.d - vEnd.video.t < 0.6))) pausedAt = null;   // so terminou
      if (pausedAt) find('passo ' + i + ': o video pausou sozinho ' + pausedAt + ' ms depois do ▼ (' + JSON.stringify(vEnd.video) + ' ' + JSON.stringify(pz) + ')');
      const ui = await page.evaluate(() => window.__ui).catch(() => null);
      return { switchMs, pausedAt, modal: st.ttf && st.ttf.modal, ui };
    });
    await resolveModals('passo ' + i);
  }

  if (CPU_PROF) {
    const { profile } = await cdp.send('Profiler.stop');
    const byId = {}; profile.nodes.forEach((n) => { byId[n.id] = n; });
    const self = {}; const dt = profile.timeDeltas; let total = 0, ours = 0;
    profile.samples.forEach((id, i) => {
      const n = byId[id]; const d = (dt[i] || 0) / 1000; total += d;
      // sobe ate achar um quadro do modulo: atribui o tempo a funcao do modulo mais proxima (inclui o que ela chama)
      const f = n.callFrame;
      if (f.url === 'tiktizen.js') { ours += d; const k = (f.functionName || '(anon)') + ':' + (f.lineNumber + 1); self[k] = (self[k] || 0) + d; }
    });
    const top = Object.keys(self).sort((a, b) => self[b] - self[a]).slice(0, 15).map((k) => k + ' ' + self[k].toFixed(0) + ' ms');
    report.cpu = { totalMs: Math.round(total), moduloMs: Math.round(ours), top };
    console.log('CPU (tempo proprio): total ' + Math.round(total) + ' ms, modulo ' + Math.round(ours) + ' ms\n  ' + top.join('\n  '));
  }
  // TV fraca: duas travadas fazem o modulo baixar a qualidade; a troca seguinte nao pode parar o video
  for (let i = 1; i <= 3; i++) {
    await step('qualidade-desce-' + i, async () => {
      await page.evaluate(() => { var vs = document.querySelectorAll('video'); for (var k = 0; k < vs.length; k++) { var r = vs[k].getBoundingClientRect(); if (r.top < 540 && r.bottom > 540 && r.height > 200) { vs[k].dispatchEvent(new Event('waiting')); vs[k].dispatchEvent(new Event('waiting')); break; } } });
      await sleep(300);
      const pz0 = await page.evaluate(() => (window.__pz || []).length);
      await key('down');
      const t0 = Date.now(); let st, playedAt = null, pausedAt = null;
      for (let k = 0; k < 30; k++) {
        st = await state();
        if (st.ttf && st.ttf.modal) break;
        if (st.video && !st.video.paused && st.video.rs >= 3 && !playedAt) playedAt = Date.now() - t0;
        if (playedAt && st.video && st.video.paused && !st.video.ended) { pausedAt = Date.now() - t0; break; }
        await sleep(200);
      }
      const pz = await page.evaluate((n) => (window.__pz || []).slice(n), pz0);
      if (pausedAt) find('depois de baixar a qualidade o video pausou sozinho (' + pausedAt + ' ms): ' + JSON.stringify(pz.filter((x) => x.c)).slice(0, 600));
      return { playedAt, pausedAt, resumes: st.ttf && st.ttf.resumes, pz: pz.length, perf: await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('ttf.cap')); } catch (e) { return null; } }) };
    });
    await resolveModals('qualidade ' + i);
  }
  await step('controles-ok', async () => { await key('ok'); await sleep(400); });
  await step('controles-direita-3', async () => { await key('right'); await key('right'); await key('right'); });
  await step('controles-voltar', async () => { await key('back'); });
  // o TikTok pausando o video novo (como acontece na TV): o modulo tem de voltar a tocar
  await step('pausa-do-tiktok', async () => {
    await key('down'); await sleep(700);
    await page.evaluate(() => { var vs = document.querySelectorAll('video'); for (var i = 0; i < vs.length; i++) { var r = vs[i].getBoundingClientRect(); if (r.top < 540 && r.bottom > 540 && r.height > 200) { vs[i].pause(); break; } } });
    await sleep(2500);
    const st = await state();
    if (st.ttf && !st.ttf.modal && st.video && st.video.paused) find('o video pausado pelo TikTok nao voltou a tocar');
    return { paused: st.video && st.video.paused, resumes: st.ttf && st.ttf.resumes };
  });
  await resolveModals('pausa do tiktok');
  await step('pausa', async () => {
    await key('play'); await sleep(3000);
    const st = await state();
    if (st.video && !st.video.paused && !(st.ttf && st.ttf.modal)) find('o video voltou a tocar depois de a pessoa pausar');
    return { paused: st.video && st.video.paused };
  });
  await step('tocar', async () => { await key('play'); await sleep(800); });
  await step('opcoes-segurar-ok', async () => { await key('ok', 900); await sleep(300); });
  await step('opcoes-fechar', async () => { await key('back'); });
  await step('desempenho', async () => { await key('red'); await sleep(1200); return page.evaluate(() => (document.getElementById('ttf-perf') || {}).textContent || ''); });
  await step('desempenho-fechar', async () => { await key('red'); });
  await step('diagnostico', async () => page.evaluate(() => window.__ttf ? window.__ttf.diag() : 'sem __ttf'));

  // comentarios pelos controles: OK -> ate Comentarios -> OK; o painel tem de virar um aviso navegavel
  await step('comentarios-abrir', async () => {
    await key('ok'); await sleep(300);
    const names = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#ttf-ctl .b'), (b) => b.textContent.trim()));
    const ci = names.indexOf('Comentários');
    for (let i = 0; i < ci; i++) await key('right');
    await key('ok'); await sleep(2500);
    const st = await state();
    const kind = st.ttf && st.ttf.modal;
    const toastTxt = await page.evaluate(() => (document.getElementById('ttf-toast') || {}).textContent || '').catch(() => '');
    if (/não tem comentários/.test(toastTxt)) return { kind, aviso: toastTxt };
    if (kind !== 'comments' && kind !== 'login' && kind !== 'generic') find('Comentarios nao abriu um painel navegavel (modal=' + kind + ')');
    return { kind, targets: (st.ttf.targets || []).length };
  });
  await step('comentarios-baixo', async () => { await key('down'); await key('down'); await sleep(500); return { foco: ((await state()).ttf || {}).focus }; });
  await step('comentarios-voltar', async () => { await key('back'); await sleep(1500); const k = ((await state()).ttf || {}).modal; if (k === 'comments') find('Voltar nao fechou os comentarios'); return { modal: k }; });
  await resolveModals('comentarios');

  // avanco automatico: liga a opcao e leva o video para o fim
  await step('auto-avanco', async () => {
    await key('blue'); await sleep(300);           // Opcoes -> "Ao terminar" -> proximo video, pelo controle
    const labels = await page.evaluate(() => Array.prototype.map.call((document.getElementById('ttf-menu') || { children: [] }).children, (c) => c.textContent));
    const idx = labels.findIndex((t) => /^Rolagem/.test(t));
    for (let i = 0; i < idx; i++) await key('down');
    await key('ok');
    const label = await page.evaluate(() => { var m = document.getElementById('ttf-menu'), o = m && m.querySelector('.on'); return o ? o.textContent : ''; });
    if (!/: ligada/.test(label)) find('opcao Rolagem automatica nao ligou: ' + label);
    await key('back');
    const before = await state();
    await page.evaluate(() => { var vs = document.querySelectorAll('video'); for (var i = 0; i < vs.length; i++) { var v = vs[i]; if (!v.paused && isFinite(v.duration)) v.currentTime = Math.max(0, v.duration - 1.2); } });
    await sleep(5000);
    const after = await state();
    if (after.scrollTop === before.scrollTop) find('avanco automatico nao passou para o proximo video');
    return { label, before: before.scrollTop, after: after.scrollTop };
  });

  await step('barra-voltar', async () => { await key('back'); await sleep(500); });
  await step('barra-baixo', async () => { await key('down'); });
  await step('barra-ok', async () => { await key('ok'); await sleep(4000); });
  await resolveModals('grade');
  await step('grade-setas', async () => { await key('right'); await key('down'); await sleep(500); });
  await step('grade-voltar', async () => { await key('back'); await sleep(3000); });

  // anda na barra lateral (que da a volta) ate o item com esse nome
  const navTo = async (re) => {
    for (let i = 0; i < 12; i++) {
      const t = await page.evaluate(() => { var o = document.querySelector('#ttf-nav .it.on'); return o ? o.textContent.trim() : ''; });
      if (re.test(t)) return true;
      await key('down');
    }
    return false;
  };
  // busca aberta pela barra lateral (compacta e expandida): a barra nao pode ficar por cima do teclado
  for (const larg of ['compacta', 'expandida']) {
    await step('busca-pela-barra-' + larg, async () => {
      const cur = await page.evaluate(() => document.documentElement.getAttribute('data-rail'));
      if ((larg === 'expandida') !== (cur === 'full')) {      // Expandir/Compactar e o ultimo item da barra
        await key('back'); await sleep(300); await navTo(/^(Expandir|Compactar)$/); await key('ok'); await sleep(800);
      }
      await key('back'); await sleep(300); await navTo(/^Pesquisar$/); await key('ok'); await sleep(700);
      const r = await page.evaluate(() => {
        var n = document.getElementById('ttf-nav'), s = document.getElementById('ttf-search'); if (!s) return { busca: false };
        var nr = n ? n.getBoundingClientRect() : { right: 0 }, inp = s.querySelector('input'), k = s.querySelector('.kb,table,button');
        var minLeft = Math.min.apply(null, Array.prototype.map.call(s.querySelectorAll('input,button,td,.k,span'), function (e) { var b = e.getBoundingClientRect(); return b.width ? b.left : 9999; }));
        return { busca: true, barraAberta: !!n && n.classList.contains('open'), barraDireita: Math.round(nr.right), buscaEsq: Math.round(s.getBoundingClientRect().left), conteudoEsq: Math.round(minLeft) };
      });
      if (!r.busca) find('busca pela barra (' + larg + ') nao abriu');
      else if (r.conteudoEsq < r.barraDireita) find('busca pela barra (' + larg + '): barra cobre o teclado ' + JSON.stringify(r));
      await key('back'); await sleep(500);
      return r;
    });
  }
  await step('busca-abrir', async () => { await key('yellow'); await sleep(500); });
  await step('busca-digitar', async () => { await typeText('gatos'); await sleep(300); });
  const railCheck = () => page.evaluate(async () => {
    var nav = document.getElementById('ttf-nav'); if (!nav) return [];
    var html = document.documentElement, was = html.getAttribute('data-rail'), out = [];
    var ph = document.querySelector('[class*="DivSideNavPlaceholderContainer"]');
    for (var rail of ['compact', 'full']) {
      html.setAttribute('data-rail', rail);
      await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
      var w = nav.getBoundingClientRect().right;
      Array.prototype.forEach.call(document.querySelectorAll('body *'), function (e) {
        if (out.length > 8 || e.closest('#ttf-nav,#ttf-menu,#ttf-search,#ttf-ctl,#ttf-dlg,#ttf-perf,#ttf-diag,#ttf-read,#ttf-toast,#ttf-ring,#ttf-load,[role="dialog"],[class*="TUXModal"],[class*="SideNav"]')) return;
        var leaf = e.tagName === 'IMG' || e.tagName === 'INPUT' || (!e.children.length && (e.textContent || '').trim());
        if (!leaf) return;
        var r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.left >= w - 2 || r.right <= 0 || r.bottom <= 0 || r.top >= innerHeight) return;
        var cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.opacity === '0') return;
        out.push(rail + ':' + (e.tagName === 'IMG' ? 'IMG' : (e.textContent || e.placeholder || e.tagName).trim().slice(0, 24)) + '@' + Math.round(r.left) + '<' + Math.round(w));
      });
    }
    if (was) html.setAttribute('data-rail', was);
    if (out.length) out.push('placeholder=' + (ph ? Math.round(ph.getBoundingClientRect().width) : 'nao'));
    return out;
  });
  await step('busca-enviar', async () => {
    await key('down'); for (let i = 0; i < 6; i++) await key('down'); await key('right'); await key('right'); await key('right'); await key('right');
    // mede na pagina: tela de abertura, recarregou?, quando chegam as miniaturas
    await page.evaluate(() => { window.__sb = { t0: performance.now(), nav: performance.getEntriesByType('navigation').length }; window.__sbMark = 1; });
    await key('ok');
    const t0 = Date.now(); let res = null, splash = false, loader = false, seq = null;
    for (let k = 0; k < 60; k++) {
      await sleep(250);
      const r = await page.evaluate(() => {
        var imgs = Array.prototype.filter.call(document.querySelectorAll('main img'), function (im) { var b = im.getBoundingClientRect(); return im.complete && im.naturalWidth && b.width >= 90 && b.bottom > 0 && b.top < innerHeight; });
        var cold = document.documentElement.hasAttribute('data-cold') && !document.documentElement.hasAttribute('data-ready');
        var ld = document.getElementById('ttf-load');
        var st = window.__ttf && window.__ttf.state();
        return { path: location.pathname, imgs: imgs.length, kept: !!window.__sbMark, cold: cold, load: !!ld && ld.style.display === 'block', md: st && st.mode, modal: st && st.modal };
      }).catch(() => null);
      if (!r) continue;
      (seq = seq || []).push(r.path.slice(0, 7) + ':' + r.md + (r.modal ? '/' + r.modal : '') + ':' + r.imgs + (r.load ? '*' : ''));
      if (r.cold) splash = true;
      if (r.load) loader = true;
      if (r.path === '/search' && r.imgs >= 4) { res = { ms: Date.now() - t0, recarregou: !r.kept }; break; }
    }
    const st = await state();
    if (!res) find('busca: miniaturas nao chegaram em 15 s');
    if (splash) find('busca: apareceu a tela de abertura');
    if (res && res.recarregou) find('busca recarregou a pagina inteira (' + (st.ttf && st.ttf.spaWay) + ')');
    const sob = await railCheck();
    if (sob.length) find('busca: barra lateral cobre ' + JSON.stringify(sob));
    return { miniaturas: res, splash, bolinhas: loader, via: st.ttf && st.ttf.spaWay, sobBarra: sob, seq: (seq || []).join(' ') };
  });
  await resolveModals('busca enviada');
  // setas na grade: do aperto ate o anel ir para o novo lugar, medido na pagina
  const gradeLatencia = async () => {
    await sleep(1500);
    const out = []; let detalhe = null;
    for (const k of ['right', 'right', 'right', 'down', 'down', 'left', 'up', 'down']) {
      await page.evaluate(() => {
        var ring = document.getElementById('ttf-ring'); window.__lat = { t: performance.now(), ms: null, fila: null };
        if (!window.__latK) { window.__latK = 1; window.addEventListener('keydown', function (e) { if (window.__lat && window.__lat.fila === null) { window.__lat.fila = Math.round(performance.now() - e.timeStamp); window.__lat.t = e.timeStamp; } }, true); }
        if (!ring) return;
        var ob = new MutationObserver(function () { if (window.__lat.ms === null) { window.__lat.ms = performance.now() - window.__lat.t; window.__lat.mod = Math.round(window.__lat.ms - window.__lat.fila); requestAnimationFrame(function () { window.__lat.frame = performance.now() - window.__lat.t; }); ob.disconnect(); } });
        ob.observe(ring, { attributes: true, attributeFilter: ['style'] });
        window.__lat.ob = ob;
      });
      await key(k); await sleep(450);
      const l = await page.evaluate(() => { var l = window.__lat; if (l.ob) l.ob.disconnect(); return { tot: l.frame ? Math.round(l.frame) : (l.ms === null ? null : Math.round(l.ms)), fila: l.fila, mod: l.mod }; });
      out.push(l.tot); (detalhe = detalhe || []).push(l.fila + '+' + l.mod);
    }
    const ok = out.filter((x) => x !== null).sort((a, b) => a - b);
    const med = ok.length ? ok[Math.floor(ok.length / 2)] : null;
    if (med === null) find('grade: o anel nao se moveu com as setas');
    else if (med > 150) find('grade: setas lentas, mediana ' + med + ' ms');
    // a barra lateral nao pode cobrir texto nem miniatura da pagina, compacta ou expandida
    if (await page.evaluate(() => { var n = document.getElementById('ttf-nav'); return !!n && n.classList.contains('open'); })) { await key('right'); await sleep(400); }
    const under = await railCheck();
    if (under.length) find('barra lateral cobre: ' + JSON.stringify(under));
    return { latencias: out, mediana: med, filaMaisModulo: detalhe, sobBarra: under };
  };
  await step('grade-latencia', gradeLatencia);
  // grade aberta direto (Explorar nao pede login): tempo das miniaturas e setas
  await step('explorar-abrir', async () => {
    await page.goto(String(arg('grade-url', 'https://www.tiktok.com/explore')), { waitUntil: 'domcontentloaded', timeout: 60000 });
    const t0 = Date.now(); let ms = null, seen = [], bol = 0, sp = false;
    for (let k = 0; k < 80; k++) {
      await sleep(250);
      const q = await page.evaluate(() => { var ld = document.getElementById('ttf-load'), h = document.documentElement; return { n: Array.prototype.filter.call(document.querySelectorAll('img'), function (im) { var b = im.getBoundingClientRect(); return im.complete && im.naturalWidth && b.width >= 90 && b.bottom > 0 && b.top < innerHeight; }).length, ld: !!ld && ld.style.display === 'block', sp: h.hasAttribute('data-cold') && !h.hasAttribute('data-ready') }; }).catch(() => ({ n: 0 }));
      const n = q.n; if (q.ld) bol = (bol || 0) + 1; if (q.sp) sp = true;
      if (k % 4 === 3) seen.push(n);
      if (n >= 6) { ms = Date.now() - t0; break; }
    }
    if (ms === null) find('explorar: miniaturas nao chegaram em 20 s (' + seen.join(',') + ')');
    await sleep(800);
    const fica = await page.evaluate(() => { var ld = document.getElementById('ttf-load'); return !!ld && ld.style.display === 'block'; });
    if (fica) find('explorar: bolinhas continuam depois das miniaturas');
    if (sp) find('explorar: apareceu a tela de abertura');
    return { miniaturasMs: ms, porSegundo: seen, bolinhasAmostras: bol, bolinhasDepois: fica, abertura: sp };
  });
  await step('explorar-parado', async () => {      // tarefas longas da pagina parada na grade (comparar com --sem-modulo)
    await page.evaluate(() => { window.__lt = []; });
    if (arg('perfil-grade', false)) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
    await sleep(12000);
    if (arg('perfil-grade', false)) {
      const { profile } = await cdp.send('Profiler.stop');
      const byId = {}; profile.nodes.forEach((n) => { byId[n.id] = n; });
      const self = {}, byUrl = {};
      profile.samples.forEach((id, i) => { const f = byId[id].callFrame, d = (profile.timeDeltas[i] || 0) / 1000;
        const k = (f.functionName || '(anon)') + ' ' + String(f.url).split('/').pop().slice(0, 40) + ':' + (f.lineNumber + 1); self[k] = (self[k] || 0) + d;
        const u = String(f.url).split('/').pop().slice(0, 40) || f.functionName; byUrl[u] = (byUrl[u] || 0) + d; });
      const top = (o, n) => Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, n).map((k) => k + ' ' + o[k].toFixed(0));
      const par = {}; profile.nodes.forEach((n) => (n.children || []).forEach((c) => { par[c] = n; }));
      const who = {};
      profile.samples.forEach((id, i) => { const n = byId[id], f = n.callFrame; if (!/^(getClientRects|focus|getPropertyValue|appendChild|getBoundingClientRect|querySelectorAll)$/.test(f.functionName) || f.url) return;
        let p = par[id], chain = []; while (p && chain.length < 3) { const pf = p.callFrame; if (pf.url) chain.push((pf.functionName || 'anon') + '@' + String(pf.url).split('/').pop().slice(0, 18) + ':' + (pf.lineNumber + 1)); p = par[p.id]; }
        const k = f.functionName + ' <- ' + chain.join(' <- '); who[k] = (who[k] || 0) + (profile.timeDeltas[i] || 0) / 1000; });
      console.log('QUEM CHAMA:\n  ' + top(who, 14).join('\n  '));
      console.log('PERFIL GRADE por arquivo:\n  ' + top(byUrl, 12).join('\n  ') + '\nfuncoes:\n  ' + top(self, 25).join('\n  '));
    }
    return page.evaluate(() => { var a = window.__lt || []; return { n: a.length, somaMs: a.reduce(function (x, y) { return x + y; }, 0), maxMs: Math.max.apply(null, a.concat(0)) }; });
  });
  await resolveModals('explorar');
  await step('explorar-latencia', gradeLatencia);
  if (arg('sonda-grade', '')) await step('explorar-sonda', async () => page.evaluate(require('fs').readFileSync(arg('sonda-grade'), 'utf8')));
  await resolveModals('busca');
  await step('busca-resultado-ok', async () => { await sleep(4000); const f = ((await state()).ttf || {}).focus; await key('ok'); await sleep(5000); return { focoAntes: f }; });
  await step('video-aberto-baixo', async () => { await key('down'); await sleep(3000); });
  await step('video-aberto-voltar', async () => { await key('back'); await sleep(3000); });

  // perfil aberto direto pelo endereco: grade, video aberto, ▼ no video, Voltar
  async function clearGate() {                   // so no teste: tira o aviso de visitante sem responder nada
    await page.evaluate(() => { ['[class*="DivModalContainer"]', '[class*="PCBackdrop"]', '[class*="tux-modal"]'].forEach(function (q) { Array.prototype.forEach.call(document.querySelectorAll(q), function (e) { if (e.parentNode) e.parentNode.removeChild(e); }); }); }).catch(() => {});
    await sleep(1200);
  }
  await step('perfil-abrir', async () => { await page.goto('https://www.tiktok.com/@tiktok', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(9000); await clearGate(); });
  await step('perfil-foco', async () => {
    let st = await state();
    for (let i = 0; i < 10 && !/\/(video|photo)\//.test((st.ttf || {}).focusHref || ''); i++) { await sleep(800); st = await state(); }
    const href = (st.ttf || {}).focusHref || '';
    if (!/\/(video|photo)\//.test(href)) find('perfil: o foco nao foi para o primeiro video (' + href + ')');
    return { href, ring: !!st.ring };
  });
  await step('perfil-direita', async () => {
    const a = ((await state()).ttf || {}).focusHref; await key('right'); await sleep(400);
    const b = ((await state()).ttf || {}).focusHref; if (a === b) find('perfil: ► nao moveu o foco'); return { a, b };
  });
  await step('perfil-ok', async () => {
    await key('ok'); await sleep(5000); await clearGate();
    const st = await state(); if (!/\/(video|photo)\//.test(st.path)) find('perfil: OK nao abriu o video (' + st.path + ')');
    return { path: st.path, mode: st.ttf && st.ttf.mode };
  });
  await step('video-baixo', async () => {
    const a = (await state()).path; await key('down'); await sleep(4000);
    const b = (await state()).path; if (a === b) find('video aberto: ▼ nao trocou de video'); return { a, b };
  });
  await step('video-voltar', async () => {
    await key('back'); await sleep(4000);
    const st = await state(); if (/\/(video|photo)\//.test(st.path)) find('video aberto: Voltar nao saiu do video (' + st.path + ')');
    return { path: st.path };
  });
  await step('fim', async () => { await sleep(500); });
  report.totalMs = Date.now() - tStart;
  // resumo: os numeros que importam para a TV
  const uis = report.steps.filter((x) => /^baixo-/.test(x.name) && x.extra && x.extra.ui && !x.extra.modal).map((x) => x.extra.ui);
  const med = (k) => { const a = uis.map((u) => u[k]).filter((n) => n).sort((p, q) => p - q); return a.length ? a[Math.floor(a.length / 2)] + ' ms (' + a.length + '/' + uis.length + ')' : 'nunca'; };
  report.ui = { video: med('play'), curtir: med('like'), contagem: med('count'), foto: med('avatar'), nome: med('name') };
  console.log('interface apos ▼ (mediana): ' + JSON.stringify(report.ui));
  const sw = report.steps.filter((x) => /^baixo-/.test(x.name) && x.extra && !x.extra.modal).map((x) => x.extra.switchMs);
  const fin = await state();
  const lt = await page.evaluate(() => window.__lt || []).catch(() => []);
  report.netLog = netLog;
  report.summary = {
    aberturaMs: (report.steps[0] && report.steps[0].extra) || null,
    trocaMs: sw, trocaMedia: sw.length ? Math.round(sw.reduce((a, b) => a + b, 0) / sw.length) : null,
    trocaModulo: fin.ttf && fin.ttf.lastMs, infoVideoMs: fin.ttf && fin.ttf.infoMs,
    tarefasLongas: lt.length, tarefaMaisLongaMs: Math.max.apply(null, [0].concat(lt)),
    errosModulo: fin.ttf && fin.ttf.errLog, errosPagina: report.pageErrors.length, achados: report.findings
  };
  console.log('\nRESUMO ' + JSON.stringify(report.summary, null, 1));
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('\nerros de pagina: ' + report.pageErrors.length + ' · console: ' + report.console.length + ' · achados: ' + report.findings.length);
  console.log('relatorio: ' + path.join(OUT, 'report.json'));
  if (elProc) {
    browser.disconnect();
    // fecha a arvore toda: sem isso sobram processos de pagina do Electron pesando nas proximas medicoes
    if (process.platform === 'win32') { try { require('child_process').execSync('taskkill /F /T /PID ' + elProc.pid, { stdio: 'ignore' }); } catch (e) { elProc.kill(); } }
    else elProc.kill();
  } else await browser.close();
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}
}

main().catch((e) => { console.error(e); fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2)); process.exit(1); });
