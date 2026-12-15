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
  tv65: { electron: path.join(__dirname, 'el85/node_modules/electron/dist/electron.exe'), main: 'el85/main.js', legacy: true, chrome: '85.0.4183.93', tizen: '6.5' }
};
const profName = arg('profile', 'tv94');
const prof = PROFILES[profName];
if (!prof) { console.error('perfil desconhecido: ' + profName); process.exit(1); }
if (prof.legacy) puppeteer = require('puppeteer-core-legacy');
const CPU = Number(arg('cpu', /^(perf|tv|tv65)$/.test(profName) ? 4 : 2));
const ONLY = arg('only', '') ? String(arg('only')).split(',') : null;
const HEADLESS = !!arg('headless', false);
const NO_MOD = !!arg('sem-modulo', false);        // comparacao: o mesmo TikTok sem o TikTizen
const UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen ' + prof.tizen + ') AppleWebKit/537.36 (KHTML, like Gecko) ' +
  prof.chrome + '/' + prof.tizen + ' TV Safari/537.36';
const SRC = fs.readFileSync(path.join(__dirname, '..', 'userScript.js'), 'utf8');
const OUT = path.join(__dirname, 'out', profName + (NO_MOD ? '-sem-modulo' : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const KEYS = { up: 38, down: 40, left: 37, right: 39, ok: 13, back: 10009, red: 403, green: 404, yellow: 405, blue: 406, play: 10252 };
const report = { profile: profName, chrome: prof.chrome, cpu: CPU, ua: UA, steps: [], console: [], pageErrors: [], findings: [] };
let shotN = 0;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttf-tv-'));
  let browser, elProc = null;
  if (prof.electron) {
    elProc = require('child_process').spawn(prof.electron, [path.join(__dirname, prof.main), '--user-data-dir=' + userDir], { stdio: 'ignore', env: Object.assign({}, process.env, { TTF_PORT: '9333' }) });
    for (let i = 0; i < 40 && !browser; i++) { await sleep(500); browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null, protocolTimeout: 120000 }).catch(() => null); }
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
  // rede de uma TV no Wi-Fi: 25 Mbit/s, 40 ms
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });

  // Igual ao TizenBrew: avalia o modulo em cada contexto de execucao novo (o script ignora iframes)
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.executionContextCreated', (e) => {
    const aux = e.context.auxData || {};
    if (aux.isDefault === false) return;          // mundos isolados do proprio puppeteer
    if (!NO_MOD) cdp.send('Runtime.evaluate', { expression: SRC, contextId: e.context.id }).catch(() => {});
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
        video: v ? { paused: v.paused, t: Math.round(v.currentTime * 10) / 10, rs: v.readyState, w: v.videoWidth, h: v.videoHeight, err: v.error ? v.error.code : 0, dropped: q ? q.droppedVideoFrames : null, total: q ? q.totalVideoFrames : null } : null,
        ring: ring && ring.style.display === 'block' ? ring.getBoundingClientRect().toJSON() : null,
        scrollTop: list ? list.scrollTop : null, longtasks: (window.__lt || []).length, longMax: Math.max.apply(null, [0].concat(window.__lt || [])),
        dialogs: Array.prototype.slice.call(document.querySelectorAll('[role="dialog"],[aria-modal="true"],[class*="DivModalContainer"],[class*="TUXModal"]')).filter(function (e) { return e.getClientRects().length; }).map(function (e) { return (e.id || '') + '.' + String(e.className).slice(0, 60) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + ' "' + e.textContent.replace(/\s+/g, ' ').slice(0, 60) + '"'; }) };
    }).catch((e) => ({ error: e.message }));
  }
  async function step(name, fn) {
    if (ONLY && !ONLY.some((o) => name.indexOf(o) === 0)) return;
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
      });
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
  const s0 = report.steps[report.steps.length - 1];
  if (s0 && s0.state.ttf && s0.state.ttf.modal) find('modal detectado sem nada na tela? kind=' + s0.state.ttf.modal + ' dialogs=' + JSON.stringify(s0.state.dialogs));

  // troca de videos: mede quanto o proximo leva para tocar
  for (let i = 1; i <= 6; i++) {
    await step('baixo-' + i, async () => {
      const before = await state();
      await key('down');
      const t0 = Date.now();
      let st;
      for (let k = 0; k < 40; k++) { st = await state(); if (st.video && !st.video.paused && st.video.rs >= 3 && st.scrollTop !== before.scrollTop) break; await sleep(150); }
      if (st.scrollTop === before.scrollTop && !(st.ttf && st.ttf.modal)) find('▼ nao trocou de video no passo ' + i);
      return { switchMs: Date.now() - t0, modal: st.ttf && st.ttf.modal };
    });
    await resolveModals('passo ' + i);
  }

  await step('controles-ok', async () => { await key('ok'); await sleep(400); });
  await step('controles-direita-3', async () => { await key('right'); await key('right'); await key('right'); });
  await step('controles-voltar', async () => { await key('back'); });
  await step('pausa', async () => { await key('play'); await sleep(500); });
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

  await step('busca-abrir', async () => { await key('yellow'); await sleep(500); });
  await step('busca-digitar', async () => { await typeText('gatos'); await sleep(300); });
  await step('busca-enviar', async () => { await key('down'); for (let i = 0; i < 6; i++) await key('down'); await key('right'); await key('right'); await key('right'); await key('right'); await key('ok'); await sleep(5000); });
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
  const sw = report.steps.filter((x) => /^baixo-/.test(x.name) && x.extra && !x.extra.modal).map((x) => x.extra.switchMs);
  const fin = await state();
  const lt = await page.evaluate(() => window.__lt || []).catch(() => []);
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
  if (elProc) { browser.disconnect(); elProc.kill(); } else await browser.close();
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {}
}

main().catch((e) => { console.error(e); fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2)); process.exit(1); });
