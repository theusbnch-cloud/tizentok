/* TikTizen - modulo TizenBrew. Licenca MIT.
 * Inspirado em github.com/Shazamzafar/tiktok-tizen (MIT).
 * ES5 de proposito: TVs antigas nao entendem sintaxe moderna. */
(function () {
  'use strict';
  if (window.top !== window) return;            // nao rodar dentro de iframes
  if (window.__ttFluido) return;
  window.__ttFluido = true;

  var VERSION = '3.1.0';
  var HOLD_MS = 600;       // segurar OK abre o menu
  var REPEAT_MS = 140;     // intervalo minimo entre trocas com a seta segurada
  var SLIDE_MS = 170;
  var SEEK_S = 5;

  function load(k, d) { try { var v = localStorage.getItem('ttf.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem('ttf.' + k, JSON.stringify(v)); } catch (e) { /* sem storage */ } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function shown(el) { return !!el && el.getClientRects().length > 0; }
  function now() { return window.performance.now(); }
  function clock(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + s % 60; }

  // versao nova: esquece o que foi aprendido sobre a TV e testa de novo
  if (load('ver', '') !== VERSION) {
    try { ['animAutoOff', 'cap', 'fails', 'hw'].forEach(function (k) { localStorage.removeItem('ttf.' + k); }); } catch (e) { /* sem storage */ }
    save('ver', VERSION);
  }

  // 'auto' desliga sozinho se a TV nao der conta; 'on' / 'off' = escolha do usuario
  var anim = load('anim', 'auto');
  var autoOff = load('animAutoOff', false);
  var slowSlides = 0;
  var lastMs = [];         // tempo ate o video tocar, ultimas trocas

  // ---------- visual ----------
  var CSS =
    // menu original fica invisivel (os links dele ainda servem para navegar); rodape, moedas e app somem
    '[class*="DivSideNavContainer"]{visibility:hidden!important}' +
    '[class*="SubMainNavFooterContainer"],[data-e2e="side-nav-utilities"],[class*="DivFixedTopContainer"],' +
    '[class*="DivHeaderContainer"],[class*="DivAnchoringScrollControls"],' +
    '[data-e2e="anchoring-ambient"],[data-e2e="download-app"],[data-e2e="top-get-app"],' +
    '[class*="DownloadApp"],[class*="GetAppButton"],tiktok-cookie-banner:empty{display:none!important}' +
    '[data-e2e="anchoring-player-column"]{position:fixed!important;z-index:5;left:0!important;top:0!important;' +
      'width:100%!important;height:100vh!important;max-width:none!important;margin:0!important;padding:0!important}' +
    // espaco da barra: 104px compacta, 260px expandida, 0 se escondida no video
    '[class*="DivSideNavPlaceholderContainer"]{width:104px!important;min-width:0!important;flex:0 0 104px!important}' +
    'html[data-rail="full"] [class*="DivSideNavPlaceholderContainer"]{width:260px!important;flex:0 0 260px!important}' +
    'html[data-feedrail="1"] [data-e2e="anchoring-player-column"]{left:104px!important;width:calc(100% - 104px)!important}' +
    'html[data-feedrail="1"][data-rail="full"] [data-e2e="anchoring-player-column"]{left:260px!important;width:calc(100% - 260px)!important}' +
    '#column-list-container{position:absolute!important;left:0!important;top:0!important;width:100%!important;' +
      'height:100vh!important;margin:0!important;border-radius:0!important;background:#000!important;scroll-behavior:auto!important}' +
    '#column-list-container>article{width:100%!important;height:100vh!important;max-width:none!important;' +
      'margin:0!important;border-radius:0!important;contain:layout paint size}' +
    '[data-e2e="anchoring-chrome-host"]{left:0!important;top:0!important;width:100%!important;height:100vh!important}' +
    // efeitos que pesam na GPU da TV. Duracao minima, e nao "none", para os eventos de fim ainda dispararem
    '*,*::before,*::after{transition-duration:.001s!important;transition-delay:0s!important;' +
      'animation-duration:.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;' +
      '-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}' +
    '#ttf-nav *,#ttf-menu *,#ttf-search *,#ttf-ring{transition:none!important}' +
    'html,body{cursor:none!important;background:#000!important}' +
    '[data-e2e="anchoring-description-layer"],[data-e2e="anchoring-engagement-vertical"]{zoom:1.35}' +
    '#ttf-ring{position:fixed;display:none;z-index:2147483646;border:5px solid #fe2c55;border-radius:14px;pointer-events:none;box-sizing:border-box}' +
    '#ttf-nav{position:fixed;z-index:2147483645;left:0;top:0;bottom:0;width:104px;display:block;overflow:hidden;' +
      'background:#000;border-right:1px solid #222;color:#fff;font:600 26px/1 sans-serif;box-sizing:border-box}' +
    '#ttf-nav .logo{position:absolute;left:0;right:0;top:28px;height:44px;text-align:center}' +
    '#ttf-nav .logo svg{height:44px;width:auto}' +
    '#ttf-nav .lw{display:none}' +
    '#ttf-nav .in{position:absolute;left:12px;right:12px;top:100px}' +
    '#ttf-nav .it{display:flex;align-items:center;height:68px;margin:6px 0;padding-left:23px;border-radius:16px;color:#eee;white-space:nowrap;overflow:hidden}' +
    '#ttf-nav .it svg{width:34px;height:34px;margin-right:22px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '#ttf-nav .it.cur{color:#fe2c55}' +
    'html[data-rail="full"] #ttf-nav,#ttf-nav.open{width:260px}' +
    'html[data-rail="full"] #ttf-nav .lw,#ttf-nav.open .lw{display:inline}' +
    'html[data-rail="full"] #ttf-nav .lm,#ttf-nav.open .lm{display:none}' +
    '#ttf-nav.open .it.on{background:#fe2c55;color:#fff}' +
    'html[data-ttf="login"] #ttf-nav:not(.open),html[data-ttf="viewer"] #ttf-nav:not(.open),' +
    'html[data-ttf="feed"][data-feedrail="0"] #ttf-nav:not(.open){display:none}' +
    '#ttf-search{position:fixed;z-index:2147483644;left:0;top:0;right:0;bottom:0;background:#000;color:#fff;font:600 30px/1.3 sans-serif}' +
    '#ttf-search .bx{width:1100px;max-width:80%;margin:110px auto 0}' +
    '#ttf-search input{display:block;width:100%;height:92px;box-sizing:border-box;padding:0 36px;border:4px solid #333;border-radius:46px;' +
      'background:#1c1c1c;color:#fff;font:600 34px sans-serif;outline:none}' +
    '#ttf-search input.on,#ttf-search input:focus{border-color:#fe2c55}' +
    '#ttf-search p{margin:34px 36px 10px;color:#999;font-size:24px}' +
    '#ttf-search .r{padding:20px 36px;border-radius:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '#ttf-search .r.on{background:#fe2c55}' +
    '#ttf-perf{position:fixed;z-index:2147483647;right:40px;top:40px;background:rgba(0,0,0,.85);color:#fff;padding:22px 28px;' +
      'border-radius:16px;font:500 24px/1.5 sans-serif;white-space:pre;pointer-events:none}' +
    '#ttf-toast,#ttf-menu{position:fixed;z-index:2147483647;color:#fff;font:600 28px/1.35 sans-serif}' +
    '#ttf-toast{left:50%;bottom:12%;transform:translateX(-50%);background:rgba(0,0,0,.8);padding:14px 28px;' +
      'border-radius:14px;pointer-events:none;white-space:pre-line}' +
    '#ttf-menu{right:60px;top:50%;transform:translateY(-50%);width:460px;background:#161616;border-radius:20px;padding:16px}' +
    '#ttf-menu div{padding:18px 24px;border-radius:12px}#ttf-menu div.on{background:#fe2c55}' +
    // barra de progresso: aparece ao pausar e ao avancar/voltar
    '#ttf-bar{position:fixed;z-index:2147483644;left:0;right:0;bottom:0;height:64px;display:none;pointer-events:none;' +
      'background:linear-gradient(transparent,rgba(0,0,0,.7));color:#fff;font:600 26px/1 sans-serif}' +
    'html[data-feedrail="1"][data-ttf="feed"] #ttf-bar{left:104px}' +
    'html[data-feedrail="1"][data-ttf="feed"][data-rail="full"] #ttf-bar{left:260px}' +
    '#ttf-bar b{position:absolute;right:32px;bottom:22px;font-weight:600}' +
    '#ttf-bar s{position:absolute;left:0;right:0;bottom:0;height:8px;background:rgba(255,255,255,.3)}' +
    '#ttf-bar i{position:absolute;left:0;top:0;bottom:0;width:100%;background:#fe2c55;transform-origin:0 0}';

  function injectCss() {
    var parent = document.head || document.documentElement;
    if (!parent || document.getElementById('ttf-css')) return;
    var s = document.createElement('style');
    s.id = 'ttf-css';
    s.textContent = CSS;
    parent.appendChild(s);
  }

  var toastEl, toastTimer;
  function toast(text, ms) {
    if (!document.body) return;
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'ttf-toast'; }
    if (!toastEl.parentNode) document.body.appendChild(toastEl);
    toastEl.textContent = text;
    toastEl.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms || 1200);
  }
  function hideToast() { if (toastEl) toastEl.style.display = 'none'; }

  // ---------- lista de videos ----------
  function getList() {
    var l = document.getElementById('column-list-container');
    if (l) return l;
    var a = $('article[data-e2e="recommend-list-item-container"]');
    return a ? a.parentElement : null;
  }
  function getItems(l) {
    return Array.prototype.filter.call(l.children, function (c) { return c.tagName === 'ARTICLE'; });
  }
  function delta(item, l) { return item.getBoundingClientRect().top - l.getBoundingClientRect().top; }
  // todas as telas do feed tem a mesma altura: calcula o indice em vez de medir a lista inteira
  function nearest(l, items) {
    var i = Math.max(0, Math.min(items.length - 1, Math.round(l.scrollTop / (l.clientHeight || 1))));
    if (items[i] && Math.abs(delta(items[i], l)) < l.clientHeight / 2) return i;
    var best = 0, bestD = Infinity;
    for (var k = 0; k < items.length; k++) {
      var d = Math.abs(delta(items[k], l));
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }
  function currentItem() {
    var l = getList();
    if (!l) return null;
    var items = getItems(l);
    return items[nearest(l, items)] || null;
  }
  function currentVideo() {
    var it = currentItem();
    return it ? $('video', it) : $('video');
  }

  // ---------- troca de video ----------
  var userPaused = false;
  var watchTimer, waitTimer;

  function go(dir) {
    userPaused = false;
    var l = getList();
    if (!l) { fallbackGo(dir); return; }
    var items = getItems(l);
    if (!items.length) { fallbackGo(dir); return; }
    var i = nearest(l, items) + dir;
    if (i < 0) { toast('Este é o primeiro vídeo'); return; }
    if (i >= items.length) { waitMore(l, items.length); return; }
    stopWaiting();
    jump(l, items[i], dir);
  }

  function jump(l, item, dir) {
    var t0 = now();
    noteVideoChange();
    showBar(0);
    l.scrollTop += delta(item, l);              // salto direto: o TikTok ja deixou o proximo pronto
    slide(l, dir);
    clearTimeout(watchTimer);
    (function watch() {
      var v = $('video', item), el = now() - t0;
      if (v && !v.paused && v.readyState >= 3) {
        if (v.muted) v.muted = false;
        lastMs.push(Math.round(el));
        if (lastMs.length > 20) lastMs.shift();
        return;
      }
      if (userPaused) return;
      if (el > 7000) { if (v && v.error) steerFailed(); toast('Este vídeo não carregou. Aperte ▼ para o próximo.', 3000); return; }
      if (v && v.error) { steerFailed(); return; }
      if (!v && el > 1500) return;                // post de fotos
      // so intervem se o TikTok nao iniciar sozinho
      if (v && v.paused && el > 350) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      watchTimer = setTimeout(watch, el < 1000 ? 50 : 300);
    })();
  }

  function slide(l, dir) {
    if (!l.animate || anim === 'off' || (anim === 'auto' && autoOff)) return;
    var a = l.animate(
      [{ transform: 'translate3d(0,' + (dir * 14) + '%,0)' }, { transform: 'translate3d(0,0,0)' }],
      { duration: SLIDE_MS, easing: 'cubic-bezier(.2,.8,.3,1)' });
    if (anim !== 'auto') return;
    var frames = 0, done = false;
    a.onfinish = function () {
      done = true;
      slowSlides = frames < 4 ? slowSlides + 1 : 0;    // menos de ~24 fps
      if (slowSlides >= 4) { autoOff = true; save('animAutoOff', true); }
    };
    requestAnimationFrame(function f() { frames++; if (!done) requestAnimationFrame(f); });
  }

  // Fim da lista: pede mais e avanca assim que chegar, sem novo toque
  function stopWaiting() {
    if (waitTimer) { clearInterval(waitTimer); waitTimer = null; hideToast(); }
  }
  function waitMore(l, count) {
    if (waitTimer) return;
    var t0 = now();
    toast('Carregando…', 9000);
    l.scrollTop = l.scrollHeight;
    waitTimer = setInterval(function () {
      var items = getItems(l);
      if (items.length > count) { stopWaiting(); jump(l, items[count], 1); }
      else if (now() - t0 > 8000) { stopWaiting(); toast('Não chegaram mais vídeos. Tente de novo.', 2500); }
    }, 80);
  }

  // Se o TikTok mudar a pagina, usa os botoes dele
  function fallbackGo(dir) {
    var b = $(dir > 0 ? '[data-e2e="feed-navigation-next"],[data-e2e="arrow-down"]'
                      : '[data-e2e="feed-navigation-prev"],[data-e2e="arrow-up"]');
    if (b && !b.disabled) b.click();
    else toast('Feed ainda carregando…');
  }

  // ---------- player ----------
  // play: true = so tocar, false = so pausar, omitido = alternar
  function togglePlay(play) {
    var v = currentVideo();
    if (!v) return;
    if (play === undefined) play = v.paused;
    if (play) { if (!v.paused) return; userPaused = false; v.muted = false; playIt(v); hideToast(); showBar(0); }
    else { if (v.paused) return; userPaused = true; v.pause(); toast('❚❚  Pausado', 900); showBar(-1); }
  }
  function seek(dir) {
    var it = currentItem(), v = currentVideo();
    if (v && isFinite(v.duration)) {
      seekAt = now();
      v.currentTime = Math.max(0, Math.min(v.duration - 0.3, v.currentTime + dir * SEEK_S));
      toast((dir > 0 ? '+' : '−') + SEEK_S + ' s   ·   ' + clock(v.currentTime) + ' / ' + clock(v.duration), 900);
      showBar(2500);
    } else if (it) {                            // post de fotos
      var b = $(dir > 0 ? '[class*="RightArrow"]' : '[class*="LeftArrow"]', it);
      if (b) (($('button', b)) || b).click();
    }
  }
  // procura primeiro dentro do video atual: no layout antigo cada video tem os proprios botoes
  function inCurrent(sel) {
    var it = currentItem(), list = $$(sel, it || document);
    if (!list.length && it) list = $$(sel);
    return list.filter(shown)[0] || list[0] || null;
  }
  var LIKE = '[data-e2e="like-icon"],[data-e2e="browse-like-icon"]';
  var AUTHOR = '[data-e2e="cinema-creator-avatar"],[data-e2e="video-author-avatar"],[data-e2e="browse-user-avatar"]';
  var LOGIN = '[data-e2e="top-login-button"]';
  function like() {
    var i = inCurrent(LIKE);
    if (!i) { toast('Curtir não disponível aqui'); return; }
    (i.closest('button,[role="button"]') || i).click();
    toast('♥', 700);
  }
  function openAuthor() {
    var it = inCurrent(AUTHOR);
    if (!it) { toast('Perfil não disponível aqui'); return; }
    ($('a', it) || it.closest('a,button,[role="button"]') || it).click();
  }
  function loggedOut() { return !!$(LOGIN); }
  function login() {
    var b = $(LOGIN);
    if (!b) { toast('Você já está na sua conta'); return; }
    qrDone = null;                              // reabre o QR code mesmo se ja foi fechado antes
    b.click();
    setTimeout(function () { if (!modal()) location.href = 'https://www.tiktok.com/login'; }, 2000);
  }

  // ---------- qualidade adaptativa ----------
  // A lista de versoes de cada video (resolucao, fps, codec) passa por aqui antes do player.
  // Fica so a melhor que a TV ja mostrou aguentar; se perder quadros ou travar, desce um degrau.
  var LADDER = [2160, 1440, 1080, 720, 540];
  var QNAMES = { auto: 'automática', eco: 'economia (até 720p)', site: 'padrão do TikTok' };
  var quality = load('quality', 'auto'), cap = load('cap', 0), fails = load('fails', {}), hw = load('hw', 2160);
  var records = [], cleanVideos = 0, steerOk = true, errors = 0, tunedLists = 0;
  var perf = { v: null, total: 0, dropped: 0, time: 0, fps: 0, lost: 0, bad: 0, stalls: 0 }, seekAt = -9999;

  function supports(c) { try { return !!window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="' + c + '"'); } catch (e) { return false; } }
  var HEVC = supports('hvc1.1.6.L120.90') || supports('hev1.1.6.L120.90');

  // Pergunta ao decodificador da TV ate onde ele vai com fluidez: 4K60, senao 1440p60, senao 1080p
  function probeCap() {
    cap = 2160;
    var tests = [[3840, 2160, 20000000, 'hvc1.1.6.L153.90', 'avc1.640033'], [2560, 1440, 12000000, 'hvc1.1.6.L150.90', 'avc1.640032']];
    function next(k) {
      var t = tests[k];
      if (!t) t = [0, 1080];
      if (t[0] === 0) { hw = 1080; cap = Math.min(cap, hw); save('hw', hw); save('cap', cap); retune(); return; }
      navigator.mediaCapabilities.decodingInfo({ type: 'media-source', video: {
        contentType: 'video/mp4; codecs="' + (HEVC ? t[3] : t[4]) + '"', width: t[0], height: t[1], bitrate: t[2], framerate: 60 } })
        .then(function (r) {
          if (r.supported && r.smooth) { hw = t[1]; cap = Math.min(cap, hw); save('hw', hw); save('cap', cap); retune(); }
          else next(k + 1);
        }, function () {});
    }
    try { if (navigator.mediaCapabilities) next(0); }
    catch (e) { /* navegador antigo: o controle por quadros perdidos resolve */ }
  }
  if (!cap) probeCap();
  function side(b) { return Math.min(b.PlayAddr.Width || 0, b.PlayAddr.Height || 0); }
  function apply(rec) {
    if (quality === 'site' || !steerOk) { rec.v.bitrateInfo = rec.all; return; }
    var ok = rec.all.filter(function (b) { return HEVC || !/265|hvc|hev/i.test(b.CodecType || ''); });
    if (!ok.length) { rec.v.bitrateInfo = rec.all; return; }
    var lim = quality === 'eco' ? Math.min(720, cap) : cap;
    ok.sort(function (a, b) { return side(b) - side(a) || (b.BitrateFPS || 0) - (a.BitrateFPS || 0); });
    var fit = ok.filter(function (b) { return side(b) <= lim; });
    if (!fit.length) fit = [ok[ok.length - 1]];
    rec.v.bitrateInfo = fit.filter(function (b) { return side(b) === side(fit[0]); });
  }
  function retune() { records.forEach(function (r) { try { apply(r); } catch (e) { errors++; } }); }
  function tuneItem(it) {
    var v = it.video, all = v.bitrateInfo;
    if (!all || !all.length || all.length < 2 || v.__ttf) return false;
    if (!all.every(function (b) { return b && b.PlayAddr && side(b) > 0; })) return false;
    Object.defineProperty(v, '__ttf', { value: 1 });
    var rec = { v: v, all: all };
    apply(rec);
    records.push(rec);
    if (records.length > 60) records.shift();  // nao acumula memoria em sessoes longas
    return true;
  }
  // Procura videos em qualquer formato de resposta (feed, busca, perfil, dados da pagina),
  // com limite de profundidade e de nos para nao pesar em respostas grandes
  function tuneList(j) {
    var budget = 4000, hit = 0;
    (function walk(o, d) {
      if (!o || typeof o !== 'object' || --budget < 0) return;
      if (o.video && typeof o.video === 'object' && o.video.bitrateInfo) { if (tuneItem(o)) hit++; return; }
      if (d <= 0) return;
      if (o.length !== undefined && typeof o.length === 'number') { for (var i = 0; i < o.length && budget > 0; i++) walk(o[i], d - 1); return; }
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) { var c = o[k]; if (c && typeof c === 'object') walk(c, d - 1); }
    })(j, 6);
    if (hit) tunedLists++;
  }
  // As listas chegam por fetch().json(), por XHR ou embutidas na pagina: cobre os tres caminhos
  if (window.Response && Response.prototype.json) {
    var origJson = Response.prototype.json;
    Response.prototype.json = function () {
      return origJson.apply(this, arguments).then(function (j) { try { tuneList(j); } catch (e) { errors++; } return j; });
    };
  }
  var origParse = JSON.parse;
  JSON.parse = function (s) {
    var j = origParse.apply(this, arguments);
    if (typeof s === 'string' && s.length > 2000 && s.indexOf('bitrateInfo') >= 0) { try { tuneList(j); } catch (e) { errors++; } }
    return j;
  };
  function steerFailed() { if (steerOk) { steerOk = false; retune(); } }   // na duvida, devolve o controle ao TikTok

  function lower(level) {
    if (level) level = LADDER.reduce(function (p, x) { return Math.abs(x - level) < Math.abs(p - level) ? x : p; }, LADDER[0]);
    var from = Math.min(cap, level || cap), next = LADDER.filter(function (x) { return x < from; })[0];
    perf.bad = 0; perf.stalls = 0; cleanVideos = 0;
    if (!next || quality === 'site' || perf.lowered) return;
    perf.lowered = true;                       // no maximo um degrau por video: a troca so vale para os proximos
    fails[from] = (fails[from] || 0) + 1;
    cap = next;
    save('cap', cap); save('fails', fails);
    retune();
  }
  function noteVideoChange() {
    if (perf.v && !perf.bad && !perf.stalls && !perf.lowered) cleanVideos++;
    perf.bad = 0; perf.stalls = 0; perf.lowered = false; perf.v = null;
    if (cleanVideos < 25) return;
    cleanVideos = 0;
    var up = LADDER.filter(function (x) { return x > cap; }).pop();
    if (up && up <= hw && (fails[up] || 0) < 2) { cap = up; save('cap', cap); retune(); }   // tenta subir; desiste apos 2 falhas
  }
  function frames(v) {
    if (v.getVideoPlaybackQuality) { var q = v.getVideoPlaybackQuality(); return [q.totalVideoFrames, q.droppedVideoFrames]; }
    return [v.webkitDecodedFrameCount || 0, v.webkitDroppedFrameCount || 0];
  }
  function sample() {
    var v = document.hidden ? null : currentVideo();
    if (!v || v.paused || v.seeking) { perf.v = null; return; }
    var f = frames(v), t = v.currentTime;
    if (perf.v === v && t > perf.time && f[0] >= perf.total) {
      var total = f[0] - perf.total, lost = f[1] - perf.dropped;
      perf.fps = Math.round(total / (t - perf.time) / (v.playbackRate || 1));
      perf.lost = total ? Math.round(lost / total * 100) : 0;
      if (total > 30 && lost / total > 0.08) { if (++perf.bad >= 2) lower(Math.min(v.videoWidth, v.videoHeight)); }
      else if (perf.bad) perf.bad--;
    }
    perf.v = v; perf.total = f[0]; perf.dropped = f[1]; perf.time = t;
  }
  // eventos de midia nao borbulham, mas passam pela captura
  document.addEventListener('waiting', function (e) {
    var v = e.target;
    if (v !== perf.v || v.currentTime < 1 || v.seeking || now() - seekAt < 2500) return;
    if (++perf.stalls >= 2) lower(Math.min(v.videoWidth, v.videoHeight));
  }, true);

  var perfEl = null;
  function info() {
    if (perfEl) { if (perfEl.parentNode) perfEl.parentNode.removeChild(perfEl); perfEl = null; return; }
    perfEl = document.createElement('div');
    perfEl.id = 'ttf-perf';
    document.body.appendChild(perfEl);
    paintPerf();
  }
  function paintPerf() {
    if (!perfEl) return;
    var v = currentVideo(), sum = lastMs.reduce(function (a, b) { return a + b; }, 0);
    perfEl.textContent = 'TikTizen ' + VERSION +
      '\nVídeo: ' + (v && v.videoWidth ? v.videoWidth + '×' + v.videoHeight + ' a ' + (perf.fps || '…') + ' fps' : '–') +
      '\nQuadros perdidos: ' + perf.lost + '%   Travadas: ' + perf.stalls +
      '\nQualidade: ' + QNAMES[quality] + (quality === 'site' ? '' : ', limite ' + cap + 'p') + (steerOk ? '' : ' (desligada por erro)') +
      '\nH.265 na TV: ' + (HEVC ? 'sim' : 'não') +
      '\nTroca média: ' + (lastMs.length ? Math.round(sum / lastMs.length) + ' ms' : '–') +
      '\nAnimação: ' + (anim === 'off' || (anim === 'auto' && autoOff) ? 'desligada' : 'ligada') + '   Erros: ' + errors +
      '\nListas ajustadas: ' + tunedLists + '   Vídeos: ' + records.length +
      '\nPágina: ' + health() +
      '\nNavegador: ' + ((/Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent) || [])[1] || '?');
  }
  // o que o modulo encontra na pagina agora: se o TikTok mudar o site, aparece aqui com ✗
  function health() {
    function ok(x) { return x ? '✓' : '✗'; }
    var md = mode();
    return 'tela ' + md + '  lista ' + ok(getList()) + '  menu ' + ok($('[data-e2e="nav-foryou"]')) +
      (md === 'feed' || md === 'viewer' ? '  curtir ' + ok(inCurrent(LIKE)) + '  autor ' + ok(inCurrent(AUTHOR)) : '') +
      '  conta ' + (loggedOut() ? 'não' : 'sim');
  }
  function exitApp() {
    try { window.tizen.application.getCurrentApplication().exit(); }
    catch (e) { window.close(); }
  }

  // ---------- menu (segurar OK) ----------
  var menuEl = null, menuPos = 0;
  // [rotulo (texto ou funcao), acao, continua aberto depois da acao]
  function animName() { return anim === 'auto' ? 'automática (' + (autoOff ? 'desligada' : 'ligada') + ')' : anim === 'on' ? 'ligada' : 'desligada'; }
  var MENU = [
    ['♥  Curtir', like],
    ['Ver perfil do autor', openAuthor],
    ['Voltar 5 s', function () { seek(-1); }],
    [function () { return 'Ao terminar: ' + (autoNext ? 'próximo vídeo' : 'repetir'); }, function () {
      autoNext = !autoNext; save('autoNext', autoNext);
    }, 1],
    [function () { return 'Animação: ' + animName(); }, function () {
      anim = anim === 'auto' ? 'on' : anim === 'on' ? 'off' : 'auto'; save('anim', anim);
      if (anim === 'auto') { autoOff = false; slowSlides = 0; save('animAutoOff', false); }
    }, 1],
    [function () { return 'Qualidade: ' + QNAMES[quality]; }, function () {
      var o = ['auto', 'eco', 'site'];
      quality = o[(o.indexOf(quality) + 1) % 3]; save('quality', quality);
      steerOk = true; fails = {}; save('fails', fails);
      probeCap();
      retune();
      toast('Vale a partir dos próximos vídeos', 2500);
    }, 1],
    [function () { return 'Barra no vídeo: ' + (feedRail ? 'visível' : 'escondida'); }, function () {
      feedRail = !feedRail; save('feedRail', feedRail); rootAttrs(); realign();
    }, 1],
    [function () { return 'Desempenho: ' + (perfEl ? 'aberto' : 'fechado'); }, info],
    ['Recarregar página', function () { location.reload(); }]
  ];
  function label(m) { return typeof m[0] === 'function' ? m[0]() : m[0]; }
  function paintMenu() {
    for (var i = 0; i < menuEl.children.length; i++) {
      var d = menuEl.children[i], t = label(MENU[i]);
      d.className = i === menuPos ? 'on' : '';
      if (d.textContent !== t) d.textContent = t;
    }
  }
  function openMenu() {
    hideToast();
    menuEl = document.createElement('div');
    menuEl.id = 'ttf-menu';
    MENU.forEach(function () { menuEl.appendChild(document.createElement('div')); });
    menuPos = 0;
    paintMenu();
    document.body.appendChild(menuEl);
  }
  function menuRun() {
    var m = MENU[menuPos];
    if (!m[2]) closeMenu();
    m[1]();
    if (menuEl) paintMenu();
  }
  function closeMenu() { if (menuEl) { menuEl.parentNode.removeChild(menuEl); menuEl = null; } }

  // ---------- menu lateral ----------
  // [chave, rotulo, data-e2e do link original, endereco, exige conta, icone]
  var NAV = [
    ['search', 'Pesquisar', '', '', 0, '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>'],
    ['foryou', 'Para você', 'nav-foryou', '/foryou', 0, '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>'],
    ['following', 'Seguindo', 'nav-following', '/following', 0, '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-5 3-7 7-7s7 2 7 7M19 8v6M16 11h6"/>'],
    ['friends', 'Amigos', 'nav-friends', '/friends', 1, '<circle cx="8" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.8"/><path d="M1.5 20c0-4 2.5-6 6.5-6s6.5 2 6.5 6M17 14.5c3.5 0 5.5 2 5.5 5.5"/>'],
    ['drama', 'Novelas', 'nav-short-drama', '/shortdrama', 0, '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 4v16M16 4v16M3 12h5M16 12h5"/>'],
    ['live', 'LIVE', 'nav-live', '/live', 1, '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 2l4 5 4-5M8 12v4M12 11v6M16 13v3"/>'],
    ['profile', 'Perfil', 'nav-profile', '', 1, '<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c0-5 3.5-7 8.5-7s8.5 2 8.5 7"/>'],
    ['login', 'Entrar', '', '', 0, '<path d="M10 4h9v16h-9M3 12h11M10 8l4 4-4 4"/>'],
    ['rail', 'Compactar', '', '', 0, '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M16 9l-3 3 3 3"/>']
  ];
  function navIndex(key) { for (var i = 0; i < NAV.length; i++) if (NAV[i][0] === key) return i; return -1; }
  var rail = load('rail', 'mini'), feedRail = load('feedRail', true);
  function rootAttrs() {
    var r = document.documentElement, a = { 'data-ttf': mode(), 'data-rail': rail, 'data-feedrail': feedRail ? '1' : '0' };
    for (var k in a) if (r.getAttribute(k) !== a[k]) r.setAttribute(k, a[k]);
  }
  // Usa a logo que o proprio site carrega na pagina: inteira, e so o simbolo na barra compacta
  var logoDone = false;
  function addLogo() {
    if (logoDone || !navEl) return;
    var src = $('[class*="DivHeaderContainer"] [data-e2e="tiktok-logo"] svg') || $('[data-e2e="tiktok-logo"] svg');
    if (!src) return;
    var vb = (src.getAttribute('viewBox') || '0 0 118 30').split(/[ ,]+/);
    ['lw', 'lm'].forEach(function (c) {
      var g = src.cloneNode(true);
      g.setAttribute('class', c);
      g.removeAttribute('width'); g.removeAttribute('height'); g.removeAttribute('style');
      if (c === 'lm') vb[2] = String(Math.round(vb[3] * 0.92));
      g.setAttribute('viewBox', vb.join(' '));
      navEl.firstChild.appendChild(g);
    });
    logoDone = true;
  }
  var navEl = null, navPos = 1;
  function navOpen() { return !!navEl && navEl.className === 'open'; }
  function buildNav() {
    if (!document.body) return;
    if (!navEl) {
      navEl = document.createElement('div');
      navEl.id = 'ttf-nav';
      var logo = document.createElement('div'), inner = document.createElement('div');
      logo.className = 'logo';
      navEl.appendChild(logo);
      inner.className = 'in';
      NAV.forEach(function (n) {
        var d = document.createElement('div');
        // DOMParser em vez de innerHTML: a pagina pode bloquear innerHTML (Trusted Types)
        var svg = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + n[5] + '</svg>', 'image/svg+xml');
        d.appendChild(document.importNode(svg.documentElement, true));
        d.appendChild(document.createTextNode(n[1]));
        inner.appendChild(d);
      });
      navEl.appendChild(inner);
    }
    if (!navEl.parentNode) document.body.appendChild(navEl);
  }
  function navCurrent() {
    var p = location.pathname;
    if (p === '/' || p.indexOf('/foryou') >= 0) return navIndex('foryou');
    if (p.indexOf('/search') === 0) return navIndex('search');
    for (var i = 0; i < NAV.length; i++) if (NAV[i][3] && p.indexOf(NAV[i][3]) === 0) return i;
    var mine = $('[data-e2e="nav-profile"]'), a = mine && (mine.closest('a') || $('a', mine)), h = a ? a.getAttribute('href') : '';
    return h && h.length > 2 && p === h.split('?')[0] ? navIndex('profile') : -1;
  }
  function navHidden(i) { return NAV[i][0] === 'login' && !loggedOut(); }
  function navMove(d) { do { navPos = (navPos + d + NAV.length) % NAV.length; } while (navHidden(navPos)); paintNav(); }
  function paintNav() {
    if (!navEl) return;
    var cur = navCurrent(), k = navEl.lastChild.children;
    for (var i = 0; i < k.length; i++) {
      var c = 'it' + (i === cur ? ' cur' : '') + (i === navPos ? ' on' : '');
      if (k[i].className !== c) k[i].className = c;
      var d = navHidden(i) ? 'none' : '';
      if (k[i].style.display !== d) k[i].style.display = d;
    }
    var t = k[navIndex('rail')].lastChild, name = rail === 'full' ? 'Compactar' : 'Expandir';
    if (t.nodeValue !== name) t.nodeValue = name;
  }
  function openNav() { buildNav(); if (!navEl) return; hideToast(); navPos = navCurrent(); if (navPos < 0) navPos = navIndex('foryou'); navEl.className = 'open'; paintNav(); }
  function closeNav() { if (navEl) navEl.className = ''; }
  function navGo() {
    var n = NAV[navPos];
    if (n[0] === 'rail') { rail = rail === 'full' ? 'mini' : 'full'; save('rail', rail); closeNav(); rootAttrs(); paintNav(); realign(); return; }
    closeNav();
    setFocus(null);
    if (n[0] === 'search') { openSearch(); return; }
    if (n[0] === 'login') { login(); return; }
    if (n[4] && loggedOut()) { toast('Entre na sua conta para ver ' + n[1], 3500); login(); return; }
    var a = $('[data-e2e="' + n[2] + '"]');
    if (a) a.click();
    else if (n[3]) location.href = 'https://www.tiktok.com' + n[3];
    else toast('Perfil ainda carregando…');
  }
  function realign() {                          // mantem o video atual encaixado ao mudar a largura
    var l = getList(), it = currentItem();
    if (l && it) requestAnimationFrame(function () { l.scrollTop += delta(it, l); });
  }

  // ---------- pesquisa ----------
  var searchEl = null, searchPos = 0, searchInput = null, recent = load('recent', []);
  function openSearch() {
    if (searchEl) return;
    var v = currentVideo();
    if (v && !v.paused) v.pause();
    searchEl = document.createElement('div');
    searchEl.id = 'ttf-search';
    var bx = document.createElement('div');
    bx.className = 'bx';
    searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.setAttribute('placeholder', 'Pesquisar vídeos, pessoas, sons…');
    searchInput.setAttribute('autocomplete', 'off');
    bx.appendChild(searchInput);
    if (recent.length) { var h = document.createElement('p'); h.textContent = 'Pesquisas recentes'; bx.appendChild(h); }
    recent.forEach(function (q) { var d = document.createElement('div'); d.className = 'r'; d.textContent = q; bx.appendChild(d); });
    searchEl.appendChild(bx);
    document.body.appendChild(searchEl);
    searchPos = 0;
    paintSearch();
    searchInput.focus();                        // abre o teclado da TV
  }
  function paintSearch() {
    searchInput.className = searchPos === 0 ? 'on' : '';
    $$('.r', searchEl).forEach(function (d, i) { d.className = 'r' + (i + 1 === searchPos ? ' on' : ''); });
  }
  function closeSearch(resume) {
    if (!searchEl) return;
    searchInput.blur();
    searchEl.parentNode.removeChild(searchEl);
    searchEl = null;
    if (resume && mode() === 'feed') { var v = currentVideo(); if (v) playIt(v); }
  }
  function playIt(v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function runSearch(q) {
    q = String(q || '').replace(/\s+/g, ' ').trim();
    if (!q) { searchInput.focus(); return; }
    recent = [q].concat(recent.filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 6);
    save('recent', recent);
    closeSearch(false);
    location.href = 'https://www.tiktok.com/search?q=' + encodeURIComponent(q);
  }
  function searchKey(name) {
    if (name === 'back') { closeSearch(true); return; }
    if (name === 'ok') { if (searchPos) runSearch(recent[searchPos - 1]); else if (searchInput.value.trim()) runSearch(searchInput.value); else searchInput.focus(); return; }
    if (name !== 'up' && name !== 'down') return;
    searchPos = Math.max(0, Math.min(recent.length, searchPos + (name === 'down' ? 1 : -1)));
    if (searchPos) searchInput.blur(); else searchInput.focus();
    paintSearch();
  }

  // ---------- foco (login e grades) ----------
  var focusEl = null, ringEl = null;
  function placeRing() {
    if (!ringEl) return;
    if (!focusEl || !document.documentElement.contains(focusEl) || !shown(focusEl)) { ringEl.style.display = 'none'; return; }
    var r = focusEl.getBoundingClientRect(), st = ringEl.style;
    st.left = r.left - 6 + 'px'; st.top = r.top - 6 + 'px';
    st.width = r.width + 12 + 'px'; st.height = r.height + 12 + 'px';
    st.display = 'block';
  }
  function setFocus(el) {
    focusEl = el;
    if (!ringEl && el) { ringEl = document.createElement('div'); ringEl.id = 'ttf-ring'; }
    if (ringEl && !ringEl.parentNode && document.body) document.body.appendChild(ringEl);
    if (el) {
      var r = el.getBoundingClientRect();
      if (r.top < 60 || r.bottom > window.innerHeight - 60) el.scrollIntoView({ block: r.height > window.innerHeight * 0.8 ? 'start' : 'center' });
    }
    placeRing();
  }
  window.addEventListener('scroll', function () { if (focusEl) placeRing(); }, true);

  function spatial(list, dir) {
    var a = focusEl.getBoundingClientRect(), best = null, bestS = Infinity;
    list.forEach(function (el) {
      if (el === focusEl) return;
      var b = el.getBoundingClientRect(), main, off;
      if (dir === 'down' || dir === 'up') {
        main = dir === 'down' ? b.top - a.bottom : a.top - b.bottom;
        off = Math.max(0, b.left - a.right, a.left - b.right) * 3 + Math.abs(b.left - a.left) * 0.2;
      } else {
        main = dir === 'right' ? b.left - a.right : a.left - b.right;
        if (b.top >= a.bottom - 4 || b.bottom <= a.top + 4) return;      // so na mesma linha
        off = Math.abs(b.top - a.top) * 0.5;
      }
      if (main < -8) return;
      var sc = Math.max(0, main) + off;
      if (sc < bestS) { bestS = sc; best = el; }
    });
    return best;
  }

  function gridTargets() {
    var vh = window.innerHeight;
    return $$('a[href],button,[role="tab"],[role="button"]').filter(function (e) {
      var r = e.getBoundingClientRect();
      if (r.width < 24 || r.height < 18 || r.bottom < -vh || r.top > vh * 2) return false;
      if (e.disabled || e.closest('[class*="SideNav"]')) return false;
      return window.getComputedStyle(e).visibility !== 'hidden';
    });
  }
  function gridKey(name) {
    var l = gridTargets();
    if (name === 'ok') { if (focusEl) focusEl.click(); return; }
    if (!focusEl || !document.documentElement.contains(focusEl)) {
      if (name === 'left') { openNav(); return; }
      var first = l.filter(function (e) {
        var r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight + 200 && /\/(video|photo)\/|\/@/.test(e.getAttribute('href') || '');
      })[0] || l[0];
      if (first) setFocus(first);
      return;
    }
    var t = spatial(l, name);
    if (t) setFocus(t);
    else if (name === 'left') openNav();
    else if (name === 'down' || name === 'up') { window.scrollBy(0, (name === 'down' ? 1 : -1) * window.innerHeight * 0.6); placeRing(); }
  }

  // ---------- login ----------
  var qrDone = null;
  function loginPage() { return /^\/(login|signup)/.test(location.pathname); }
  function modal() {
    var m = document.getElementById('loginModalContentContainer') || $('[data-e2e="login-modal"]');
    if (shown(m)) return m;
    return loginPage() ? document.body : null;
  }
  function openQr() {
    var m = modal();
    if (!m || qrDone === m) return;
    var qr = $$('[data-e2e="channel-item"]', m).filter(function (e) { return /qr/i.test(e.textContent); })[0];
    if (!qr) return;
    qrDone = m;
    qr.click();
    toast('Leia o QR code com a câmera do celular para entrar', 8000);
  }
  function modalTargets(m) {
    var l = $$('input,button,[role="button"],[role="option"],[data-e2e="channel-item"],[data-e2e="bottom-sign-up"],[class*="DivSelectLabel"]', m);
    $$('div,a,span', m).forEach(function (e) {
      if (!e.children.length && /^(pular|skip|omitir|entrar|log in|iniciar sesi[oó]n)$/i.test(e.textContent.trim()) && !e.closest('button,[role="button"]')) l.push(e);
    });
    return l.filter(function (e) { return shown(e) && !e.closest('#ttf-nav,#ttf-menu,#ttf-search'); });
  }
  function modalKey(m, name) {
    var l = modalTargets(m);
    if (name === 'ok') { if (focusEl) { if (focusEl.tagName === 'INPUT') focusEl.focus(); else focusEl.click(); } return; }
    if (!l.length) return;
    if (!focusEl || l.indexOf(focusEl) < 0) { setFocus(l[0]); return; }
    var t = spatial(l, name);
    if (t) setFocus(t);
  }
  function modalBack(m) {
    if (loginPage()) { location.href = 'https://www.tiktok.com/foryou'; return; }
    var box = m.parentElement || m;
    var c = $('[data-e2e="modal-close-inner-button"],[aria-label="Fechar"],[aria-label="Close"],[class*="DivCloseWrapper"]', box);
    if (c) { c.click(); return; }
    var skip = modalTargets(m).filter(function (e) { return /^(pular|skip)$/i.test(e.textContent.trim()); })[0];
    if (skip) skip.click();                     // segue o caminho do proprio TikTok para visitantes
    else toast('O TikTok pede login aqui. Use o QR code.', 3000);
  }

  // ---------- telas ----------
  function mode() {
    var l = getList();
    if (loginPage()) return 'login';
    if (l && shown(l)) return 'feed';
    if (/\/(video|photo)\/|\/live(\/|$)/.test(location.pathname)) return 'viewer';
    return 'grid';
  }
  // video aberto a partir de um perfil, e LIVE. Devolve false para o TikTok tratar a tecla
  function viewerKey(name) {
    if (name === 'up' || name === 'down') {
      var d = name === 'down';
      var b = $(d ? '[data-e2e="arrow-right"],[data-e2e="feed-navigation-next"],button[aria-label*="próximo"],button[aria-label*="next video"]'
                  : '[data-e2e="arrow-left"],[data-e2e="feed-navigation-prev"],button[aria-label*="anterior"],button[aria-label*="previous video"]');
      if (b && !b.disabled && shown(b)) { b.click(); return true; }
      return false;
    }
    if (name === 'left') openNav();
    else if (name === 'right') seek(1);
    else if (name === 'ok') togglePlay();
    return true;
  }

  // ---------- teclas ----------
  var KEYS = {
    38: 'up', 40: 'down', 37: 'left', 39: 'right', 13: 'ok', 10009: 'back', 27: 'back',
    427: 'prev', 428: 'next', 10232: 'prev', 10233: 'next', 412: 'rew', 417: 'ff',
    10252: 'play', 415: 'resume', 19: 'pause', 403: 'info', 404: 'like', 405: 'find', 406: 'menu'
  };
  var lastGo = 0, okDown = false, okTimer = null, okLast = 0, backAt = 0;

  function handle(name) {
    try { return route(name); } catch (e) { errors++; return true; }   // um erro nunca derruba o controle
  }
  function route(name) {
    if (searchEl) { searchKey(name); return true; }
    if (menuEl) {
      if (name === 'up' || name === 'down') { menuPos = (menuPos + (name === 'down' ? 1 : -1) + MENU.length) % MENU.length; paintMenu(); }
      else if (name === 'ok') menuRun();
      else if (name === 'back' || name === 'left' || name === 'menu') closeMenu();
      return true;
    }
    if (name === 'find') { closeNav(); setFocus(null); openSearch(); return true; }
    if (name === 'menu') { if (mode() !== 'grid' && !modal()) { closeNav(); openMenu(); } return true; }
    if (navOpen()) {
      if (name === 'up' || name === 'down') navMove(name === 'down' ? 1 : -1);
      else if (name === 'ok') navGo();
      else if (name === 'back' || name === 'right') closeNav();
      return true;
    }
    var m = modal(), md = mode(), dpad = /^(up|down|left|right|ok)$/.test(name);
    if (m && dpad) { modalKey(m, name); return true; }
    if (m && name === 'back') { modalBack(m); return true; }
    if (dpad && md === 'grid') { gridKey(name); return true; }
    if (dpad && md === 'viewer') return viewerKey(name);
    switch (name) {
      case 'down': case 'next': go(1); break;
      case 'up': case 'prev': go(-1); break;
      case 'left': if (!photoPrev()) openNav(); break;
      case 'right': case 'ff': seek(1); break;
      case 'rew': seek(-1); break;
      case 'ok': case 'play': togglePlay(); break;
      case 'resume': togglePlay(true); break;
      case 'pause': togglePlay(false); break;
      case 'like': like(); break;
      case 'info': info(); break;
      case 'back':
        if (md === 'viewer') {
          var x = $('[data-e2e="browse-close"]');
          if (x) x.click(); else window.history.back();
        } else if (md === 'grid' && paths.length > 1) window.history.back();   // busca, perfil: tela anterior
        else if (navCurrent() !== navIndex('foryou')) { navPos = navIndex('foryou'); navGo(); }
        else if (backAt && now() - backAt < 2500) exitApp();
        else { backAt = now(); toast('Aperte Voltar de novo para sair', 2400); }
    }
    return true;
  }
  function photoPrev() {
    var it = currentItem(), b = it && !$('video', it) && $('[class*="LeftArrow"]', it);
    if (!shown(b)) return false;
    ($('button', b) || b).click();
    return true;
  }

  window.addEventListener('keydown', function (e) {
    var name = KEYS[e.keyCode];
    if (searchEl && e.target === searchInput) {  // digitando: so estas teclas sao nossas
      if (e.keyCode === 13 || e.keyCode === 65376) { e.preventDefault(); e.stopImmediatePropagation(); if (searchInput.value.trim()) runSearch(searchInput.value); return; }
      if (e.keyCode === 65385) { searchInput.blur(); return; }
      if (!/^(up|down|back)$/.test(name || '')) { e.stopImmediatePropagation(); return; }
      e.preventDefault(); e.stopImmediatePropagation(); handle(name); return;
    }
    if (!name) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {   // digitando
      if (!/^(up|down|back)$/.test(name)) return;
      t.blur();
      if (name === 'back') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    if (mode() === 'viewer' && !modal() && !menuEl && !searchEl && !navOpen() && (name === 'up' || name === 'down')) {
      if (!viewerKey(name)) return;             // sem botao: deixa a tecla chegar ao TikTok
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    if (name === 'ok') {                        // curto = acao, longo = menu
      var gap = now() - okLast;
      okLast = now();
      if (okDown && (e.repeat || gap < 700)) return;   // tecla ainda segurada (700 ms cobre o atraso da repeticao)
      if (okTimer) clearTimeout(okTimer);            // keyup perdido: trata como novo toque
      okDown = true;
      okTimer = setTimeout(function () { okTimer = null; if (!menuEl && !searchEl && !navOpen() && !modal() && mode() !== 'grid') openMenu(); }, HOLD_MS);
      return;
    }
    if (/^(up|down|next|prev)$/.test(name)) {
      if (e.repeat && now() - lastGo < REPEAT_MS) return;
      lastGo = now();
    } else if (e.repeat && !/^(left|right|rew|ff)$/.test(name)) return;
    handle(name);
  }, true);

  window.addEventListener('keyup', function (e) {
    if (!KEYS[e.keyCode]) return;
    if (e.keyCode === 13 && okDown) {
      okDown = false;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (okTimer) { clearTimeout(okTimer); okTimer = null; handle('ok'); }
    }
  }, true);

  window.addEventListener('blur', function () { okDown = false; if (okTimer) { clearTimeout(okTimer); okTimer = null; } });

  // ---------- barra de progresso ----------
  // ms > 0: mostra por um tempo; -1: fixa enquanto pausado; 0: esconde
  var barEl = null, barFill = null, barTime = null, barUntil = 0, barPinned = false;
  function showBar(ms) {
    if (ms === 0) { barPinned = false; barUntil = 0; }
    else if (ms < 0) barPinned = true;
    else barUntil = now() + ms;
    paintBar();
  }
  function hideBar() { if (barEl && barEl.style.display !== 'none') barEl.style.display = 'none'; }
  function paintBar() {
    if (!barPinned && now() >= barUntil) { hideBar(); return; }
    var v = currentVideo(), md = mode();
    if (barPinned && v && !v.paused) barPinned = false;
    if (!v || !isFinite(v.duration) || !v.duration || (md !== 'feed' && md !== 'viewer') || menuEl || searchEl || (!barPinned && now() >= barUntil)) { hideBar(); return; }
    if (!barEl) {
      barEl = document.createElement('div'); barEl.id = 'ttf-bar';
      barTime = document.createElement('b'); barEl.appendChild(barTime);
      var track = document.createElement('s'); barFill = document.createElement('i');
      track.appendChild(barFill); barEl.appendChild(track);
    }
    if (!barEl.parentNode) document.body.appendChild(barEl);
    barFill.style.transform = 'scaleX(' + Math.min(1, v.currentTime / v.duration).toFixed(4) + ')';
    var t = clock(v.currentTime) + ' / ' + clock(v.duration);
    if (barTime.textContent !== t) barTime.textContent = t;
    barEl.style.display = 'block';
  }

  // ---------- avancar sozinho ----------
  // O TikTok repete o video em loop, entao "ended" quase nunca dispara: detecta a volta ao inicio
  var autoNext = load('autoNext', false), loopV = null, loopT = 0;
  function autoGo(v) {
    if (!autoNext || userPaused || menuEl || searchEl || navOpen() || now() - seekAt < 1500) return;
    if (mode() !== 'feed' || v !== currentVideo()) return;
    loopV = null;
    go(1);
  }
  document.addEventListener('timeupdate', function (e) {
    var v = e.target;
    if (!autoNext || !v || v.tagName !== 'VIDEO' || v.paused) return;
    var d = v.duration, t = v.currentTime;
    if (v === loopV && isFinite(d) && d > 3 && loopT > d - 1.5 && t < 1) autoGo(v);
    else { loopV = v; loopT = t; }
  }, true);
  document.addEventListener('ended', function (e) { if (e.target && e.target.tagName === 'VIDEO') autoGo(e.target); }, true);

  // ---------- inicio ----------
  var lastUrl = '', paths = [];
  function trackPath(p) {                       // pilha de telas visitadas, para o Voltar das grades
    if (paths.length > 1 && paths[paths.length - 2] === p) paths.pop();
    else { paths.push(p); if (paths.length > 30) paths.shift(); }
  }
  function tick() { if (document.hidden) return; try { work(); } catch (e) { errors++; } }
  function work() {
    injectCss();
    buildNav();
    rootAttrs();
    if (!logoDone) addLogo();
    if (lastUrl !== location.pathname) { lastUrl = location.pathname; trackPath(lastUrl); qrDone = null; retries = 0; if (!modal()) setFocus(null); }
    paintNav();
    var m = modal(), md = mode();
    if (m) openQr();
    else if (md === 'feed' && focusEl) setFocus(null);
    if (focusEl) placeRing();
    if (md === 'grid') autoRetry();
    paintBar();
    if (++beat % 4 === 0) sample();             // a cada 2 s
    if (beat % 2 === 0) paintPerf();
  }
  // "Algo deu errado": tenta de novo sozinho, no maximo 3 vezes e cada vez mais espacado
  var beat = 0, retries = 0, retryAt = 0;
  function autoRetry() {
    if (retries >= 3 || now() < retryAt || !navigator.onLine) return;
    var b = $$('main button').filter(function (e) { return /^(atualizar|tentar novamente|recarregar|refresh|reload|retry|try again|reintentar)$/i.test(e.textContent.trim()) && shown(e); })[0];
    if (!b) return;
    retryAt = now() + [5000, 15000, 40000][retries++];
    b.click();
  }
  window.addEventListener('offline', function () { toast('Sem internet. O vídeo volta quando a conexão voltar.', 6000); });
  window.addEventListener('online', function () { hideToast(); var v = currentVideo(); if (v && v.paused && !userPaused && !searchEl && mode() === 'feed') playIt(v); });
  // fora da tela, o decodificador fica livre
  var hiddenPaused = null;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { var v = currentVideo(); if (v && !v.paused) { v.pause(); hiddenPaused = v; } }
    else if (hiddenPaused) { if (document.documentElement.contains(hiddenPaused)) playIt(hiddenPaused); hiddenPaused = null; }
  });
  injectCss();
  setInterval(tick, 500);
  function ready() { tick(); toast('▲▼ trocar   ·   ◄ menu   ·   OK pausar   ·   segure OK ou Azul: opções', 4500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
