/* TikTizen - modulo TizenBrew. Licenca MIT.
 * Inspirado em github.com/Shazamzafar/tiktok-tizen (MIT).
 * ES5 de proposito: TVs antigas nao entendem sintaxe moderna. */
(function () {
  'use strict';
  if (!/(^|\.)tiktok\.com$/.test(location.hostname)) return;   // so no TikTok (o TizenBrew injeta em toda pagina nova)
  compat();
  if (window.top !== window) return;            // nao rodar dentro de iframes

  // O TikTok usa recursos que o navegador das TVs Tizen 6.5 (Chromium 85) nao tem: sem eles a verificacao
  // do TikTok quebra ("e.at is not a function") e as janelas dele nao montam (seletor :not() composto).
  // So entra o que faltar: nas TVs novas nada muda.
  // ---------- CSS logico no Chromium 85 (Tizen 6.5) ----------
  // inset, inset-inline-end, padding-inline, margin-block... so existem a partir do Chromium 87: no 85 a regra
  // inteira some e o TikTok desmonta (coluna de curtidas em cima da descricao, conteudo por baixo da barra).
  // Aqui elas viram left/right/top/bottom (as paginas em portugues sao da esquerda para a direita).
  var LOGICAL_RE = /(^|[{;\s])(inset(?:-inline|-block)?(?:-start|-end)?|margin-inline|margin-block|padding-inline|padding-block)\s*:\s*([^;{}!]+?)\s*(!important)?\s*(?=;|}|$)/g;
  function splitVals(v) {
    var out = [], cur = '', d = 0;
    for (var i = 0; i < v.length; i++) {
      var c = v.charAt(i);
      if (c === '(') d++; else if (c === ')') d--;
      if (/\s/.test(c) && d === 0) { if (cur) { out.push(cur); cur = ''; } } else cur += c;
    }
    if (cur) out.push(cur);
    return out;
  }
  function physDecls(prop, val, imp) {
    var v = splitVals(val), t = imp ? ' !important' : '', res = [];
    function put(k, x) { res.push(k + ':' + x + t); }
    var side = { 'inset-inline-start': 'left', 'inset-inline-end': 'right', 'inset-block-start': 'top', 'inset-block-end': 'bottom' };
    if (side[prop]) put(side[prop], val);
    else if (prop === 'inset') {
      var a = v[0], b = v.length > 1 ? v[1] : a, c = v.length > 2 ? v[2] : a, dd = v.length > 3 ? v[3] : b;
      put('top', a); put('right', b); put('bottom', c); put('left', dd);
    } else if (prop === 'inset-inline' || prop === 'inset-block') {
      var s0 = v[0], s1 = v.length > 1 ? v[1] : s0;
      if (prop === 'inset-inline') { put('left', s0); put('right', s1); } else { put('top', s0); put('bottom', s1); }
    } else {                                    // margin-inline, padding-block...
      var base = prop.split('-')[0], e0 = v[0], e1 = v.length > 1 ? v[1] : e0;
      if (/inline$/.test(prop)) { put(base + '-left', e0); put(base + '-right', e1); } else { put(base + '-top', e0); put(base + '-bottom', e1); }
    }
    return res.join(';');
  }
  function logicalCss(txt) {
    if (txt.indexOf('inset') < 0 && txt.indexOf('-inline') < 0 && txt.indexOf('-block') < 0) return txt;
    return txt.replace(LOGICAL_RE, function (all, pre, prop, val, imp) { return pre + physDecls(prop, val, imp); });
  }
  // so as regras que usam CSS logico, ja convertidas (para folhas de outro dominio, que nao da para reescrever no lugar)
  function logicalOnly(txt) {
    var out = '', i = 0, n = txt.length;
    while (i < n) {
      var open = txt.indexOf('{', i);
      if (open < 0) break;
      var head = txt.slice(i, open).replace(/^[\s;}]+/, '');
      var d = 1, j = open + 1;
      for (; j < n && d; j++) { var ch = txt.charAt(j); if (ch === '{') d++; else if (ch === '}') d--; }
      var body = txt.slice(open + 1, j - 1);
      if (/^@(media|supports)/.test(head)) { var inner = logicalOnly(body); if (inner) out += head + '{' + inner + '}'; }
      else if (head.charAt(0) !== '@') {
        var decl = [], m; LOGICAL_RE.lastIndex = 0;
        while ((m = LOGICAL_RE.exec(body))) decl.push(physDecls(m[2], m[3], m[4]));
        if (decl.length) out += head + '{' + decl.join(';') + '}';
      }
      i = j;
    }
    return out;
  }
  var logicalOn = false;
  function logicalShim() {
    try { logicalOn = !!(window.CSS && CSS.supports && !CSS.supports('inset', '0') && window.CSSStyleSheet); } catch (e) { logicalOn = false; }
    if (!logicalOn) return;
    var P = CSSStyleSheet.prototype, ins = P.insertRule;      // o TikTok (emotion) poe as regras por aqui
    P.insertRule = function (rule, idx) {
      if (typeof rule === 'string') { try { rule = logicalCss(rule); } catch (e) { /* fica como veio */ } }
      return arguments.length > 1 ? ins.call(this, rule, idx) : ins.call(this, rule);
    };
    logicalTags();
  }
  // <style> com texto (vindos prontos do servidor) e <link> de outro dominio: revisados a cada pouco
  function logicalTags() {
    if (!logicalOn || !document.querySelectorAll) return;
    var st = document.querySelectorAll('style'), i;
    for (i = 0; i < st.length; i++) {
      var el = st[i], t = el.textContent || '';
      if (el.id === 'ttf-css' || el.getAttribute('data-ttf-logic') || el.__ttfLen === t.length) continue;
      var nt = logicalCss(t);
      if (nt !== t) el.textContent = nt;
      el.__ttfLen = (el.textContent || '').length;
    }
    var ln = document.querySelectorAll('link[rel="stylesheet"][href]');
    for (i = 0; i < ln.length; i++) logicalLink(ln[i]);
  }
  function logicalLink(link) {
    if (link.__ttfLogic || !window.XMLHttpRequest) return;
    link.__ttfLogic = 1;
    var x = new XMLHttpRequest();
    x.open('GET', link.href, true);
    x.onload = function () {
      if (x.status !== 200 || !x.responseText) return;
      var add = logicalOnly(x.responseText);
      if (!add) return;
      var s2 = document.createElement('style');
      s2.setAttribute('data-ttf-logic', '1');
      s2.textContent = add;
      if (link.parentNode) link.parentNode.insertBefore(s2, link.nextSibling);   // logo depois da folha original: mesma ordem de prioridade
    };
    try { x.send(); } catch (e) { /* sem acesso */ }
  }
  function compat() {
    if (window.__ttfCompat) return;
    window.__ttfCompat = true;
    function def(o, k, f) {
      if (o && !o[k]) { try { Object.defineProperty(o, k, { value: f, writable: true, configurable: true }); } catch (e) { /* sem como */ } }
    }
    function at(n) {
      var len = this.length >>> 0;
      n = Number(n) || 0;
      n = n < 0 ? Math.ceil(n) : Math.floor(n);
      if (n < 0) n += len;
      return n < 0 || n >= len ? undefined : this[n];
    }
    def(Array.prototype, 'at', at);
    def(String.prototype, 'at', function (n) { return at.call(String(this), n); });
    if (window.Int8Array && Object.getPrototypeOf) def(Object.getPrototypeOf(Int8Array.prototype), 'at', at);
    def(Object, 'hasOwn', function (o, k) { return Object.prototype.hasOwnProperty.call(Object(o), k); });
    def(window, 'structuredClone', function (val) {
      var seen = [], clones = [];
      function clone(x) {
        if (x === null || typeof x !== 'object') return x;
        var idx = seen.indexOf(x);
        if (idx >= 0) return clones[idx];
        var tag = Object.prototype.toString.call(x);
        if (tag === '[object Date]') return new Date(x.getTime());
        if (tag === '[object RegExp]') return new RegExp(x.source, x.flags || ((x.global ? 'g' : '') + (x.ignoreCase ? 'i' : '') + (x.multiline ? 'm' : '')));
        if (tag === '[object ArrayBuffer]') return x.slice(0);
        if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(x)) {
          var buf = x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength);
          if (tag === '[object DataView]') return new DataView(buf);
          return new x.constructor(buf);
        }
        var isArr = Array.isArray(x) || tag === '[object Array]';
        var out = isArr ? [] : {};
        seen.push(x); clones.push(out);
        if (isArr) {
          for (var i = 0; i < x.length; i++) out[i] = clone(x[i]);
        } else {
          for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k)) out[k] = clone(x[k]);
        }
        return out;
      }
      return clone(val);
    });

    logicalShim();
    var complexNot = true;
    try { document.createDocumentFragment().querySelector(':not(a b)'); } catch (e) { complexNot = false; }
    if (complexNot) return;
    // tira os :not(...) com seletor composto ("[inert] *"): o resto do seletor continua valendo
    function simplify(sel) {
      var out = '', i = 0;
      while (i < sel.length) {
        var k = sel.indexOf(':not(', i);
        if (k < 0) { out += sel.slice(i); break; }
        var d = 0, j = k + 4;
        for (; j < sel.length; j++) { if (sel[j] === '(') d++; else if (sel[j] === ')' && --d === 0) break; }
        var inner = sel.slice(k + 5, j);
        out += sel.slice(i, k);
        if (!/[\s>+~,]/.test(inner.trim())) out += sel.slice(k, j + 1);
        i = j + 1;
      }
      return out;
    }
    function wrap(proto, name) {
      var orig = proto && proto[name];
      if (!orig) return;
      proto[name] = function (sel) {
        try { return orig.apply(this, arguments); }
        catch (e) {
          if (typeof sel !== 'string' || sel.indexOf(':not(') < 0) throw e;
          var s2 = simplify(sel);
          if (s2 === sel) throw e;
          return orig.call(this, s2);
        }
      };
    }
    if (window.Element && Element.prototype) {
      wrap(Element.prototype, 'matches');   // o foco das janelas do TikTok usa matches()
      wrap(Element.prototype, 'closest');
      wrap(Element.prototype, 'querySelector');
      wrap(Element.prototype, 'querySelectorAll');
    }
    if (window.Document && Document.prototype) {
      wrap(Document.prototype, 'querySelector');
      wrap(Document.prototype, 'querySelectorAll');
    }
  }
  if (window.__ttFluido) return;
  window.__ttFluido = true;

  var VERSION = '3.7.0';
  var T = { s: window.performance.now() };   // marcos da abertura, em ms desde o inicio da navegacao
  // Tela de abertura so ao abrir o app: busca, perfil e recarregar mostram so as bolinhas de carregamento
  var COLD = true;
  try { COLD = !sessionStorage.getItem('ttf.boot'); } catch (e) { /* sem storage */ }
  var HOLD_MS = 600;       // segurar OK abre o menu
  var REPEAT_MS = 140;     // intervalo minimo entre trocas com a seta segurada
  var SEEK_REPEAT_MS = 200; // evita disparar seek 20x/s (ISF_KEY_REPEAT_RATE=0.05)
  var LR_REPEAT_MS = 90;
  var SLIDE_MS = 170;
  var SEEK_S = 5;

  function load(k, d) { try { var v = localStorage.getItem('ttf.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem('ttf.' + k, JSON.stringify(v)); } catch (e) { /* sem storage */ } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function shown(el) { return !!el && el.getClientRects().length > 0; }
  // clique que funciona tambem em <svg> (no Chromium antigo SVG nao tem .click())
  function hit(el) {
    if (!el) return;
    if (el.getAttribute && el.getAttribute('role') === 'combobox') {   // a lista do TikTok abre pelo rotulo, nao pela caixa
      var lab = el.querySelector('[class*="SelectLabel"]') || el.firstElementChild;
      if (lab && lab.getAttribute('role') !== 'listbox') el = lab;
    }
    if (typeof el.click === 'function') { el.click(); return; }
    try { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
    catch (e) { var ev = document.createEvent('MouseEvents'); ev.initEvent('click', true, true); el.dispatchEvent(ev); }
  }
  function alive(el) {
    if (!el) return false;
    if (typeof el.isConnected === 'boolean') return el.isConnected;
    var n = el;
    while (n) {
      if (n === document) return true;
      if (n.getRootNode) {
        var r = n.getRootNode();
        if (r === document) return true;
        if (r && r.host) { n = r.host; continue; }
        return false;
      }
      return !!document.documentElement && document.documentElement.contains(n);
    }
    return false;
  }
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
      'margin:0!important;border-radius:0!important}' +
    '#column-list-container video,#column-list-container [id^="xgwrapper-"],#column-list-container [class*="DivVideoWrapper"],#column-list-container [class*="DivMediaCard"]{border-radius:0!important}' +
    '[data-e2e="anchoring-chrome-host"]{left:0!important;top:0!important;width:100%!important;height:100vh!important}' +
    // efeitos que pesam na GPU da TV. Duracao minima, e nao "none", para os eventos de fim ainda dispararem
    '*,*::before,*::after{transition-duration:.001s!important;transition-delay:0s!important;' +
      '-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}' +
    '#ttf-nav *,#ttf-menu *,#ttf-search *,#ttf-ctl *,#ttf-dlg *,#ttf-diag *,#ttf-read *,#ttf-ring{transition:none!important}' +
    'html,body{cursor:none!important;background:#000!important}' +
    '[data-e2e="anchoring-description-layer"]{transform:scale(1.3);transform-origin:0 100%}' +
    // o TikTok prende a coluna com inset-inline-end, que o Chromium 85 (Tizen 6.5) nao conhece: ela caia em cima da descricao
    '[data-e2e="anchoring-engagement-vertical"]{transform:scale(1.3);transform-origin:100% 100%;left:auto!important;right:20px!important}' +
    '#ttf-ring{position:fixed;display:none;z-index:2147483646;border:5px solid #fe2c55;border-radius:14px;pointer-events:none;box-sizing:border-box;' +
      'box-shadow:0 0 0 3px rgba(0,0,0,.85)!important}' +   // vermelho do TikTok, com contorno escuro para aparecer sobre fundo claro
    // o player do TikTok tem barra de progresso e botoes proprios que piscam por baixo dos nossos: no feed, so os nossos
    'html[data-ttf="feed"] [data-e2e="anchoring-playback-chrome"]{visibility:hidden!important}' +
    // animacao de "guia"/carregamento do TikTok que fica girando no meio da tela
    '[class*="DivGuideContainer"]{display:none!important}' +
    // carregando: as duas bolinhas do TikTok (azul e vermelha se cruzando), so enquanto falta o conteudo
    '#ttf-load{position:fixed;z-index:2147483643;left:50%;top:50%;width:76px;height:30px;margin:-15px 0 0 -38px;display:none;pointer-events:none}' +
    'html[data-ttf="grid"] #ttf-load,html[data-feedrail="1"] #ttf-load{margin-left:14px}' +
    '#ttf-load i{position:absolute;top:2px;left:0;width:26px;height:26px;border-radius:50%;background:#25f4ee;animation:ttfa .7s ease-in-out infinite alternate!important}' +
    '#ttf-load i+i{left:auto;right:0;background:#fe2c55;animation-name:ttfb!important}' +
    '@keyframes ttfa{0%{transform:translateX(0);z-index:1}100%{transform:translateX(50px);z-index:2}}' +
    '@keyframes ttfb{0%{transform:translateX(0);z-index:2}100%{transform:translateX(-50px);z-index:1}}' +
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
    '#ttf-nav.open .it.on{background:#fff;color:#000}' +
    'html[data-ttf="login"] #ttf-nav:not(.open),html[data-ttf="viewer"] #ttf-nav:not(.open),' +
    'html[data-ttf="feed"][data-feedrail="0"] #ttf-nav:not(.open){display:none}' +
    'html[data-rail="full"] #ttf-search{left:260px}' +
    'html[data-ttf="feed"][data-feedrail="0"] #ttf-search,html[data-ttf="viewer"] #ttf-search,html[data-ttf="login"] #ttf-search{left:0}' +
    '#ttf-search{position:fixed;z-index:2147483644;left:104px;top:0;right:0;bottom:0;background:#000;color:#fff;font:600 30px/1.3 sans-serif}' +
    '#ttf-search .bx{position:absolute;left:0;top:0;right:0;bottom:0;padding:80px 110px;box-sizing:border-box}' +
    '#ttf-search input{display:block;width:100%;height:92px;box-sizing:border-box;padding:0 36px;border:4px solid #333;border-radius:46px;' +
      'background:#1c1c1c;color:#fff;font:600 34px sans-serif;outline:none}' +
    '#ttf-search input.on,#ttf-search input:focus{border-color:#fe2c55}' +
    '#ttf-search p{margin:0 0 10px 36px;color:#999;font-size:24px}' +
    '#ttf-search .r{padding:20px 36px;border-radius:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '#ttf-search .r.on{background:#fff;color:#000}' +
    '#ttf-perf{position:fixed;z-index:2147483647;right:40px;top:40px;background:rgba(0,0,0,.85);color:#fff;padding:22px 28px;' +
      'border-radius:16px;font:500 24px/1.5 sans-serif;white-space:pre;pointer-events:none}' +
    '#ttf-diag{position:fixed;z-index:2147483647;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.94);color:#fff;padding:40px 56px;' +
      'box-sizing:border-box;font:500 24px/1.45 sans-serif;white-space:pre-wrap;overflow:auto}' +
    '#ttf-read{position:fixed;z-index:2147483647;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.75);color:#fff;font:500 30px/1.4 sans-serif}' +
    '#ttf-read .bx{position:absolute;left:50%;top:50%;width:90%;max-width:1200px;max-height:80vh;transform:translate(-50%,-50%);' +
      'overflow:auto;background:#111;color:#fff;padding:40px;border-radius:20px;box-sizing:border-box;white-space:pre-wrap;word-wrap:break-word}' +
    '#ttf-read h2{margin:0 0 20px;font-size:34px;color:#fe2c55}' +
    '#ttf-toast,#ttf-menu{position:fixed;z-index:2147483647;color:#fff;font:600 28px/1.35 sans-serif}' +
    '#ttf-toast{left:50%;bottom:12%;transform:translateX(-50%);background:rgba(0,0,0,.8);padding:14px 28px;' +
      'border-radius:14px;pointer-events:none;white-space:pre-line}' +
    '#ttf-menu{right:60px;top:50%;transform:translateY(-50%);width:480px;background:#161616;border-radius:20px;padding:14px}' +
    '#ttf-menu div{padding:14px 24px;border-radius:12px}#ttf-menu div.on{background:#fff;color:#000}' +
    // tela de abertura
    'html[data-cold]:not([data-ready])::before{content:"TikTizen";position:fixed;z-index:2147483647;left:0;top:0;right:0;bottom:0;' +
      'background:#000;color:#fff;font:700 72px/100vh sans-serif;text-align:center;letter-spacing:2px}' +
    'html[data-cold]:not([data-ready])::after{content:"";position:fixed;z-index:2147483647;left:50%;top:50%;width:52px;height:52px;' +
      'margin:80px 0 0 -32px;border:6px solid #333;border-top-color:#fe2c55;border-radius:50%;animation:ttfspin .8s linear infinite!important}' +
    '@keyframes ttfspin{to{transform:rotate(360deg)}}' +
    // controles do player
    '#ttf-ctl{position:fixed;z-index:2147483644;left:0;right:0;bottom:0;display:none;pointer-events:none;box-sizing:border-box;' +
      'padding:90px 48px 48px;background:linear-gradient(transparent,rgba(0,0,0,.85));color:#fff;font:600 24px/1 sans-serif}' +
    '#ttf-ctl.bar{padding:60px 48px 32px}' +
    // com os controles abertos, o nome/descricao do TikTok somem por baixo deles (nao embaralha)
    '#ttf-ctl.full{background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.92) 40%)}' +
    'html[data-ctl="full"] [data-e2e="anchoring-description-layer"]{visibility:hidden!important}' +
    'html[data-feedrail="1"][data-ttf="feed"] #ttf-ctl{left:104px}' +
    'html[data-feedrail="1"][data-ttf="feed"][data-rail="full"] #ttf-ctl{left:260px}' +
    '#ttf-ctl .tm{height:44px;text-align:right;font-size:28px}' +
    '#ttf-ctl .tk{position:relative;height:8px;border-radius:4px;overflow:hidden;background:rgba(255,255,255,.3)}' +
    '#ttf-ctl .tk i{position:absolute;left:0;top:0;bottom:0;width:100%;background:#fe2c55;transform-origin:0 0}' +
    '#ttf-ctl .bt{display:none;margin-top:28px;white-space:nowrap}' +
    '#ttf-ctl.full .bt{display:block}' +
    '#ttf-ctl .b{display:inline-block;vertical-align:top;height:68px;line-height:68px;padding:0 18px;margin-right:10px;' +
      'border-radius:34px;background:rgba(255,255,255,.16)}' +
    '#ttf-ctl .b svg{width:28px;height:28px;vertical-align:middle;margin:-4px 10px 0 0;fill:none;stroke:currentColor;' +
      'stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}' +
    '#ttf-ctl .b.on{background:#fff;color:#000}' +
    // dialogo
    '#ttf-dlg{position:fixed;z-index:2147483647;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.75);color:#fff;font:600 30px/1.3 sans-serif}' +
    '#ttf-dlg .bx{position:absolute;left:50%;top:50%;width:860px;margin-left:-430px;transform:translateY(-50%);box-sizing:border-box;' +
      'padding:56px 48px;border-radius:24px;background:#1c1c1c;text-align:center}' +
    '#ttf-dlg h1{margin:0 0 44px;font-size:42px}' +
    '#ttf-dlg .b{display:inline-block;min-width:210px;height:80px;line-height:80px;padding:0 20px;margin:0 10px;border-radius:40px;background:#333}' +
    '#ttf-dlg .b.on{background:#fff;color:#000}' +
    // teclado da pesquisa
    '#ttf-search .kb{float:left;width:770px;margin-top:40px}' +
    '#ttf-search .k{float:left;height:80px;line-height:80px;margin:0 16px 16px 0;border-radius:14px;background:#222;text-align:center;font-size:32px}' +
    '#ttf-search .k.on{background:#fff;color:#000}' +
    '#ttf-search .rc{margin-left:830px;padding-top:30px}'

  function injectCss() {
    if (COLD && document.documentElement && !document.documentElement.hasAttribute('data-cold')) document.documentElement.setAttribute('data-cold', '1');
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
  var curIt = null, curKey = '';
  function currentItem() {
    var l = getList();
    if (!l) return null;
    var k = beat + ':' + l.scrollTop;
    if (k === curKey && curIt && curIt.isConnected) return curIt;
    var items = getItems(l);
    curIt = items[nearest(l, items)] || null; curKey = k;
    return curIt;
  }
  function currentVideo() {
    var it = currentItem();
    return it ? $('video', it) : $('video');
  }

  // ---------- pre-carregamento e preconnect ----------
  var preconnected = {}, preconnectCount = 0;
  function originOf(url) {
    if (!url || typeof url !== 'string') return '';
    var m = /^(https?:\/\/[^\/?#]+)/i.exec(url);
    return m ? m[1] : '';
  }
  function preconnect(url) {
    if (preconnectCount >= 10 || !document.head) return;
    var orig = originOf(url);
    if (!orig || preconnected[orig]) return;
    preconnected[orig] = 1;
    preconnectCount++;
    var l1 = document.createElement('link');
    l1.rel = 'preconnect';
    l1.href = orig;
    l1.setAttribute('crossorigin', '');
    document.head.appendChild(l1);
    var l2 = document.createElement('link');
    l2.rel = 'dns-prefetch';
    l2.href = orig;
    document.head.appendChild(l2);
  }
  function preconnectAvatar(scope) {
    var au = (scope && $(AUTHOR, scope)) || inCurrent(AUTHOR);
    if (!au) return;
    var im = au.tagName === 'IMG' ? au : $('img', au);
    if (im) preconnect(im.currentSrc || im.src);
  }
  // TVs Samsung costumam ter um decodificador de video so: outro video carregando "rouba" o do atual,
  // que pausa sozinho logo depois de comecar. Na TV nao forca o carregamento dos proximos.
  var TIZEN = /Tizen/i.test(navigator.userAgent || '');
  // ---------- memoria, CPU e modelo reais da TV (tizen.systeminfo) ----------
  var sys = { totalMB: 0, availMB: -1, state: '', cpu: -1, model: '', lowRam: false, hooked: false };
  function readSysMem() {
    var si = window.tizen && window.tizen.systeminfo;
    if (!si) return false;
    try {
      if (!sys.totalMB && typeof si.getTotalMemory === 'function') {
        var tot = si.getTotalMemory();
        if (tot > 0) { sys.totalMB = Math.round(tot / 1048576); sys.lowRam = sys.totalMB <= 2300; }
      }
      if (typeof si.getAvailableMemory === 'function') {
        var av = si.getAvailableMemory();
        if (av >= 0) sys.availMB = Math.round(av / 1048576);
      }
      return sys.totalMB > 0 || sys.availMB >= 0;
    } catch (e) { return false; }
  }
  function initSysInfo() {
    if (sys.hooked) return;
    var si = window.tizen && window.tizen.systeminfo;
    if (!si) return;
    sys.hooked = true;
    readSysMem();
    try {
      if (typeof si.getCapability === 'function') {
        var m = si.getCapability('http://tizen.org/system/model_name');
        if (m) sys.model = String(m);
      }
    } catch (e) {}
    try {
      if (!sys.model && typeof si.getPropertyValue === 'function') {
        si.getPropertyValue('BUILD', function (b) { if (b && b.model) sys.model = String(b.model); }, function () {});
      }
    } catch (e2) {}
    try {
      if (typeof si.addPropertyValueChangeListener === 'function') {
        si.addPropertyValueChangeListener('MEMORY', function (m) {
          var st = m && (m.status || m.state) || '';
          sys.state = String(st);
          readSysMem();
          if (sys.state === 'LOW_MEMORY' || sys.state === 'CRITICAL_MEMORY') {
            if (!memHigh) {
              memHigh = true;
              noteErr('RAM TV ' + sys.state + (sys.availMB >= 0 ? ' (' + sys.availMB + ' MB livres)' : ''), 'mem');
              mark('RAM da TV baixa: ' + sys.state + (sys.availMB >= 0 ? ' ' + sys.availMB + '/' + sys.totalMB + ' MB' : ''));
            }
            pauseGhosts();
          }
        }, function () {});
      }
    } catch (e3) {}
  }
  initSysInfo();
  // ---------- diario das ultimas acoes (sobrevive a uma queda do app) ----------
  // Se o app fechar sozinho, na proxima abertura o Diagnostico mostra o que aconteceu logo antes.
  var trail = [], prevTrail = null, trailAt = 0;
  if (load('clean', '1') === '0') prevTrail = load('trail', null);
  save('clean', '0');
  function hms() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2); }
  function heapMB() { var m = performance.memory; return m ? Math.round(m.usedJSHeapSize / 1048576) : -1; }
  var trailT = 0;
  function flushTrail() { clearTimeout(trailT); trailT = 0; try { localStorage.setItem('ttf.trail', JSON.stringify(trail)); } catch (e) { /* cheio */ } }
  function mark(what) {
    trail.push(hms() + ' ' + what);
    if (trail.length > 40) trail.shift();
    if (!trailT) trailT = setTimeout(flushTrail, 300);   // escrever a cada evento custava ~8 kB sincronos por vez
  }
  // cada <video>: posicao (A=atual, +1 proximo, -1 anterior, x fora da lista), endereco (S tem, H guardado, - nenhum),
  // readyState, P tocando / p parado, MediaSource (o aberto, e encerrado, c fechado), segundos guardados
  function vidState() {
    var vs = document.getElementsByTagName('video'), out = [], open = 0, cur = null;
    try { cur = currentItem(); } catch (e) { /* cedo */ }
    var items = [];
    try { var l = getList(); items = l ? getItems(l) : []; } catch (e2) { /* cedo */ }
    var ci = items.indexOf(cur);
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], a = v.closest ? v.closest('article') : null, ai = items.indexOf(a), pos;
      pos = ai < 0 ? 'x' : ai === ci ? 'A' : (ai > ci ? '+' : '') + (ai - ci);
      var ms = v.__ttfMs, mst = ms ? (ms.readyState || '?').charAt(0) : '-';
      if (mst === 'o' || mst === 'e') open++;
      var b = 0; try { for (var k = 0; k < v.buffered.length; k++) b += v.buffered.end(k) - v.buffered.start(k); } catch (e3) { /* sem */ }
      out.push(pos + ':' + (v.__ttfSrc != null ? 'H' : v.currentSrc || v.getAttribute('src') ? 'S' : '-') + v.readyState + (v.paused ? 'p' : 'P') + mst + Math.round(b));
    }
    return out.join(' ') + ' · fontes abertas ' + open;
  }
  var watchUntil = 0;
  function watchMedia() { watchUntil = now() + 3000; }
  ['loadedmetadata', 'canplay', 'playing', 'pause', 'emptied', 'stalled'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var v = e.target; if (!v || v.tagName !== 'VIDEO' || now() > watchUntil) return;
      var a = v.closest ? v.closest('article') : null, it = null;
      try { it = currentItem(); } catch (e2) { /* cedo */ }
      mark('  ' + ev + ' ' + (a && a === it ? 'atual' : 'outro') + ' rs' + v.readyState);
    }, true);
  });
  mark('abriu ' + VERSION + ' · um vídeo por vez ' + (load('oneVideo2', false) ? 'ligado' : 'desligado') + ' · buffer ' + (load('bufCap2', false) ? 'limitado' : 'livre') + ' · qualidade ' + load('quality', 'auto'));
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushTrail(); save('clean', document.hidden ? '1' : '0'); });
  window.addEventListener('pagehide', function () { flushTrail(); save('clean', '1'); });
  window.addEventListener('beforeunload', function () { flushTrail(); save('clean', '1'); });
  document.addEventListener('error', function (e) {
    var v = e.target; if (!v || v.tagName !== 'VIDEO') return;
    mark('erro do vídeo ' + (v.error ? v.error.code + ' ' + String(v.error.message || '').slice(0, 40) : '?'));
  }, true);
  var waitMarkAt = 0;
  document.addEventListener('waiting', function (e) {
    if (!e.target || e.target.tagName !== 'VIDEO' || now() - waitMarkAt < 3000) return;
    waitMarkAt = now(); mark('esperando dados (t=' + e.target.currentTime.toFixed(1) + ')');
  }, true);

  // ---------- buffer do video limitado (TV) ----------
  // O TikTok baixa e guarda o video inteiro adiantado (ja vimos video de 20 min). Na TV a memoria acaba e o app cai.
  // Com isto, guarda no maximo ~30 s a frente do ponto atual; volta a guardar quando sobram ~20 s.
  var bufCap = load('bufCap2', false),   // 3.5.4: desligado; ganchos de midia so com a opcao ligada (ao abrir)
      BUF_AHEAD = 30, BUF_RESUME = 20, capQ = [], capN = 0;
  var urlMs = {}, SBP = window.SourceBuffer && SourceBuffer.prototype, MSP = window.MediaSource && MediaSource.prototype;
  function attach(v, url) { var ms = urlMs[url]; if (ms) { ms.__ttfV = v; v.__ttfMs = ms; delete urlMs[url]; } }
  function aheadOf(sb) {
    var v = sb.__ttfMs && sb.__ttfMs.__ttfV;
    if (!v) return 0;
    var t = v.currentTime, b;
    try { b = sb.buffered; } catch (e) { return 0; }
    for (var i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) > t) return b.end(i) - t;
    return 0;
  }
  function flushCap() {
    for (var i = capQ.length - 1; i >= 0; i--) {
      var sb = capQ[i], ms = sb.__ttfMs;
      if (!sb.__ttfQ || !ms || ms.readyState !== 'open') { sb.__ttfQ = null; capQ.splice(i, 1); continue; }
      if (!bufCap || aheadOf(sb) < BUF_RESUME) {
        var d = sb.__ttfQ; sb.__ttfQ = null; capQ.splice(i, 1);
        try { sb.__ttfApp.call(sb, d); } catch (e) { noteErr(e, 'buffer'); }
      }
    }
  }
  if (bufCap && SBP && MSP && SBP.appendBuffer && window.URL && URL.createObjectURL) {
    var coURL = URL.createObjectURL, addSB = MSP.addSourceBuffer, app0 = SBP.appendBuffer, abort0 = SBP.abort;
    var updDesc = Object.getOwnPropertyDescriptor(SBP, 'updating');
    var urlN = 0;
    URL.createObjectURL = function (o) {
      var u = coURL.apply(this, arguments);
      try { if (o instanceof MediaSource) { if (++urlN > 30) { urlMs = {}; urlN = 1; } urlMs[u] = o; } } catch (e) { /* segue */ }
      return u;
    };
    document.addEventListener('loadstart', function (e) { var v = e.target; if (v && v.tagName === 'VIDEO') attach(v, v.currentSrc || v.getAttribute('src') || ''); }, true);
    MSP.addSourceBuffer = function () { var sb = addSB.apply(this, arguments); sb.__ttfMs = this; sb.__ttfApp = app0; return sb; };
    SBP.appendBuffer = function (data) {
      if (this.__ttfQ) { capN++; return; }                          // nao acontece: o TikTok espera o "updating" acabar
      if (bufCap && aheadOf(this) > BUF_AHEAD) { this.__ttfQ = data; capQ.push(this); capN++; return; }
      return app0.apply(this, arguments);
    };
    if (updDesc && updDesc.get) Object.defineProperty(SBP, 'updating', { configurable: true, enumerable: updDesc.enumerable,
      get: function () { return !!this.__ttfQ || updDesc.get.call(this); } });
    if (abort0) SBP.abort = function () {
      if (this.__ttfQ) {                                            // o pedaco que estava esperando conta como cancelado
        var sb = this; sb.__ttfQ = null;
        setTimeout(function () { try { sb.dispatchEvent(new Event('abort')); sb.dispatchEvent(new Event('updateend')); } catch (e) { /* segue */ } }, 0);
      }
      return abort0.apply(this, arguments);
    };
    document.addEventListener('timeupdate', function () { if (capQ.length) flushCap(); }, true);
    document.addEventListener('seeking', function () { if (capQ.length) setTimeout(flushCap, 0); }, true);
  }

  // ---------- um video por vez (TV) ----------
  // O TikTok deixa o proximo video ja carregado e decodificado (parado no primeiro quadro, sem som). Na TV o
  // decodificador e um so: quando o proximo o pega, o da tela fica preto ou para e depois recomeca do inicio.
  // Aqui o endereco do video de fora da tela fica guardado e so vai para o player quando ele vira o da tela.
  var oneVideo = load('oneVideo2', false), heldN = 0;   // 3.5.3: desligado; na TV o app caiu logo ao liberar o video guardado
  var MEDIA = window.HTMLMediaElement && HTMLMediaElement.prototype;
  var srcDesc = MEDIA && Object.getOwnPropertyDescriptor(MEDIA, 'src');
  var setAttr0 = Element.prototype.setAttribute, play0 = MEDIA && MEDIA.play;
  function feedArticle(v) { return v.closest ? v.closest('article[data-e2e="recommend-list-item-container"]') : null; }
  // endereco que ja foi para um player (o TikTok remonta a lista e poe o mesmo video em outro elemento): passa direto
  var srcSeen = {}, srcSeenN = 0;
  function seen(url) { if (!srcSeen[url]) { if (++srcSeenN > 300) { srcSeen = {}; srcSeenN = 1; } srcSeen[url] = 1; } }
  function mustHold(v, url) {
    if (!oneVideo || v.tagName !== 'VIDEO' || (url && srcSeen[url])) return false;
    var a = feedArticle(v);
    if (!a) return !v.isConnected && !!getList();      // criado fora da pagina, no feed: espera ser colocado
    return a !== currentItem();
  }
  function hold(v, url) {
    if (v.__ttfSrc == null) heldN++;
    v.__ttfSrc = url;
  }
  function release(v) {
    if (!v || v.__ttfSrc == null) return false;
    var url = v.__ttfSrc;
    v.__ttfSrc = null; heldN--; seen(url);
    attach(v, url);
    srcDesc.set.call(v, url);
    mark('vídeo liberado · ' + vidState()); watchMedia();
    return true;
  }
  function releaseCurrent() {
    if (!heldN) return;
    var it = currentItem(), v = it && $('video', it);
    if (v && release(v) && !userPaused) playIt(v);
  }
  var holdHooks = false;
  function installHold() {
    if (holdHooks || !(MEDIA && srcDesc && srcDesc.set && play0)) return;
    holdHooks = true;
    Object.defineProperty(MEDIA, 'src', {
      configurable: true, enumerable: srcDesc.enumerable,
      get: function () { return this.__ttfSrc != null ? this.__ttfSrc : srcDesc.get.call(this); },
      set: function (url) {
        if (url && mustHold(this, String(url))) { hold(this, String(url)); return; }
        if (this.__ttfSrc != null) { this.__ttfSrc = null; heldN--; }
        if (url) { seen(String(url)); attach(this, String(url)); }
        srcDesc.set.call(this, url);
      }
    });
    Element.prototype.setAttribute = function (n, val) {
      if (this.tagName === 'VIDEO' && String(n).toLowerCase() === 'src' && val) { if (mustHold(this, String(val))) { hold(this, String(val)); return; } seen(String(val)); attach(this, String(val)); }
      return setAttr0.apply(this, arguments);
    };
    MEDIA.play = function () {
      if (this.__ttfSrc != null) {
        if (mustHold(this)) return Promise.resolve();      // o "aquecimento" do proximo video: fica para quando ele entrar
        release(this);
      }
      return play0.apply(this, arguments);
    };
  }
  if (oneVideo) installHold();   // desligado: nenhum gancho nos videos do TikTok
  // adianta imagens (avatar/capas) e, fora da TV, o preload do proximo video
  function eagerMedia(cur) {
    var l = getList();
    if (!l) return;
    var items = getItems(l);
    if (!items.length) return;
    var idx = cur ? items.indexOf(cur) : nearest(l, items);
    if (idx < 0) idx = nearest(l, items);
    var end = Math.min(items.length, idx + 3);
    for (var i = idx; i < end; i++) {
      var art = items[i];
      if (!art) continue;
      var imgs = $$('img', art);
      for (var j = 0; j < imgs.length; j++) {
        var im = imgs[j];
        if (!im.getAttribute('data-ttf-e')) {
          if (im.loading === 'lazy' || im.getAttribute('loading') === 'lazy') im.loading = 'eager';
          im.decoding = 'async';
          im.setAttribute('data-ttf-e', '1');
        }
      }
      if (i === idx + 1 && !TIZEN) {          // so o proximo: mais que isso disputa a banda com o video atual
        var vids = $$('video', art);
        for (var k = 0; k < vids.length; k++) {
          var v = vids[k];
          if (!v.getAttribute('data-ttf-e')) {
            var pr = v.getAttribute('preload');
            if (pr === 'none' || pr === 'metadata') v.preload = 'auto';
            v.setAttribute('data-ttf-e', '1');
          }
        }
      }
    }
  }

  // O TikTok, ~1,5 s depois de uma troca, as vezes poe o foco no video anterior; o navegador rola a lista de volta
  // e o anterior recomeca ("toca meio segundo, pisca e volta"). Foco no feed: nunca rola; fora do video atual: vai para o atual.
  var focus0 = HTMLElement.prototype.focus, focusFixes = 0;
  HTMLElement.prototype.focus = function (opt) {
    var a = this.closest && this.closest('article[data-e2e="recommend-list-item-container"]');
    if (!a) return focus0.apply(this, arguments);
    var cur = currentItem();
    if (cur && a !== cur) {
      focusFixes++; mark('foco do TikTok no vídeo anterior bloqueado');
      var same = this.className && cur.getElementsByClassName(String(this.className).split(' ')[0])[0];
      if (same && same.focus === HTMLElement.prototype.focus) return focus0.call(same, { preventScroll: true });
      return;
    }
    return focus0.call(this, { preventScroll: true });
  };

  // id do item do TikTok no artigo (o player dele se chama xgwrapper-0-<id>)
  // Pre-download dos proximos videos: testado e descartado. O proprio TikTok ja baixa o comeco dos ~4 seguintes
  // (pedido que ele cancela depois do primeiro pedaco); repetir so lia o cache.
  function itemIdOf(art) {
    var w = art && $('[id^="xgwrapper-"]', art);
    var m = w && /(\d{15,})$/.exec(w.id);
    return m ? m[1] : '';
  }

  // ---------- troca de video ----------
  var userPaused = false;
  var watchTimer, waitTimer, navBtn = load('navBtn', 'off');

  function go(dir) {
    if (memHigh) { memHigh = false; toast('Liberando memória da TV…', 3000); setTimeout(function () { location.reload(); }, 300); return; }
    userPaused = false;
    var l = getList();
    if (!l) { fallbackGo(dir); return; }
    var items = getItems(l);
    if (!items.length) { fallbackGo(dir); return; }
    var i = nearest(l, items) + dir;
    var skip = 0;
    while (i >= 0 && i < items.length && skip < 6 && ((autoNext && isLive(items[i])) || isAdArticle(items[i]))) { i += dir; skip++; if (isAdArticle(items[i - dir])) adsSkipped++; }   // sem lives na rolagem automatica; sem anuncios
    if (i < 0) { toast('Este é o primeiro vídeo'); return; }
    if (i >= items.length) { waitMore(l, items.length); return; }
    stopWaiting();
    var nv = oneVideo && $('video', items[i]);
    if (nv && nv.__ttfSrc != null) { prepJump(l, items[i], dir, nv); return; }
    jump(l, items[i], dir);
  }
  // o proximo video estava guardado: entrega o endereco, espera ele ficar pronto (no maximo 0,6 s) e so entao troca.
  // O TikTok espera achar o proximo ja pronto; trocando antes, ele remontava a lista e o anterior voltava do inicio.
  var prepAt = 0;
  function prepJump(l, item, dir, nv) {
    if (prepAt && now() - prepAt < 900) return;        // ja trocando
    prepAt = now();
    var cv = currentVideo();
    if (cv && !cv.paused) { try { cv.pause(); } catch (e) { /* segue */ } }   // o decodificador fica para o proximo
    release(nv);
    (function wait() {
      if (nv.readyState >= 2 || now() - prepAt > 400 || !alive(nv)) { prepAt = 0; jump(l, item, dir); return; }
      setTimeout(wait, 40);
    })();
  }

  function jump(l, item, dir) {
    var t0 = now();
    ctlFull = false;
    var nb = navBtn === 'on' && Math.abs(delta(item, l)) < l.clientHeight * 1.5 &&
      $(dir > 0 ? '[data-e2e="feed-navigation-next"],[data-e2e="arrow-down"]' : '[data-e2e="feed-navigation-prev"],[data-e2e="arrow-up"]');
    if (nb && !nb.disabled) nb.click();          // pelo botao do TikTok: ele mesmo atualiza qual video e o atual
    else { l.scrollTop += delta(item, l); wantItem = item; wantUntil = now() + 2500; }   // salto direto
    curKey = ''; cornerUntil = now() + 6000;
    slide(l, dir);
    showBar(0);
    setTimeout(function () {                     // o diario e as contas ficam para depois da tela andar
      mark('troca ' + (dir > 0 ? '▼' : '▲') + ' · ' + vidState()); watchMedia();
      noteVideoChange();
      eagerMedia(item);
    }, 0);
    clearTimeout(watchTimer);
    var tried = 0;
    (function watch() {
      if (!alive(item)) item = currentItem() || item;   // o TikTok remontou o artigo
      var v = $('video', item), el = now() - t0;
      if (v && (!alive(v) || v !== currentVideo() || searchEl || menuEl || (mode() !== 'feed' && mode() !== 'viewer'))) v = null;
      if (v && !v.paused && v.readyState >= 3) {
        if (v.muted && !userMuted) v.muted = false;
        lastMs.push(Math.round(el));
        if (lastMs.length > 20) lastMs.shift();
        return;
      }
      if (userPaused) return;
      if (el > 7000) { if (v && v.error) steerFailed(); toast('Este vídeo não carregou. Aperte ▼ para o próximo.', 3000); return; }
      if (v && v.error) { steerFailed(); return; }
      if (!v && el > 1500) return;                // post de fotos
      // so intervem se o TikTok nao iniciar sozinho
      if (v && v.paused && el > 200 && now() - tried > 400) { tried = now(); playIt(v); }   // no maximo um empurrao a cada 0,4 s
      watchTimer = setTimeout(watch, el < 1000 ? 50 : 300);
    })();
  }

  function slide(l, dir) {
    if (!l.animate || anim === 'off' || (anim === 'auto' && (autoOff || sys.lowRam))) return;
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
    wantUntil = 0;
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
    if (play) { if (!v.paused) return; userPaused = false; if (!userMuted) v.muted = false; playIt(v); hideToast(); showBar(0); }
    else { if (v.paused) return; userPaused = true; v.pause(); if (!ctlFull) toast('❚❚  Pausado', 900); showBar(-1); }
  }
  function seek(dir) {
    var it = currentItem(), v = currentVideo();
    if (v && isFinite(v.duration)) {
      seekAt = now();
      v.currentTime = Math.max(0, Math.min(v.duration - 0.3, v.currentTime + dir * SEEK_S));
      if (!ctlFull) { toast((dir > 0 ? '+' : '−') + SEEK_S + ' s', 700); showBar(2500); } else paintCtl();
    } else if (it) {                            // post de fotos
      var b = $(dir > 0 ? '[class*="RightArrow"]' : '[class*="LeftArrow"]', it);
      if (b) hit($('button', b) || b);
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
  var COMMENT = '[data-e2e="comment-icon"],[data-e2e="browse-comment-icon"]';
  var DESC = '[data-e2e="video-desc"],[data-e2e="browse-video-desc"]';
  var AUTHOR_NAME = '[data-e2e="video-author-uniqueid"],[data-e2e="browse-username"]';
  var LOGIN = '[data-e2e="top-login-button"]';
  function like() {
    var i = inCurrent(LIKE);
    if (!i) { toast('Curtir não disponível aqui'); return; }
    hit(i.closest('button,[role="button"]') || i);
    toast('♥', 700);
  }
  function openComments() {
    closeCtl();
    var c = inCurrent(COMMENT);
    if (!c) { toast('Este vídeo não tem comentários abertos'); return; }
    hit(c.closest('button,[role="button"]') || c);
    clearModal();
  }
  function openAuthor() {
    var it = inCurrent(AUTHOR);
    if (!it) { toast('Perfil não disponível aqui'); return; }
    hit($('a', it) || it.closest('a,button,[role="button"]') || it);
  }
  function toggleMute() {
    var v = currentVideo();
    if (!v) { toast('Nenhum vídeo ativo'); return; }
    v.muted = !v.muted;
    userMuted = v.muted;
  }
  var userMuted = false;
  var subsOn = load('subs', false);
  function subTracks(v) {
    var out = [];
    if (!v || !v.textTracks) return out;
    for (var i = 0; i < v.textTracks.length; i++) {
      var tr = v.textTracks[i];
      if (tr && (tr.kind === 'subtitles' || tr.kind === 'captions')) out.push(tr);
    }
    return out;
  }
  function applySubs(v) {
    var ts = subTracks(v);
    for (var i = 0; i < ts.length; i++) {
      try { ts[i].mode = subsOn ? 'showing' : 'hidden'; } catch (e) {}
    }
    return ts.length;
  }
  function subsLabel() {
    var ts = subTracks(currentVideo());
    if (!ts.length) return 'Legendas: indisponíveis';
    return 'Legendas: ' + (subsOn ? 'ligadas' : 'desligadas');
  }
  function toggleSubs() {
    var v = currentVideo(), ts = subTracks(v);
    if (!ts.length) { toast('Este vídeo não tem legendas'); return; }
    subsOn = !subsOn;
    save('subs', subsOn);
    applySubs(v);
  }
  function reload() { location.reload(); }
  function loggedOut() { return !!$(LOGIN); }
  function login() {
    var b = $(LOGIN);
    if (!b) { toast('Você já está na sua conta'); return; }
    // pagina inteira do QR code: carrega bem no Chromium da TV (o QR dentro da janelinha fica girando)
    location.href = 'https://www.tiktok.com/login/qrcode';
  }

  // ---------- qualidade adaptativa ----------
  // A lista de versoes de cada video (resolucao, fps, codec) passa por aqui antes do player.
  // Fica so a melhor que a TV ja mostrou aguentar; se perder quadros ou travar, desce um degrau.
  var LADDER = [2160, 1440, 1080, 720, 540];
  var QNAMES = { auto: 'automática', eco: 'economia (até 720p)', site: 'padrão do TikTok' };
  var quality = load('quality', 'auto'), cap = load('cap', 0), fails = load('fails', {}), hw = load('hw', 2160);
  var byId = {}, feedIds = [], adsCut = 0, adsSkipped = 0;
  var blockAds = load('blockAds', true);
  var records = [], cleanVideos = 0, steerOk = true, errors = 0, errLog = [], tunedLists = 0, tuneMs = 0;
  function noteErr(e, where) {
    errors++;
    var msg = e && e.message ? e.message : String(e || 'erro');
    errLog.push((where || '?') + ': ' + msg);
    if (errLog.length > 8) errLog.shift();
  }
  var perf = { v: null, total: 0, dropped: 0, time: 0, fps: 0, lost: 0, bad: 0, stalls: 0 }, seekAt = -9999;

  function supports(c) { try { return !!window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="' + c + '"'); } catch (e) { return false; } }
  var HEVC = supports('hvc1.1.6.L120.90') || supports('hev1.1.6.L120.90');
  var AV1 = supports('av01.0.04M.08');
  var safeCodec = load('safeCodec', TIZEN);
  function isAv1(b) { return /av0?1|bytevc2/i.test(b.CodecType || ''); }
  function isHevc(b) { return /265|hvc|hev|bytevc1/i.test(b.CodecType || ''); }
  function isH264(b) { return /264|avc/i.test(b.CodecType || '') || (!isHevc(b) && !isAv1(b)); }

  // Pergunta ao decodificador da TV ate onde ele vai com fluidez: 4K60, senao 1440p60, senao 1080p
  function probeCap() {
    cap = 2160;
    var tests = [[3840, 2160, 20000000, 'hvc1.1.6.L153.90', 'avc1.640033'], [2560, 1440, 12000000, 'hvc1.1.6.L150.90', 'avc1.640032']];
    function next(k) {
      var t = tests[k];
      if (!t) t = [0, 1080];
      if (t[0] === 0 || (TIZEN && window.innerHeight <= 1080)) { hw = 1080; cap = Math.min(cap, hw); save('hw', hw); save('cap', cap); retune(); return; }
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
  if (TIZEN && window.innerHeight <= 1080) { if (hw > 1080) hw = 1080; if (cap > 1080) cap = 1080; }
  function side(b) { return Math.min(b.PlayAddr.Width || 0, b.PlayAddr.Height || 0); }
  function sameList(a, b) { if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
  function setBr(rec, list) { if (!sameList(rec.v.bitrateInfo, list)) rec.v.bitrateInfo = list; }
  function apply(rec) {
    if (quality === 'site' || !steerOk) { setBr(rec, rec.all); return; }
    var ok = rec.all.filter(function (b) { return (HEVC || !isHevc(b)) && (AV1 || !isAv1(b)); });
    if (!ok.length) { setBr(rec, rec.all); return; }
    var lim = quality === 'eco' ? Math.min(720, cap) : cap;
    if (safeCodec) {
      var noAv1 = ok.filter(function (b) { return !isAv1(b); });
      if (noAv1.length) ok = noAv1;
      ok.sort(function (a, b) { return side(b) - side(a); });
      var fitS = ok.filter(function (b) { return side(b) <= lim; });
      if (!fitS.length) fitS = [ok[ok.length - 1]];
      var best = fitS.filter(function (b) { return side(b) === side(fitS[0]); });
      var h264 = best.filter(isH264);
      if (h264.length) best = h264;
      var fps30 = best.filter(function (b) { return (b.BitrateFPS || 30) <= 35; });
      if (fps30.length) best = fps30;
      setBr(rec, best);
      return;
    }
    ok.sort(function (a, b) { return side(b) - side(a) || (b.BitrateFPS || 0) - (a.BitrateFPS || 0); });
    var fit = ok.filter(function (b) { return side(b) <= lim; });
    if (!fit.length) fit = [ok[ok.length - 1]];
    setBr(rec, fit.filter(function (b) { return side(b) === side(fit[0]); }));
  }
  // force: so quando o usuario muda a qualidade ou o TikTok recusou a escolha
  function retune(force) {
    var mounted = {}, l = !force && getList();
    if (l) getItems(l).forEach(function (a) { var id = itemIdOf(a); if (id) mounted[id] = 1; });
    records.forEach(function (r) { if (force || !mounted[r.id]) { try { apply(r); } catch (e) { noteErr(e, 'retune'); } } });
  }
  function tuneItem(it) {
    var v = it.video, all = v.bitrateInfo;
    if (!all || !all.length || all.length < 2 || v.__ttf) return false;
    if (!all.every(function (b) { return b && b.PlayAddr && side(b) > 0; })) return false;
    Object.defineProperty(v, '__ttf', { value: 1 });
    var rec = { v: v, all: all, id: String(it.id || '') };
    apply(rec);
    records.push(rec);
    if (rec.id) { byId[rec.id] = rec; feedIds.push(rec.id); if (feedIds.length > 120) { var gone = feedIds.splice(0, feedIds.length - 120); gone.forEach(function (g) { if (feedIds.indexOf(g) < 0) delete byId[g]; }); } }
    if (records.length > 60) records.splice(0, records.length - 60);   // so os proximos importam: os antigos so ocupavam memoria
    if (preconnectCount < 10) {                 // a lista chega antes do video: a conexao ja fica pronta quando ele tocar
      var pick = (v.bitrateInfo && v.bitrateInfo[0]) || all[0], ul = pick && pick.PlayAddr && pick.PlayAddr.UrlList;
      if (ul && ul[0]) preconnect(ul[0]);
      if (typeof v.cover === 'string') preconnect(v.cover);
    }
    return true;
  }
  // Procura videos em qualquer formato de resposta (feed, busca, perfil, dados da pagina),
  // com limite de profundidade e de nos para nao pesar em respostas grandes
  function isAdItem(o) { return o.isAd === true || o.is_ad === true; }
  function tuneList(j) {
    var budget = 4000, hit = 0, t0 = now();
    (function walk(o, d) {
      if (!o || typeof o !== 'object' || --budget < 0) return;
      if (o.video && typeof o.video === 'object' && o.video.bitrateInfo) { if (quality !== 'site' && tuneItem(o)) hit++; return; }
      if (d <= 0) return;
      if (o.length !== undefined && typeof o.length === 'number') {
        for (var i = 0; i < o.length && budget > 0; i++) {
          var c0 = o[i];
          if (blockAds && c0 && typeof c0 === 'object' && c0.video && c0.author && isAdItem(c0) && Array.isArray(o)) { o.splice(i, 1); i--; adsCut++; continue; }
          walk(c0, d - 1);
        }
        return;
      }
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) { var c = o[k]; if (c && typeof c === 'object') walk(c, d - 1); }
    })(j, 6);
    if (hit) tunedLists++;
    tuneMs += now() - t0;
  }
  // As listas chegam por fetch().json(), por XHR ou embutidas na pagina: cobre os tres caminhos
  if (window.Response && Response.prototype.json) {
    var origJson = Response.prototype.json;
    Response.prototype.json = function () {
      var u = this && this.url || '';
      var p = origJson.apply(this, arguments);
      if ((quality === 'site' && !blockAds) || !/item_list|recommend|preload|search|item\/detail|related|explore/.test(u)) return p;
      return p.then(function (j) { try { tuneList(j); } catch (e) { noteErr(e, 'fetch.json'); } return j; });
    };
  }
  var origParse = JSON.parse;
  JSON.parse = function (s) {
    var j = origParse.apply(this, arguments);
    if ((quality !== 'site' || blockAds) && typeof s === 'string' && s.length > 2000 && s.indexOf('bitrateInfo') >= 0) { try { tuneList(j); } catch (e) { noteErr(e, 'JSON.parse'); } }
    return j;
  };
  function steerFailed() { if (steerOk) { steerOk = false; retune(true); } }   // na duvida, devolve o controle ao TikTok

  function lower(level, onlyNow) {
    if (level) level = LADDER.reduce(function (p, x) { return Math.abs(x - level) < Math.abs(p - level) ? x : p; }, LADDER[0]);
    var from = Math.min(cap, level || cap), next = LADDER.filter(function (x) { return x < from; })[0];
    perf.bad = 0; perf.stalls = 0; cleanVideos = 0;
    if (!next || quality === 'site' || perf.lowered) return;
    perf.lowered = true;                       // no maximo um degrau por video: a troca so vale para os proximos
    cap = next;
    if (!onlyNow) { fails[from] = (fails[from] || 0) + 1; save('cap', cap); save('fails', fails); }
    retune();
  }
  function noteVideoChange() {
    purgeRefs();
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
  // memoria do navegador: perto do limite a TV congela; recarrega na proxima troca de video, antes de travar
  var memHigh = false;
  function memInfo() {
    var m = performance.memory;
    return m && m.jsHeapSizeLimit ? { used: m.usedJSHeapSize / 1048576, lim: m.jsHeapSizeLimit / 1048576 } : null;
  }
  var memMarkAt = 0;
  function sample() {
    initSysInfo();
    readSysMem();
    if ((perfEl || diagEl) && window.tizen && window.tizen.systeminfo && typeof window.tizen.systeminfo.getPropertyValue === 'function') {
      try {
        window.tizen.systeminfo.getPropertyValue('CPU', function (c) { if (c && typeof c.load === 'number') sys.cpu = Math.round(c.load * 100); }, function () {});
      } catch (eCpu) {}
    }
    var mi = memInfo();
    if (now() - memMarkAt > 15000) {
      memMarkAt = now();
      var cv0 = currentVideo(), ah = 0;
      if (cv0) { var bb = cv0.buffered; for (var q = 0; q < bb.length; q++) if (bb.start(q) <= cv0.currentTime + 0.5 && bb.end(q) > cv0.currentTime) ah = bb.end(q) - cv0.currentTime; }
      mark('adiantado ' + Math.round(ah) + ' s · segurados ' + capN + (sys.availMB >= 0 ? ' · RAM ' + sys.availMB + '/' + sys.totalMB + ' MB' : '') + ' · ' + vidState());
    }
    var lowLim = sys.totalMB > 0 && sys.totalMB <= 1700 ? 140 : 220;
    if (sys.availMB >= 0 && sys.availMB < lowLim && !memHigh) {
      memHigh = true;
      noteErr('RAM livre ' + sys.availMB + ' de ' + sys.totalMB + ' MB', 'mem');
      mark('RAM da TV baixa: ' + sys.availMB + '/' + sys.totalMB + ' MB');
      pauseGhosts();
    }
    if (mi && (mi.used > mi.lim * 0.8 || mi.used > 600) && !memHigh) { memHigh = true; noteErr('memória ' + Math.round(mi.used) + ' de ' + Math.round(mi.lim) + ' MB', 'mem'); }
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
    if (++perf.stalls >= 2) lower(Math.min(v.videoWidth, v.videoHeight), true);   // rede: vale so ate fechar o app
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
    var infoSum = infoMs.reduce(function (a, b) { return a + b; }, 0);
    perfEl.textContent = 'TikTizen ' + VERSION +
      '\nVídeo: ' + (v && v.videoWidth ? v.videoWidth + '×' + v.videoHeight + ' a ' + (perf.fps || '…') + ' fps' : '–') +
      '\nQuadros perdidos: ' + perf.lost + '%   Travadas: ' + perf.stalls +
      '\nQualidade: ' + QNAMES[quality] + (quality === 'site' ? '' : ', limite ' + cap + 'p') + (steerOk ? '' : ' (desligada por erro)') +
      '\nH.265 na TV: ' + (HEVC ? 'sim' : 'não') + '   Codec seguro: ' + (safeCodec ? 'sim' : 'não') +
      '\nTroca média: ' + (lastMs.length ? Math.round(sum / lastMs.length) + ' ms' : '–') +
      '\nInfo do vídeo (curtir/autor): ' + (infoMs.length ? Math.round(infoSum / infoMs.length) + ' ms' : '–') + ' (últimos ' + infoMs.length + ')' +
      '\nAnimação: ' + (anim === 'off' || (anim === 'auto' && (autoOff || sys.lowRam)) ? 'desligada' : 'ligada') + '   Erros: ' + errors +
      '\nListas ajustadas: ' + tunedLists + '   Vídeos: ' + records.length +
      '\nPágina: ' + health() +
      '\nAbertura: script ' + ms(T.s) + ' · menu ' + ms(T.n) + ' · lista ' + ms(T.l) + ' · vídeo ' + ms(T.v) +
      '\nAjuste de qualidade: ' + Math.round(tuneMs) + ' ms no total' +
      '\nMódulo: ' + (workN ? (workSum / workN).toFixed(1) : '–') + ' ms por ciclo (máx ' + Math.round(workMax) + ')   Pausas retomadas: ' + resumes +
      (sys.totalMB > 0 || sys.availMB >= 0 ? '\nRAM da TV: ' + (sys.availMB >= 0 ? sys.availMB : '?') + ' de ' + (sys.totalMB || '?') + ' MB livre' + (sys.cpu >= 0 ? '   CPU: ' + sys.cpu + '%' : '') + (sys.model ? '   Modelo: ' + sys.model : '') : '') +
      (memInfo() ? '\nJS (aprox.): ' + Math.round(memInfo().used) + ' de ' + Math.round(memInfo().lim) + ' MB   Vídeo guardado: ' + (oneVideo ? heldN : 'desligado') : '') +
      '\nNavegador: Chromium ' + chromeVer() + tizenVer();
  }
  // a TV nao escreve "Chrome/": o UA do Tizen e "... (KHTML, like Gecko) 94.0.4606.31/7.0 TV Safari/537.36"
  function chromeVer() {
    var u = navigator.userAgent;
    return (/Chrom(?:e|ium)\/(\d+)/.exec(u) || /Gecko\) (\d+)\.\d+\.\d+\.\d+\//.exec(u) || [])[1] || '?';
  }
  function tizenVer() { var m = /Tizen ([\d.]+)/.exec(navigator.userAgent); return m ? ' (Tizen ' + m[1] + ')' : ''; }
  // o que o modulo encontra na pagina agora: se o TikTok mudar o site, aparece aqui com ✗
  function ms(t) { return t ? Math.round(t) + ' ms' : '–'; }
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

  // ---------- diagnostico e leitor de descricao ----------
  var diagEl = null;
  function openDiag() {
    if (!document.body) return;
    closeDiag();
    closeCtl();
    hideToast();
    diagEl = document.createElement('div');
    diagEl.id = 'ttf-diag';
    document.body.appendChild(diagEl);
    paintDiag();
  }
  function closeDiag() {
    if (diagEl) { if (diagEl.parentNode) diagEl.parentNode.removeChild(diagEl); diagEl = null; }
  }
  function diagKey(name) {
    if (name === 'up' || name === 'down') {
      if (diagEl) diagEl.scrollTop += (name === 'down' ? 1 : -1) * Math.round(diagEl.clientHeight * 0.6);
    } else if (name === 'back' || name === 'ok' || name === 'info') {
      closeDiag();
    }
  }
  function paintDiag() {
    if (!diagEl) return;
    var dt = diagText();
    if (diagEl.textContent !== dt) diagEl.textContent = dt;
  }
  function diagText() {
    function ok(x) { return x ? '✓' : '✗'; }
    var ch = chromeVer() + tizenVer();
    var md = mode();
    var l = getList(), items = l ? getItems(l) : [];
    var navLines = [];
    for (var i = 0; i < NAV.length; i++) {
      if (NAV[i][2]) navLines.push('  ' + ok($('[data-e2e="' + NAV[i][2] + '"]')) + ' ' + NAV[i][2]);
    }
    var sum = lastMs.reduce(function (a, b) { return a + b; }, 0);
    var infoSum = infoMs.reduce(function (a, b) { return a + b; }, 0);
    var lines = [
      'TikTizen ' + VERSION + '  ·  Diagnóstico  (▲▼ rolar · OK/Voltar/Vermelho fechar)',
      'Chrome: ' + ch + '  ·  Tela: ' + window.innerWidth + '×' + window.innerHeight + (sys.model ? '  ·  Modelo: ' + sys.model : ''),
      'Caminho: ' + location.pathname + '  ·  Modo: ' + md + '  ·  Modal: ' + (modalKind || '–'),
      '',
      'Seletores principais:',
      '  ' + ok(document.getElementById('column-list-container')) + ' #column-list-container',
      '  ' + ok(items.length) + ' artigos (' + items.length + ')',
      '  ' + ok(currentVideo()) + ' <video> atual',
      '  ' + ok(inCurrent(LIKE)) + ' LIKE (curtir)',
      '  ' + ok(inCurrent(AUTHOR)) + ' AUTHOR (avatar)',
      '  ' + ok(inCurrent(COMMENT)) + ' comentários',
      '  ' + ok(inCurrent(DESC)) + ' descrição',
      '  ' + ok($(LOGIN)) + ' botão entrar',
      '  ' + ok($('[data-e2e="feed-navigation-next"],[data-e2e="arrow-down"]')) + ' feed-navigation-next',
      '  ' + ok($('[data-e2e="feed-navigation-prev"],[data-e2e="arrow-up"]')) + ' feed-navigation-prev',
      '  ' + ok($('[data-e2e="browse-close"]')) + ' browse-close',
      'Links do menu lateral (NAV):'
    ].concat(navLines).concat([
      '',
      'Tempos:',
      '  Info do vídeo: ' + (infoMs.length ? Math.round(infoSum / infoMs.length) + ' ms [' + infoMs.join(', ') + ']' : '–'),
      '  Troca média: ' + (lastMs.length ? Math.round(sum / lastMs.length) + ' ms (' + lastMs.length + ' trocas)' : '–'),
      '  Ajuste de qualidade (tuneMs): ' + Math.round(tuneMs) + ' ms',
      '',
      'Anúncios: ' + (blockAds ? adsCut + ' tirados da lista, ' + adsSkipped + ' pulados na tela' : 'bloqueio desligado'),
      'Canto de cima (textos escondidos): ' + (cornerHid.length ? cornerHid.join(' · ') : 'nenhum') + (cornerRules.length ? '  ·  regras: ' + cornerRules.join(', ') : ''),
      'Erros (' + errors + '):' + (errLog.length ? '\n  ' + errLog.join('\n  ') : ' nenhum')
    ]).concat(prevTrail && prevTrail.length ? ['', 'A sessão anterior fechou sozinha. Últimas ações antes disso:'].concat(prevTrail.slice(-15).map(function (x) { return '  ' + x; })) : [])
      .concat(['', 'Agora: JS ~' + heapMB() + ' MB (aprox.)' + (sys.availMB >= 0 || sys.totalMB ? ' · RAM TV ' + (sys.availMB >= 0 ? sys.availMB : '?') + '/' + (sys.totalMB || '?') + ' MB' : '') + ' · codec seguro ' + (safeCodec ? 'sim' : 'não') + ' · ' + vidState() + ' · vídeo guardado ' + (oneVideo ? heldN : 'desligado') + ' · buffer ' + (bufCap ? 'limitado (' + capN + ' esperas)' : 'livre')]);
    return lines.join('\n');
  }
  // leitura para o simulador de TV (e2e/): estado em texto, sem efeito na pagina
  window.__ttf = { version: VERSION, diag: function () { try { return diagText(); } catch (e) { return 'erro: ' + e.message; } },
    state: function () { return { mode: mode(), modal: (modal(), modalKind), focus: focusEl ? (focusEl.textContent || focusEl.tagName).slice(0, 40) : '', focusHref: focusEl && focusEl.getAttribute ? focusEl.getAttribute('href') || '' : '',
      targets: (function () { var m = modal(); return m ? modalTargets(m).map(function (e) { return (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30); }) : []; })(),
      nav: navOpen(), menu: !!menuEl, ctl: ctlFull, dlg: !!dlgEl, search: !!searchEl, errors: errors, errLog: errLog.slice(), lastMs: lastMs.slice(), infoMs: infoMs.slice(), resumes: resumes, focusFixes: focusFixes, backFixes: backFixes, adsCut: adsCut, adsSkipped: adsSkipped, feedIds: feedIds.length, held: heldN, cap: capN, capQ: capQ.length, trail: trail.slice(-6), oneVideo: oneVideo, spaWay: spaWay, load: !!loadEl && loadEl.style.display === 'block', memHigh: memHigh, safeCodec: safeCodec, sysMem: sys.totalMB ? sys.availMB + '/' + sys.totalMB : '', tvModel: sys.model, workAvg: workN ? workSum / workN : 0, workMax: workMax, workParts: (function () { var o = {}; for (var k in parts) o[k] = Math.round(parts[k]); return o; })(), T: T }; } };

  var readEl = null, readBox = null;
  function openRead() {
    if (!document.body) return;
    var d = inCurrent(DESC);
    var txt = d ? String(d.textContent || '').replace(/\s+/g, ' ').trim() : '';
    var a = inCurrent(AUTHOR_NAME);
    var au = a ? String(a.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (!txt) { toast('Este vídeo não tem descrição'); return; }
    closeRead();
    closeCtl();
    hideToast();
    readEl = document.createElement('div');
    readEl.id = 'ttf-read';
    readBox = document.createElement('div');
    readBox.className = 'bx';
    if (au) {
      var h = document.createElement('h2');
      h.textContent = au;
      readBox.appendChild(h);
    }
    var p = document.createElement('div');
    p.textContent = txt;
    readBox.appendChild(p);
    readEl.appendChild(readBox);
    document.body.appendChild(readEl);
  }
  function closeRead() {
    if (readEl) { if (readEl.parentNode) readEl.parentNode.removeChild(readEl); readEl = null; readBox = null; }
  }
  function readKey(name) {
    if (name === 'up' || name === 'down') {
      if (readBox) readBox.scrollTop += (name === 'down' ? 1 : -1) * Math.round(readBox.clientHeight * 0.7);
    } else if (name === 'back' || name === 'ok') {
      closeRead();
    }
  }

  // ---------- menu (segurar OK) ----------
  var menuEl = null, menuPos = 0;
  // [rotulo (texto ou funcao), acao, continua aberto depois da acao]
  function animName() { return anim === 'auto' ? 'automática (' + (autoOff || sys.lowRam ? 'desligada' : 'ligada') + ')' : anim === 'on' ? 'ligada' : 'desligada'; }
  var MENU = [
    ['♥  Curtir', like],
    ['Ver perfil do autor', openAuthor],
    ['Ler descrição', openRead],
    ['Voltar 5 s', function () { seek(-1); }],
    [subsLabel, toggleSubs, 1],
    [function () { return 'Tema: ' + (theme === 'dark' ? 'escuro' : 'do TikTok'); }, function () {
      theme = theme === 'dark' ? 'site' : 'dark'; save('theme', theme);
      if (theme === 'dark') { applyTheme(); toast('Tema escuro'); }
      else {
        try { var c = '; path=/; domain=.tiktok.com; max-age=0'; document.cookie = 'tiktok_webapp_theme=x' + c; document.cookie = 'tiktok_webapp_theme_source=x' + c; } catch (e) {}
        toast('Tema do TikTok: vale ao recarregar', 2500);
      }
    }],
    [function () { return 'Rolagem automática: ' + (autoNext ? 'ligada' : 'desligada'); }, function () {
      toggleAuto();
    }, 1],
    [function () { return 'Um vídeo por vez: ' + (oneVideo ? 'ligado' : 'desligado'); }, function () {
      oneVideo = !oneVideo; save('oneVideo2', oneVideo);
      if (oneVideo) installHold();
      if (!oneVideo) { var vs = $$('video'); for (var i = 0; i < vs.length; i++) release(vs[i]); }
      toast(oneVideo ? 'O próximo vídeo só carrega quando entrar na tela' : 'O TikTok volta a deixar o próximo vídeo pronto', 3000);
    }, 1],
    [function () { return 'Bloquear anúncios: ' + (blockAds ? 'ligado' : 'desligado'); }, function () {
      blockAds = !blockAds; save('blockAds', blockAds);
      toast(blockAds ? 'Anúncios do feed somem a partir dos próximos vídeos' : 'Anúncios voltam a aparecer', 3000);
    }, 1],
    [function () { return 'Limitar buffer do vídeo: ' + (load('bufCap2', false) ? 'ligado' : 'desligado'); }, function () {
      var on = !load('bufCap2', false); save('bufCap2', on);
      toast('Vale na próxima vez que abrir o app', 3000);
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
    [function () { return 'Codec seguro (H.264 30p): ' + (safeCodec ? 'ligado' : 'desligado'); }, function () {
      safeCodec = !safeCodec; save('safeCodec', safeCodec);
      retune(true);
      toast(safeCodec ? 'Preferindo H.264 até 30 fps (menos conflito na TV)' : 'Qualquer codec e fps suportados pela TV', 3000);
    }, 1],
    [function () { return 'Barra no vídeo: ' + (feedRail ? 'visível' : 'escondida'); }, function () {
      feedRail = !feedRail; save('feedRail', feedRail); rootAttrs(); realign();
    }, 1],
    [function () { return 'Desempenho: ' + (perfEl ? 'aberto' : 'fechado'); }, info],
    ['Diagnóstico', openDiag],
    ['Recarregar página', reload]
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
  function closeMenu() { if (menuEl) { if (menuEl.parentNode) menuEl.parentNode.removeChild(menuEl); menuEl = null; } }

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
  function rootAttrs(md) {
    var r = document.documentElement, a = { 'data-ttf': md || mode(), 'data-rail': rail, 'data-feedrail': feedRail ? '1' : '0' };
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
      if (c === 'lm') vb[2] = String(Math.round(vb[3] * 0.7));
      g.setAttribute('viewBox', vb.join(' '));
      g.setAttribute('fill', '#fff');
      Array.prototype.forEach.call(g.querySelectorAll('[fill]'), function (e) {
        if (/^(#000|#000000|black|#161823|#121212|currentColor)$/i.test(e.getAttribute('fill'))) e.setAttribute('fill', '#fff');
      });
      navEl.firstChild.appendChild(g);
    });
    logoDone = true;
  }
  // O TikTok segue o tema da TV (claro na maioria): na TV o escuro cansa menos e combina com a barra
  var theme = load('theme', 'dark'), themeCookie = false;
  function applyTheme() {
    if (theme !== 'dark') return;
    var r = document.documentElement;
    if (!r) return;
    if (r.getAttribute('data-theme') !== 'dark') r.setAttribute('data-theme', 'dark');
    if (r.getAttribute('data-tux-color-scheme') !== 'dark') r.setAttribute('data-tux-color-scheme', 'dark');
    if (!themeCookie) {                           // proxima abertura ja vem escura do servidor
      themeCookie = true;
      try {
        var c = '; path=/; domain=.tiktok.com; max-age=31536000';
        if (!/tiktok_webapp_theme=dark/.test(document.cookie)) {
          document.cookie = 'tiktok_webapp_theme=dark' + c; document.cookie = 'tiktok_webapp_theme_source=manual' + c;
          if (COLD && !isReady && !load('themeReload', false) && /tiktok_webapp_theme=dark/.test(document.cookie)) { save('themeReload', true); location.reload(); }
        }
      } catch (e) { /* sem cookie */ }
    }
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
  function openNav() { buildNav(); if (!navEl) return; hideToast(); closeCtl(); navPos = navCurrent(); if (navPos < 0) navPos = navIndex('foryou'); navEl.className = 'open'; paintNav(); }
  function closeNav() { if (navEl) navEl.className = ''; }
  function navGo() {
    var n = NAV[navPos];
    if (n[0] === 'rail') { rail = rail === 'full' ? 'mini' : 'full'; save('rail', rail); closeNav(); rootAttrs(); paintNav(); realign(); return; }
    closeNav();
    setFocus(null);
    if (n[0] === 'search') { closeNav(); setFocus(null); openSearch(); return; }   // a barra aberta (260 px) ficava por cima do teclado
    if (n[0] === 'login') { login(); return; }
    if (n[4] && loggedOut()) { toast('Entre na sua conta para ver ' + n[1], 3500); login(); return; }
    var a = $('[data-e2e="' + n[2] + '"]');
    if (a) a.click();
    else if (n[3]) location.href = 'https://www.tiktok.com' + n[3];
    else toast('Perfil ainda carregando…');
  }
  function realign() {                          // mantem o video atual encaixado ao mudar a largura
    var l = getList(), it = currentItem();
    if (l && it) { wantUntil = 0; requestAnimationFrame(function () { l.scrollTop += delta(it, l); }); }
  }

  // ---------- pesquisa ----------
  // Teclado na tela, como nos apps de TV: nao depende do teclado do sistema (que ainda abre pelo campo de texto)
  var KB_ROWS = ['abcdefg', 'hijklmn', 'opqrstu', 'vwxyzç-', '1234567', '890áéóã'];
  var KB = KB_ROWS.map(function (r) { return r.split('').map(function (c, i) { return { t: c, v: c, c: i, s: 1 }; }); });
  KB.push([{ t: 'Espaço', v: ' ', c: 0, s: 3 }, { t: '⌫ Apagar', v: '\b', c: 3, s: 2 }, { t: 'Buscar', v: '\n', c: 5, s: 2 }]);
  var searchEl = null, searchInput = null, recent = load('recent', []);
  var sZone = 'kb', sRow = 0, sCol = 0, sRc = 0, kbEls = [], rcEls = [];
  function keyAt(row, col) {
    var r = KB[row];
    for (var i = 0; i < r.length; i++) if (col >= r[i].c && col < r[i].c + r[i].s) return r[i];
    return r[r.length - 1];
  }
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
    var kb = document.createElement('div');
    kb.className = 'kb';
    kbEls = [];
    KB.forEach(function (row) {
      row.forEach(function (k) {
        var d = document.createElement('div');
        d.className = 'k';
        d.style.width = (k.s * 110 - 16) + 'px';
        d.textContent = k.t;
        k.el = d;
        kbEls.push(d);
        kb.appendChild(d);
      });
    });
    bx.appendChild(kb);
    var rc = document.createElement('div');
    rc.className = 'rc';
    rcEls = [];
    if (recent.length) { var h = document.createElement('p'); h.textContent = 'Pesquisas recentes'; rc.appendChild(h); }
    recent.forEach(function (q) { var d = document.createElement('div'); d.className = 'r'; d.textContent = q; rc.appendChild(d); rcEls.push(d); });
    bx.appendChild(rc);
    searchEl.appendChild(bx);
    document.body.appendChild(searchEl);
    sZone = 'kb'; sRow = 0; sCol = 0; sRc = 0;
    paintSearch();
  }
  function paintSearch() {
    if (!searchEl) return;
    searchInput.className = sZone === 'input' ? 'on' : '';
    var cur = sZone === 'kb' ? keyAt(sRow, sCol) : null;
    KB.forEach(function (row) { row.forEach(function (k) { var c = 'k' + (k === cur ? ' on' : ''); if (k.el.className !== c) k.el.className = c; }); });
    rcEls.forEach(function (d, i) { d.className = 'r' + (sZone === 'rc' && i === sRc ? ' on' : ''); });
  }
  function closeSearch(resume) {
    if (!searchEl) return;
    searchInput.blur();
    if (searchEl.parentNode) searchEl.parentNode.removeChild(searchEl);
    searchEl = null;
    if (resume && mode() === 'feed') { var v = currentVideo(); if (v) playIt(v); }
  }
  var played = [];
  function playIt(v) {
    if (played.indexOf(v) < 0) { played.push(v); if (played.length > 6) played.shift(); }
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function purgeVideo(v) {
    if (!v || alive(v)) return;
    try { v.pause(); } catch (e) {}
    try { v.removeAttribute('src'); if (typeof v.load === 'function') v.load(); } catch (e2) {}
  }
  function purgeRefs() {
    if (lastDurV && !alive(lastDurV)) lastDurV = null;
    if (loopV && !alive(loopV)) loopV = null;
    if (resumeV && !alive(resumeV)) resumeV = null;
    if (lastMuteV && !alive(lastMuteV)) lastMuteV = null;
    if (lastInfoVideo && !alive(lastInfoVideo)) lastInfoVideo = null;
    if (perf.v && !alive(perf.v)) perf.v = null;
    if (hiddenPaused && !alive(hiddenPaused)) hiddenPaused = null;
  }
  function pauseGhosts() {
    for (var i = played.length - 1; i >= 0; i--) {
      var x = played[i];
      if (alive(x)) continue;
      var had = !x.paused || !!x.getAttribute('src');
      purgeVideo(x);
      if (had) mark('vídeo fora da página liberado');
      played.splice(i, 1);
    }
    purgeRefs();
  }
  function runSearch(q) {
    q = String(q || '').replace(/\s+/g, ' ').trim();
    if (!q) { toast('Digite o que quer pesquisar'); return; }
    recent = [q].concat(recent.filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 6);
    save('recent', recent);
    closeSearch(false);
    spaGo('/search?q=' + encodeURIComponent(q), q);
  }
  // Troca de tela sem recarregar o TikTok (sem a tela de abertura e sem baixar o site de novo):
  // 1) a caixa de busca do proprio TikTok, 2) o roteador dele via historico, 3) carregar a pagina
  var spaWay = '';
  function spaGo(path, q) {
    var before = location.pathname + location.search;
    function arrived() { return location.pathname + location.search !== before && /^\/search/.test(location.pathname) === /^\/search/.test(path); }
    function rendered() { return !!$('[role="tab"]') || !!$('[data-e2e*="search"] a[href*="/video/"],[data-e2e*="search-"] img'); }
    if (q) {
      var inp = $('input[data-e2e="search-user-input"]') || $('form[data-e2e="search-box"] input') || $('input[type="search"]');
      if (inp) {
        try {
          var set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          set.call(inp, q);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          var f = inp.closest('form');
          if (f && f.requestSubmit) f.requestSubmit();
          else if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        } catch (e) { noteErr(e, 'busca'); }
      }
    }
    setTimeout(function () {
      if (arrived()) { spaWay = 'caixa'; return; }
      try {
        history.pushState(history.state, '', path);
        var ev;
        try { ev = new PopStateEvent('popstate', { state: history.state }); } catch (e1) { ev = document.createEvent('Event'); ev.initEvent('popstate', true, true); }
        window.dispatchEvent(ev);
      } catch (e) { location.href = 'https://www.tiktok.com' + path; return; }
      setTimeout(function () {
        if (rendered() && mode() === 'grid') { spaWay = 'historico'; return; }
        spaWay = 'recarregar';
        location.href = 'https://www.tiktok.com' + path;
      }, 2500);
    }, q ? 900 : 0);
  }
  function typeKey(v) {
    if (v === '\n') { runSearch(searchInput.value); return; }
    if (v === '\b') searchInput.value = searchInput.value.slice(0, -1);
    else searchInput.value += v;
  }
  function searchKey(name) {
    if (name === 'back') { closeSearch(true); return; }
    if (sZone === 'input') {
      if (name === 'down') { searchInput.blur(); sZone = 'kb'; sRow = 0; }
      else if (name === 'right' && rcEls.length) { searchInput.blur(); sZone = 'rc'; sRc = 0; }
      else if (name === 'ok') searchInput.focus();            // teclado da TV
    } else if (sZone === 'rc') {
      if (name === 'up') { if (sRc > 0) sRc--; else sZone = 'input'; }
      else if (name === 'down') sRc = Math.min(rcEls.length - 1, sRc + 1);
      else if (name === 'left') { sZone = 'kb'; sCol = 6; sRow = Math.min(sRow, KB.length - 1); }
      else if (name === 'ok') { runSearch(recent[sRc]); return; }
    } else {
      var k = keyAt(sRow, sCol);
      if (name === 'up') { if (sRow > 0) sRow--; else sZone = 'input'; }
      else if (name === 'down') sRow = Math.min(KB.length - 1, sRow + 1);
      else if (name === 'left') { if (k.c > 0) sCol = k.c - 1; }
      else if (name === 'right') { if (k.c + k.s < 7) sCol = k.c + k.s; else if (rcEls.length) { sZone = 'rc'; sRc = Math.min(sRc, rcEls.length - 1); } }
      else if (name === 'ok') typeKey(k.v);
      if (sZone === 'kb') sCol = keyAt(sRow, sCol).c;
    }
    paintSearch();
  }

  // ---------- foco (login e grades) ----------
  var focusEl = null, ringEl = null;
  function placeRing() {
    if (!ringEl) return;
    if (!focusEl || navOpen() || !alive(focusEl) || !shown(focusEl)) { ringEl.style.display = 'none'; return; }
    var r = focusEl.getBoundingClientRect(), st = ringEl.style;
    st.left = r.left - 6 + 'px'; st.top = r.top - 6 + 'px';
    st.width = r.width + 12 + 'px'; st.height = r.height + 12 + 'px';
    st.display = 'block';
  }
  function setFocus(el) {
    focusEl = el;
    if (!ringEl && el) { ringEl = document.createElement('div'); ringEl.id = 'ttf-ring'; }
    if (ringEl && !ringEl.parentNode && document.body) document.body.appendChild(ringEl);
    if (el) {                                   // mantem o item focado numa faixa fixa da tela
      var r = el.getBoundingClientRect(), vh = window.innerHeight;
      if (r.top < vh * 0.12 || r.bottom > vh * 0.88) el.scrollIntoView({ block: r.height > vh * 0.7 ? 'start' : 'center' });
    }
    placeRing();
  }
  var gridCache = null, gridAt = 0;
  // logo depois de uma troca, se algo (o TikTok) levar a lista para outro video, volta para o escolhido
  var relQueued = false, wantItem = null, wantUntil = 0, backFixes = 0;
  window.addEventListener('scroll', function (e) {
    var t = e.target;
    if (wantUntil && t && t.id === 'column-list-container') {
      if (now() > wantUntil || !alive(wantItem)) wantUntil = 0;
      else { curKey = ''; var ci = currentItem(); if (ci && ci !== wantItem) { var dd = delta(wantItem, t); if (Math.abs(dd) > t.clientHeight / 2) { t.scrollTop += dd; curKey = ''; backFixes++; mark('rolagem de volta bloqueada'); } } }
    }
    if (focusEl) placeRing();
    if (heldN && !relQueued) { relQueued = true; requestAnimationFrame(function () { relQueued = false; releaseCurrent(); }); }
  }, true);   // a lista vale por um instante mesmo rolando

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

  // lista de alvos guardada por um instante: varias setas seguidas nao medem a pagina inteira de novo
  function gridTargets() {
    if (gridCache && now() - gridAt < 1200) return gridCache;
    var vh = window.innerHeight, root = $('main') || document;
    var all = $$('a[href],button,[role="tab"],[role="button"]', root);
    if (all.length < 3 && root !== document) all = $$('a[href],button,[role="tab"],[role="button"]');
    gridCache = all.filter(function (e) {
      var r = e.getBoundingClientRect();
      if (r.width < 24 || r.height < 18 || r.bottom < -vh * 1.5 || r.top > vh * 2.5) return false;
      return !e.disabled && !e.closest('[class*="SideNav"],#ttf-nav,#ttf-ctl');
    });
    gridAt = now();
    return gridCache;
  }
  function firstTile(l) {
    return l.filter(function (e) {
      var r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight + 200 && /\/(video|photo)\/|\/@/.test(e.getAttribute('href') || '');
    })[0];
  }
  var gridMoved = false;
  function gridKey(name) {
    gridMoved = true;
    var l = gridTargets();
    if (name === 'ok') { if (focusEl) hit(focusEl); return; }
    if (!focusEl || !alive(focusEl)) {
      if (name === 'left') { openNav(); return; }
      var first = firstTile(l) || l[0];
      if (first) setFocus(first);
      return;
    }
    var t = spatial(l, name);
    if (t) setFocus(t);
    else if (name === 'left') openNav();
    else if (name === 'down' || name === 'up') { gridCache = null; window.scrollBy(0, (name === 'down' ? 1 : -1) * window.innerHeight * 0.6); placeRing(); }
  }

  // ---------- modais e login ----------
  var OUR_UI = '#ttf-nav,#ttf-menu,#ttf-search,#ttf-ctl,#ttf-dlg,#ttf-perf,#ttf-diag,#ttf-read';
  var CAPTCHA_SEL = '#captcha-verify-container,#captcha-verify-container-main-page,[class*="captcha-verify-container"],#captcha_container,.captcha_verify_container,[class*="captcha_verify"],[class*="secsdk-captcha"],[id*="captcha"][class*="container"]';
  var LOGIN_SEL = '#loginModalContentContainer,[data-e2e="login-modal"]';
  var GENERIC_SEL = '[role="dialog"],[aria-modal="true"],.TUXModal,[class*="TUXModal"],[class*="DivModalContainer"],[data-e2e="share-modal"],[data-e2e="follow-info-popup"]';
  var COMMENT_SEL = '[class*="DivCommentListContainer"],[data-e2e="comment-list"]';
  var MODAL_TARGETS = 'input,textarea,select,button,a[href],[role="button"],[role="combobox"],[role="option"],[role="menuitem"],[role="checkbox"],[role="radio"],[role="tab"],[data-e2e="channel-item"],[data-e2e="interest-card"],[data-e2e="bottom-sign-up"],[class*="DivSelectLabel"],[tabindex="0"]';
  var MODAL_CLOSE = '[data-e2e="modal-close-inner-button"],[data-e2e*="modal-close"],[data-e2e="browse-close"],[data-e2e*="close"],[aria-label="Fechar"],[aria-label="Close"],[aria-label*="echar"],[aria-label*="lose"],[class*="DivCloseWrapper"],[class*="CloseButton"],[class*="TUXModal"] [class*="close"]';
  var MODAL_TXT = /^(pular|skip|omitir|entrar|log in|iniciar sesi[oó]n|continuar como convidado|continue as guest|assistir mesmo assim|watch anyway|manter assistindo|keep watching|agora n[aã]o|not now|aceitar|recusar|accept|decline)$/i;
  var PREF_TXT = /^(pular|skip|agora n[aã]o|not now|continuar como convidado|continue as guest|recusar|decline|fechar|close|cancelar|cancel)$/i;
  var SKIP_TXT = /^(pular|skip|agora n[aã]o|not now|continuar como convidado|continue as guest)$/i;
  var modalMoved = false, modalSince = 0, lastStep = '';
  function stepSig(m) { var h = m.querySelector && m.querySelector('h1,h2,h3,[id$="-title"]'); return (h ? h.textContent : '').slice(0, 60) + '|' + m.childElementCount; }
  var qrDone = null, modalKind = '', modalCache = null, modalAt = -1, lastModalEl = null;

  function loginPage() { return /^\/(login|signup)/.test(location.pathname); }
  function clearModal() { modalAt = -1; }
  function setModal(m, kind) { modalCache = m; modalKind = kind; modalAt = now(); return m; }
  function lastShown(sel, minW, minH, noPlayer) {
    var list = $$(sel), res = null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!shown(e) || e.closest(OUR_UI) || e.closest('[aria-hidden="true"]')) continue;   // sobra escondida de um aviso fechado
      if (minW) { var r0 = e.getBoundingClientRect(); if (r0.width < minW || r0.height < minH) continue; }
      if (minW && !String(e.textContent || '').replace(/\s+/g, '')) continue;                // casca vazia que o TikTok deixa depois de fechar
      if (noPlayer && ($('video,[data-e2e="browse-video"],[data-e2e="browse-photo"]', e) ||
          (mode() === 'viewer' && e.getBoundingClientRect().width > window.innerWidth * 0.8))) continue;   // o proprio player nao e um modal
      var rr = e.getBoundingClientRect();
      if (rr.width < 2 || rr.height < 2) continue;
      if (noPlayer && !floating(e)) continue;
      if (window.getComputedStyle) { var cs = window.getComputedStyle(e); if (cs.visibility === 'hidden' || cs.opacity === '0') continue; }   // o proprio player (video aberto do perfil) nao e um modal
      if (!onTop(e)) continue;
      if (minW) {
        var r = e.getBoundingClientRect();
        if (r.width < minW || r.height < minH) continue;
      }
      res = e;
    }
    return res;
  }
  // O TikTok deixa janelas montadas e invisiveis (ex.: "Legendas" saindo, transparente): so vale a que esta mesmo por cima
  function onTop(e) {
    // janela fechando: o TikTok marca a caixa de dentro e o fundo com --exiting (ex.: "Legendas" ficava montada e invisivel)
    var wrap = e.closest && (e.closest('[class*="TUXModal-wrapper"]') || e.closest('[class*="TUXModal"]'));
    if (wrap && wrap.querySelector('[class*="--exiting"],[data-transition-status^="exit"]')) return false;
    for (var i = 0, x = e; x && x !== document.body && i < 12; i++, x = x.parentElement) {
      var ts = x.getAttribute('data-transition-status');
      if (ts && /exit|clos/.test(ts)) return false;
      if (/--exit/.test(typeof x.className === 'string' ? x.className : '')) return false;
      if (window.getComputedStyle) { var cs = window.getComputedStyle(x); if (cs.opacity === '0' || cs.visibility === 'hidden' || cs.display === 'none') return false; }
    }
    if (!document.elementFromPoint) return true;
    var r = e.getBoundingClientRect(), pts = [[0.5, 0.5], [0.5, 0.25], [0.5, 0.75]], tested = 0;
    for (var k = 0; k < pts.length; k++) {
      var px = r.left + r.width * pts[k][0], py = r.top + r.height * pts[k][1];
      if (px < 0 || py < 0 || px >= window.innerWidth || py >= window.innerHeight) continue;
      var at = document.elementFromPoint(px, py);
      if (!at || at === document.documentElement || at.closest('#ttf-toast')) continue;   // tela de abertura / nosso aviso por cima: nao da para medir
      tested++;
      if (e.contains(at) || at.closest(OUR_UI)) return true;
    }
    return !tested;                              // sem como medir (fora da tela): nao descarta
  }
  // so conta como aviso o que flutua por cima da pagina: evita confundir pedacos normais do feed com um modal
  function floating(e) {
    if (e.getAttribute('aria-modal') === 'true' || /TUXModal/.test(e.className || '')) return true;
    if (!window.getComputedStyle) return true;
    for (var i = 0, x = e; x && x !== document.body && i < 5; i++, x = x.parentElement) {
      if (window.getComputedStyle(x).position === 'fixed') return true;
    }
    return false;
  }
  function modal(md) {
    if (modalAt >= 0 && now() - modalAt < 150 && (!modalCache || alive(modalCache))) return modalCache;
    var m = lastShown(CAPTCHA_SEL);
    if (!m) {
      var f = lastShown('iframe[src*="captcha"]');
      if (f && f.parentElement && !f.parentElement.closest(OUR_UI)) m = f.parentElement;
    }
    if (m) {                                     // o seletor tambem pega pecas de dentro (o botao de arrastar): vale a janela inteira
      var box = m.closest('[role="dialog"],.TUXModal,[class*="TUXModal"],[aria-modal="true"],[class*="captcha-verify-container"],#captcha-verify-container');
      return setModal(box && !box.closest(OUR_UI) ? box : m, 'captcha');
    }
    m = lastShown(LOGIN_SEL, 200, 150);
    if (m) return setModal(m, 'login');
    m = lastShown(GENERIC_SEL, 60, 40, true);
    if (m) return setModal(m, 'generic');
    // fundo escuro de tela cheia com uma caixa e botao (ex.: "Termos e Politicas" do visitante), sem papel de dialogo
    var bd = lastShown('[class*="Backdrop"],[class*="Overlay"],[class*="ModalMask"]', window.innerWidth * 0.9, window.innerHeight * 0.9, true);
    if (bd && $('button,[role="button"]', bd)) {
      var box = bd.firstElementChild && $('button,[role="button"]', bd.firstElementChild) ? bd.firstElementChild : bd;
      return setModal(box, 'generic');
    }
    if ((md || mode()) === 'feed') {
      m = lastShown(COMMENT_SEL, 120, 80);
      if (m) {
        var cm = m.closest('[class*="DivCommentContainer"],[class*="Drawer"],aside') || m;
        if (!cm.closest(OUR_UI)) return setModal(cm, 'comments');
      }
    }
    var ck = $('tiktok-cookie-banner');
    if (shown(ck) && !ck.closest(OUR_UI) && ck.shadowRoot && $$('button,[role="button"]', ck.shadowRoot).some(shown)) {
      return setModal(ck, 'cookie');
    }
    if (loginPage() && document.body) return setModal(document.body, 'loginpage');
    return setModal(null, '');
  }
  function inModal(m, el) {
    if (!m || !el || !alive(el)) return false;
    if (m.contains(el)) return true;
    if (m.shadowRoot) {
      if (m.shadowRoot.contains) return m.shadowRoot.contains(el);
      if (el.getRootNode) return el.getRootNode() === m.shadowRoot;
    }
    return false;
  }
  function typing() {
    var a = document.activeElement;
    return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  }
  function openQr() {
    var m = modal();
    if (!m || modalKind !== 'loginpage' || qrDone === m) return;   // na janelinha de visitante o QR nao e aberto sozinho
    var qr = $$('[data-e2e="channel-item"]', m).filter(function (e) { return /qr/i.test(e.textContent); })[0];
    if (!qr) return;
    qrDone = m;
    hit(qr);
    toast('Leia o QR code com a câmera do celular para entrar', 8000);
  }
  function modalTargets(m) {
    var l;
    if (modalKind === 'cookie') {
      l = m.shadowRoot ? $$('button,[role="button"]', m.shadowRoot) : [];
    } else {
      l = $$(MODAL_TARGETS, m);
      if (m !== document.body) {                // na pagina de login, o body inteiro seria caro demais
        var all = $$('div,a,span,li,label', m);
        all.forEach(function (e) {
          if (!e.children.length && MODAL_TXT.test(e.textContent.trim()) && !e.closest('button,[role="button"]')) l.push(e);
        });
        // o TikTok faz botoes com <div> sem papel nenhum (interesses, o X): vale o que tem cursor de clique
        if (window.getComputedStyle && all.length < 600) all.forEach(function (e) {
          if (window.getComputedStyle(e).cursor !== 'pointer') return;
          var p = e.parentElement;
          if (p && p !== m && window.getComputedStyle(p).cursor === 'pointer') return;   // so o de fora
          l.push(e);
        });
      }
    }
    var out = [];
    for (var i = 0; i < l.length; i++) {
      var e = l[i];
      if (!shown(e) || e.disabled || e.getAttribute('aria-disabled') === 'true' || e.closest(OUR_UI)) continue;
      var r = e.getBoundingClientRect();
      if (r.width < 16 || r.height < 16) continue;
      if (out.indexOf(e) < 0) out.push(e);
    }
    // lista aberta (mes, dia, ano...): so as opcoes dela
    var lb = (modalKind === 'cookie' ? [] : $$('[role="listbox"]', m)).filter(function (x) {
      var c = x.closest('[role="combobox"]');
      return shown(x) && (!c || c.getAttribute('aria-expanded') === 'true');
    })[0];
    if (lb) { var opts = out.filter(function (e) { return lb.contains(e) && e.getAttribute('role') === 'option'; }); if (opts.length) return opts; }
    return out.filter(function (e) {
      if (e.getAttribute('role') === 'option') return false;          // opcoes de lista fechada
      for (var p = e.parentElement; p && p !== m; p = p.parentElement) if (out.indexOf(p) >= 0) return false;   // so o clicavel de fora
      return true;
    });
  }
  // a lista aberta dentro do aviso, para o Voltar fechar so ela
  function openList(m) {
    var c = $$('[role="combobox"][aria-expanded="true"]', m)[0];
    return c || null;
  }
  function preferredTarget(m, list) {
    var sb = slideBtn(m);
    if (sb) return sb;                           // verificacao: o foco vai direto para a peca de arrastar
    var l = list || modalTargets(m);
    if (!l.length) return null;
    if (modalKind === 'loginpage') {
      var qr = l.filter(function (e) {
        return (e.getAttribute('data-e2e') === 'channel-item' || !!$('[data-e2e="channel-item"]', e)) && /qr/i.test(e.textContent);
      })[0];
      if (qr) return qr;
    }
    var pref = l.filter(function (e) { return PREF_TXT.test(e.textContent.trim()); })[0];
    if (pref) return pref;
    // formulario (aniversario, busca...): o primeiro campo; nunca a setinha de voltar do TikTok
    var field = l.filter(function (e) { return /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.getAttribute('role') === 'combobox' || e.getAttribute('role') === 'option'; })[0];
    if (field) return field;
    var btn = l.filter(function (e) { return e.tagName === 'BUTTON' || e.getAttribute('role') === 'button'; })[0];
    if (btn && !/^(voltar|back)/i.test(btn.getAttribute('aria-label') || '')) return btn;   // botao antes de link de termos
    return l.filter(function (e) { return !/^(voltar|back)/i.test(e.getAttribute('aria-label') || ''); })[0] || l[0];
  }
  function modalScroller(m) {
    var i, ds, d, ov;
    if (modalKind === 'comments') {
      var c = $(COMMENT_SEL, m);
      if (c && c.scrollHeight > c.clientHeight + 8) return c;
    }
    if (m && m !== document.body && m.scrollHeight > m.clientHeight + 8) return m;
    if (m && m !== document.body) {
      ds = $$('div,section,ul', m);
      for (i = 0; i < ds.length; i++) {
        d = ds[i];
        if (d.clientHeight > 120 && d.scrollHeight > d.clientHeight + 8) {
          ov = window.getComputedStyle ? window.getComputedStyle(d).overflowY : '';
          if (ov === 'auto' || ov === 'scroll') return d;
        }
      }
    }
    if (m === document.body && document.documentElement.scrollHeight > window.innerHeight + 8) return document.body;
    return null;
  }
  function scrollModal(m, dir) {
    var sc = modalScroller(m);
    if (!sc) return;
    var h = sc === document.body ? window.innerHeight : sc.clientHeight;
    var step = Math.round(h * 0.6) * (dir === 'down' ? 1 : -1);
    if (sc === document.body) window.scrollBy(0, step);
    else sc.scrollTop += step;
    clearModal();
    placeRing();
  }
  // ---------- verificacao (arrastar a peca) pelo controle ----------
  // A pessoa escolhe a posicao com < >; o arraste sai continuo e com a pequena variacao de uma mao de verdade.
  var SLIDE_SEL = '#captcha_slide_button,.secsdk-captcha-drag-icon,[class*="captcha-drag"],[class*="captcha_slide"]';
  var drag = null;
  function slideBtn(m) { var b = $(SLIDE_SEL, m || document); return b && shown(b) ? b : null; }
  function jitter(a) { return (Math.random() * 2 - 1) * a; }
  function pointer(type, el, x, y, down) {
    var o = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y,
      button: 0, buttons: down ? 1 : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, pressure: down ? 0.5 : 0 };
    try { if (window.PointerEvent) el.dispatchEvent(new PointerEvent('pointer' + type, o)); } catch (e) { /* sem PointerEvent */ }
    try { el.dispatchEvent(new MouseEvent('mouse' + type, o)); } catch (e2) { /* sem MouseEvent */ }
  }
  function dragStart(btn) {
    var r = btn.getBoundingClientRect(), wrap = btn.closest('[draggable]') || btn, track = wrap.parentElement || wrap;
    var tr = track.getBoundingClientRect();
    drag = { el: btn, x0: r.left + r.width * (0.4 + Math.random() * 0.2), y0: r.top + r.height * (0.4 + Math.random() * 0.2),
      x: 0, target: 0, max: Math.max(0, tr.width - r.width), step: 6, lastKey: 0, timer: null };
    pointer('over', btn, drag.x0, drag.y0, false);
    pointer('down', btn, drag.x0, drag.y0, true);
  }
  function dragTo(x, done) {
    if (!drag) return;
    clearTimeout(drag.timer);
    var from = drag.x, n = 4 + Math.round(Math.abs(x - from) / 8), k = 0, d = drag;
    (function stepMove() {
      if (drag !== d) return;
      k++;
      var p = k / n, e = 1 - Math.pow(1 - p, 2);            // comeca rapido e assenta no fim
      var cx = k === n ? x : from + (x - from) * e + jitter(0.6);
      d.x = cx;
      pointer('move', d.el, d.x0 + cx, d.y0 + jitter(1.2), true);
      if (k < n) d.timer = setTimeout(stepMove, 12 + Math.random() * 10);
      else { d.x = x; if (done) done(); }
    })();
  }
  function dragEnd(cancel) {
    if (!drag) return;
    var d = drag;
    function up() { pointer('up', d.el, d.x0 + d.x, d.y0 + jitter(0.8), false); if (drag === d) drag = null; clearModal(); }
    if (cancel) dragTo(0, function () { setTimeout(up, 60); });
    else setTimeout(up, 80 + Math.random() * 70);          // uma pausa curta antes de soltar, como quem confere o encaixe
  }
  function slideKey(m, name) {
    var btn = slideBtn(m);
    if (!btn) { drag = null; return false; }
    if (name === 'left' || name === 'right') {
      if (focusEl !== btn) setFocus(btn);
      if (!drag || drag.el !== btn) { dragStart(btn); toast('◄ ► encaixe a peça   ·   OK solta   ·   Voltar desfaz', 3500); }
      drag.step = now() - drag.lastKey < 260 ? Math.min(26, drag.step + 4) : 5;   // segurar a seta acelera
      drag.lastKey = now();
      drag.target = Math.max(0, Math.min(drag.max, drag.target + (name === 'right' ? drag.step : -drag.step)));
      dragTo(drag.target);
      return true;
    }
    if (name === 'ok' && focusEl === btn) {
      if (drag) dragEnd(false); else toast('Use ◄ ► para arrastar a peça e OK para soltar', 3000);
      return true;
    }
    return false;
  }
  function modalKey(m, name) {
    modalMoved = true;
    if (slideKey(m, name)) return;
    var l = modalTargets(m);
    if (name === 'ok') {
      if (!focusEl || !inModal(m, focusEl)) { setFocus(preferredTarget(m, l)); return; }   // nunca clica atras do modal
      if (focusEl.tagName === 'INPUT' || focusEl.tagName === 'TEXTAREA') focusEl.focus();
      else {
        var cb = focusEl.getAttribute('role') === 'option' && focusEl.closest('[role="combobox"]');
        hit(focusEl); clearModal();
        if (cb) { setFocus(cb); modalMoved = true; }      // escolheu na lista: o foco volta para a caixa (Mes -> Dia)
        setTimeout(placeRing, 300);
      }
      return;
    }
    if (!l.length) {
      if (name === 'up' || name === 'down') scrollModal(m, name);
      return;
    }
    if (!focusEl || (l.indexOf(focusEl) < 0 && focusEl !== slideBtn(m))) { setFocus(preferredTarget(m, l)); return; }
    var t = spatial(l, name);
    if (t) setFocus(t);
    else if (name === 'up' || name === 'down') scrollModal(m, name);
  }
  var ownEsc = false;
  function sendEsc(target) {
    if (!target || !target.dispatchEvent) return;
    var ev;
    try {
      ev = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true });
      if (ev.keyCode !== 27) {                  // o construtor ignora keyCode: o TikTok antigo le e.keyCode
        try { Object.defineProperty(ev, 'keyCode', { get: function () { return 27; } }); Object.defineProperty(ev, 'which', { get: function () { return 27; } }); } catch (e1) {}
      }
    } catch (e) {
      try {
        ev = document.createEvent('Event');
        ev.initEvent('keydown', true, true);
        Object.defineProperty(ev, 'keyCode', { value: 27 });
        Object.defineProperty(ev, 'which', { value: 27 });
        Object.defineProperty(ev, 'key', { value: 'Escape' });
      } catch (e2) { return; }
    }
    ownEsc = true;                              // o nosso proprio Escape nao volta para o roteador
    try { target.dispatchEvent(ev); } catch (e3) {}
    ownEsc = false;
  }
  var backStuck = null, backStuckAt = 0, skipTried = null, skipAt = 0;
  function modalBack(m) {
    if (drag) { dragEnd(true); return; }         // no meio do arraste: Voltar desfaz, sem enviar
    // segundo Voltar no mesmo aviso que nao fechou: sempre ha uma saida
    if (backStuck === m && now() - backStuckAt < 4000 && !loginPage()) {
      backStuck = null;
      openDialog('Este aviso do TikTok não fecha', [
        ['Continuar aqui', null],
        ['Voltar ao início', function () { location.href = 'https://www.tiktok.com/foryou'; }],
        ['Recarregar', function () { location.reload(); }]
      ], 0);
      return;
    }
    if (loginPage()) { location.href = 'https://www.tiktok.com/foryou'; return; }
    if (modalKind === 'captcha') {
      var cx = $$('#captcha_close_button,' + MODAL_CLOSE, m).filter(shown)[0];
      openDialog('O TikTok pediu uma verificação', (slideBtn(m) ? [['Resolver com o controle', function () { setFocus(slideBtn(m)); }]] : []).concat(cx ? [['Fechar a verificação', function () { hit(cx); clearModal(); }]] : []).concat([
        ['Recarregar', function () { location.reload(); }],
        ['Voltar ao início', function () { location.href = 'https://www.tiktok.com/foryou'; }]
      ]), 0);
      return;
    }
    var ol = modalKind !== 'cookie' && openList(m);
    if (ol) { hit(ol); setFocus(ol); clearModal(); return; }
    if (modalKind === 'login') {                 // login de visitante: Pular e o caminho do proprio TikTok
      var sk = modalTargets(m).filter(function (e) { return SKIP_TXT.test(e.textContent.trim()); })[0];
      if (sk && skipTried === m && now() - skipAt < 8000) {
        // o Pular ja foi apertado e o mesmo login continua (o TikTok nao respondeu): esconde so aqui na TV
        var shell = m.closest('[class*="DivModalContainer"]') || m;
        shell.style.setProperty('display', 'none', 'important');
        skipTried = null; clearModal(); setFocus(null);
        toast('Aviso de login escondido. Para entrar: Entrar na barra lateral', 3500);
        return;
      }
      if (sk) { skipTried = m; skipAt = now(); hit(sk); clearModal(); return; }
    }
    if (modalKind === 'cookie') {
      var bs = m.shadowRoot ? $$('button,[role="button"]', m.shadowRoot).filter(shown) : [];
      var dec = bs.filter(function (e) { return /recusar|decline/i.test(e.textContent); })[0] || bs[0];
      if (dec) hit(dec);
      clearModal();
      return;
    }
    var boxes = [m, m.parentElement, m.parentElement && m.parentElement.parentElement], c = null;
    for (var i = 0; i < boxes.length && !c; i++) {
      var b = boxes[i];
      if (!b || b === document.body || b === document.documentElement) continue;
      c = $$(MODAL_CLOSE, b).filter(function (e) { return shown(e) && !e.closest(OUR_UI); })[0] || null;
    }
    if (c) hit(c.closest('button,[role="button"]') || c);
    else sendEsc(m);                           // sobe ate o document: um Escape so, para nao fechar duas camadas
    clearModal();
    setTimeout(function () {
      clearModal();
      if (modal() !== m) return;
      backStuck = m; backStuckAt = now();
      var skip = modalTargets(m).filter(function (e) { return SKIP_TXT.test(e.textContent.trim()); })[0];
      if (skip) { hit(skip); clearModal(); }
      else if (modalKind === 'login') toast('O TikTok pede login aqui. Use o QR code.', 3000);
      else toast('Use OK para escolher uma opção', 2500);
    }, 350);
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
      if (b && !b.disabled && shown(b)) { closeCtl(); hit(b); return true; }
      return false;
    }
    if (name === 'left') openNav();
    else if (name === 'right') seek(1);
    else if (name === 'ok') openCtl();
    return true;
  }

  // ---------- dialogo (sair) ----------
  var dlgEl = null, dlgPos = 0, dlgActs = [];
  function openDialog(title, acts, pos) {
    closeDialog();
    dlgEl = document.createElement('div');
    dlgEl.id = 'ttf-dlg';
    var bx = document.createElement('div'), h = document.createElement('h1');
    bx.className = 'bx';
    h.textContent = title;
    bx.appendChild(h);
    acts.forEach(function (a) { var d = document.createElement('div'); d.className = 'b'; d.textContent = a[0]; bx.appendChild(d); });
    dlgEl.appendChild(bx);
    document.body.appendChild(dlgEl);
    dlgActs = acts; dlgPos = pos || 0;
    paintDialog();
  }
  function paintDialog() { $$('.b', dlgEl).forEach(function (d, i) { d.className = 'b' + (i === dlgPos ? ' on' : ''); }); }
  function closeDialog() { if (dlgEl) { if (dlgEl.parentNode) dlgEl.parentNode.removeChild(dlgEl); dlgEl = null; } }
  function dialogKey(name) {
    if (name === 'left' || name === 'right') { dlgPos = Math.max(0, Math.min(dlgActs.length - 1, dlgPos + (name === 'right' ? 1 : -1))); paintDialog(); }
    else if (name === 'ok') { var f = dlgActs[dlgPos][1]; closeDialog(); if (f) f(); }
    else if (name === 'back') closeDialog();
  }
  function askExit() { openDialog('Sair do TikTizen?', [['Cancelar', null], ['Sair', exitApp]], 0); }

  // ---------- controles do player (OK) ----------
  // Barra inferior com progresso e botoes, como nos apps de video de TV. ◄ ► escolhem, OK aciona,
  // ▲ ▼ continuam trocando de video, Voltar fecha. Some sozinha depois de 5 s (fica se pausado).
  var ICON = {
    auto: '<path d="M12 4v10M7 10l5 5 5-5M5 20h14"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    rew: '<path d="M11 6L5 12l6 6M19 6l-6 6 6 6"/>',
    ff: '<path d="M13 6l6 6-6 6M5 6l6 6-6 6"/>',
    like: '<path d="M12 20s-7-4.5-9-9c-1.3-3 .7-6 3.8-6 2 0 3.4 1.2 4.2 2.5C11.8 6.2 13.2 5 15.2 5c3.1 0 5.1 3 3.8 6-2 4.5-7 9-7 9z"/>',
    comments: '<path d="M21 12a8 8 0 0 1-8 8H5l2-3.5A8 8 0 1 1 21 12z"/>',
    author: '<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c0-5 3.5-7 8.5-7s8.5 2 8.5 7"/>',
    sound: '<path d="M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    muted: '<path d="M11 5L6 9H3v6h3l5 4zM16 9l6 6M22 9l-6 6"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'
  };
  function svgIcon(paths) {
    var d = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + paths + '</svg>', 'image/svg+xml');
    return document.importNode(d.documentElement, true);
  }
  var CTL = [
    ['play', 'Pausar', function () { togglePlay(); }],
    ['rew', '−5 s', function () { seek(-1); }],
    ['ff', '+5 s', function () { seek(1); }],
    ['like', 'Curtir', like],
    ['comments', 'Comentários', openComments],
    ['author', 'Perfil', function () { closeCtl(); openAuthor(); }],
    ['sound', 'Som', toggleMute],
    ['auto', 'Auto', toggleAuto],
    ['more', 'Opções', function () { closeCtl(); openMenu(); }]
  ];
  var ctlEl = null, ctlFill = null, ctlTime = null, ctlTrack = null, ctlBtns = [], ctlPlay = null, ctlSound = null, ctlFull = false, ctlPos = 0, ctlTimer = null;
  var barUntil = 0, barPinned = false, lastDur = 0, lastDurV = null;
  function ctlIndex(k) { for (var i = 0; i < CTL.length; i++) if (CTL[i][0] === k) return i; return -1; }
  function buildCtl() {
    ctlEl = document.createElement('div'); ctlEl.id = 'ttf-ctl';
    ctlTime = document.createElement('div'); ctlTime.className = 'tm'; ctlEl.appendChild(ctlTime);
    ctlTrack = document.createElement('div'); ctlTrack.className = 'tk';
    ctlFill = document.createElement('i'); ctlTrack.appendChild(ctlFill); ctlEl.appendChild(ctlTrack);
    var row = document.createElement('div'); row.className = 'bt';
    ctlBtns = CTL.map(function (c) {
      var b = document.createElement('div'); b.className = 'b';
      var txt = document.createTextNode(c[1]);
      if (c[0] === 'play') { var p1 = svgIcon(ICON.pause), p2 = svgIcon(ICON.play); p2.style.display = 'none'; b.appendChild(p1); b.appendChild(p2); ctlPlay = [p1, p2, txt]; }
      else if (c[0] === 'sound') { var s1 = svgIcon(ICON.sound), s2 = svgIcon(ICON.muted); s2.style.display = 'none'; b.appendChild(s1); b.appendChild(s2); ctlSound = [s1, s2, txt]; }
      else b.appendChild(svgIcon(ICON[c[0]]));
      b.appendChild(txt);
      row.appendChild(b);
      return b;
    });
    ctlEl.appendChild(row);
  }
  function hideCtl() {
    if (ctlEl && ctlEl.style.display !== 'none') { ctlEl.style.display = 'none'; ctlEl.className = ''; document.documentElement.removeAttribute('data-ctl'); }
  }
  function armHide() {
    clearTimeout(ctlTimer);
    ctlTimer = setTimeout(function () {
      var v = currentVideo();
      if (v && v.paused) { armHide(); return; }
      ctlFull = false; paintCtl();
    }, 5000);
  }
  function openCtl() { ctlFull = true; ctlPos = 0; hideToast(); armHide(); paintCtl(); }
  function closeCtl() { if (!ctlFull) return; ctlFull = false; clearTimeout(ctlTimer); paintCtl(); }
  // ms > 0: so a barra de progresso por um tempo; -1: fixa enquanto pausado; 0: esconde
  function showBar(ms) {
    if (ms === 0) { barPinned = false; barUntil = 0; }
    else if (ms < 0) barPinned = true;
    else barUntil = now() + ms;
    paintCtl();
  }
  function ctlKey(name) {
    if (name === 'left' || name === 'right') { ctlPos = Math.max(0, Math.min(CTL.length - 1, ctlPos + (name === 'right' ? 1 : -1))); armHide(); paintCtl(); return true; }
    if (name === 'ok') { armHide(); CTL[ctlPos][2](); paintCtl(); return true; }
    if (name === 'back') { closeCtl(); return true; }
    if (name === 'up' || name === 'down') closeCtl();
    return false;
  }
  function paintCtl(md) {
    var barOn = barPinned || now() < barUntil;
    if (!ctlFull && !barOn) { hideCtl(); return; }
    md = md || mode();
    if ((md !== 'feed' && md !== 'viewer') || menuEl || searchEl || dlgEl || diagEl || readEl || navOpen() || !document.body) { ctlFull = false; hideCtl(); return; }
    var v = currentVideo(), dur = v && isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    if (dur) { lastDur = dur; lastDurV = v; } else if (v && v === lastDurV) dur = lastDur;   // TV: a duracao some por um instante na volta do loop
    var hasT = !!v && dur > 0;
    if (barPinned && v && !v.paused) barPinned = false;
    if (!ctlFull && (!hasT || (!barPinned && now() >= barUntil))) { hideCtl(); return; }
    if (!ctlEl) buildCtl();
    if (!ctlEl.parentNode) document.body.appendChild(ctlEl);
    var cls = ctlFull ? 'full' : 'bar';
    if (ctlEl.className !== cls) { ctlEl.className = cls; document.documentElement.setAttribute('data-ctl', cls); }
    ctlTrack.style.display = hasT ? '' : 'none';
    var t = hasT ? clock(v.currentTime) + ' / ' + clock(dur) : '';
    if (ctlTime.textContent !== t) ctlTime.textContent = t;
    if (hasT) { var sx = 'scaleX(' + Math.min(1, v.currentTime / dur).toFixed(3) + ')'; if (ctlFill.style.transform !== sx) ctlFill.style.transform = sx; }
    if (ctlFull) {
      var paused = !!v && v.paused;
      var muted = !!v && v.muted;
      ctlBtns.forEach(function (b, i) { var c = 'b' + (i === ctlPos ? ' on' : ''); if (b.className !== c) b.className = c; });
      ctlPlay[0].style.display = paused ? 'none' : '';
      ctlPlay[1].style.display = paused ? '' : 'none';
      var lbl = paused ? 'Tocar' : 'Pausar';
      if (ctlPlay[2].nodeValue !== lbl) ctlPlay[2].nodeValue = lbl;
      ctlSound[0].style.display = muted ? 'none' : '';
      ctlSound[1].style.display = muted ? '' : 'none';
      var slbl = muted ? 'Sem som' : 'Som';
      if (ctlSound[2].nodeValue !== slbl) ctlSound[2].nodeValue = slbl;
      var alb = autoNext ? 'Auto: sim' : 'Auto: não', ab = ctlBtns[ctlIndex('auto')];
      if (ab && ab.lastChild.nodeValue !== alb) ab.lastChild.nodeValue = alb;
    }
    if (ctlEl.style.display !== 'block') ctlEl.style.display = 'block';
  }

  // ---------- teclas ----------
  var KEYS = {
    38: 'up', 40: 'down', 37: 'left', 39: 'right', 13: 'ok', 10009: 'back', 27: 'back',
    427: 'prev', 428: 'next', 10232: 'prev', 10233: 'next', 412: 'rew', 417: 'ff', 413: 'stop',
    10252: 'play', 415: 'resume', 19: 'pause', 403: 'info', 404: 'like', 405: 'find', 406: 'menu'
  };
  var lastGo = 0, lastSeek = 0, lastLR = 0, okDown = false, okTimer = null, okLast = 0;

  function handle(name) {
    try { return route(name); } catch (e) { noteErr(e, 'route'); return true; }   // um erro nunca derruba o controle
  }
  // Cada tecla vai para a camada de cima: dialogo > diagnostico > leitor > pesquisa > opcoes > barra lateral > login > controles > tela
  function route(name) {
    if (dlgEl) { dialogKey(name); return true; }
    if (diagEl) { diagKey(name); return true; }
    if (readEl) { readKey(name); return true; }
    if (searchEl) { searchKey(name); return true; }
    if (menuEl) {
      if (name === 'up' || name === 'down') { menuPos = (menuPos + (name === 'down' ? 1 : -1) + MENU.length) % MENU.length; paintMenu(); }
      else if (name === 'ok') menuRun();
      else if (name === 'back' || name === 'left' || name === 'menu') closeMenu();
      return true;
    }
    var md = mode(), m = modal(md), dpad = /^(up|down|left|right|ok)$/.test(name);
    if (name === 'find') { closeNav(); closeCtl(); setFocus(null); openSearch(); return true; }
    if (name === 'menu') { if (md !== 'grid' && !m) { closeNav(); closeCtl(); openMenu(); } return true; }
    var topModal = m && (modalKind === 'captcha' || modalKind === 'login' || modalKind === 'generic' || modalKind === 'cookie');
    if (topModal && (dpad || name === 'back')) {
      if (navOpen()) closeNav();
      if (dpad) modalKey(m, name); else modalBack(m);
      return true;
    }
    if (navOpen()) {
      if (name === 'up' || name === 'down') navMove(name === 'down' ? 1 : -1);
      else if (name === 'ok') navGo();
      else if (name === 'right') closeNav();
      else if (name === 'back') {               // Voltar na barra: Para voce; ja em Para voce, pergunta se quer sair
        if (navCurrent() !== navIndex('foryou')) { navPos = navIndex('foryou'); navGo(); }
        else askExit();
      }
      return true;
    }
    if (m && dpad) { modalKey(m, name); return true; }
    if (m && name === 'back') { modalBack(m); return true; }
    if (ctlFull && (md === 'feed' || md === 'viewer') && ctlKey(name)) return true;
    if (dpad && md === 'grid') { gridKey(name); return true; }
    if (dpad && md === 'viewer') return viewerKey(name);
    switch (name) {
      case 'down': case 'next': go(1); break;
      case 'up': case 'prev': go(-1); break;
      case 'left': if (!photoPrev()) openNav(); break;
      case 'right': case 'ff': seek(1); break;
      case 'rew': seek(-1); break;
      case 'ok': openCtl(); break;
      case 'play': togglePlay(); break;
      case 'resume': togglePlay(true); break;
      case 'pause': case 'stop': togglePlay(false); break;
      case 'like': like(); break;
      case 'info': info(); break;
      case 'back':                              // sobe um nivel: tela anterior ou barra lateral
        if (md === 'viewer') {
          var x = $('[data-e2e="browse-close"]');
          if (x) hit(x); else window.history.back();
        } else if (md === 'grid' && paths.length > 1) window.history.back();
        else openNav();
    }
    return true;
  }
  function photoPrev() {
    var it = currentItem(), b = it && !$('video', it) && $('[class*="LeftArrow"]', it);
    if (!shown(b)) return false;
    hit($('button', b) || b);
    return true;
  }
  function stop(e) { e.preventDefault(); e.stopImmediatePropagation(); }

  window.addEventListener('keydown', function (e) {
    if (ownEsc) return;
    var name = KEYS[e.keyCode];
    if (searchEl && e.target === searchInput) {  // digitando no teclado da TV: so estas teclas sao nossas
      if (e.keyCode === 13 || e.keyCode === 65376) { stop(e); if (searchInput.value.trim()) runSearch(searchInput.value); else searchInput.blur(); return; }
      if (e.keyCode === 65385) { searchInput.blur(); return; }
      if (!/^(up|down|back)$/.test(name || '')) { e.stopImmediatePropagation(); return; }
      stop(e); searchInput.blur(); handle(name); return;
    }
    if (searchEl) {                             // teclado fisico ou numeros do controle
      var ch = e.key && e.key.length === 1 ? e.key : (e.keyCode >= 48 && e.keyCode <= 57 ? String.fromCharCode(e.keyCode) : '');
      if (ch && !name) { stop(e); typeKey(ch.toLowerCase()); return; }
      if (e.keyCode === 8) { stop(e); typeKey('\b'); return; }
    }
    if (!name) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {   // digitando
      if (!/^(up|down|back)$/.test(name)) return;
      t.blur();
      if (name === 'back') { stop(e); return; }
    }
    if ((name === 'up' || name === 'down') && !dlgEl && !diagEl && !readEl && !menuEl && !searchEl && !navOpen() && mode() === 'viewer' && !modal()) {
      if (e.repeat && now() - lastGo < REPEAT_MS) { stop(e); return; }   // segurar a seta nao pula varios videos
      lastGo = now();
      if (!viewerKey(name)) return;             // sem botao: deixa a tecla chegar ao TikTok
      stop(e);
      return;
    }
    stop(e);
    if (name === 'ok') {                        // curto = acao, longo = opcoes
      var gap = now() - okLast;
      okLast = now();
      if (okDown && (e.repeat || gap < 700)) return;   // tecla ainda segurada (700 ms cobre o atraso da repeticao)
      if (okTimer) clearTimeout(okTimer);            // keyup perdido: trata como novo toque
      okDown = true;
      okTimer = setTimeout(function () {
        okTimer = null;
        if (!dlgEl && !diagEl && !readEl && !menuEl && !searchEl && !navOpen() && !modal() && mode() !== 'grid') { closeCtl(); openMenu(); }
      }, HOLD_MS);
      return;
    }
    if (/^(up|down|next|prev)$/.test(name)) {
      if (e.repeat && now() - lastGo < REPEAT_MS) return;
      lastGo = now();
    } else if (/^(rew|ff)$/.test(name)) {
      if (e.repeat && now() - lastSeek < SEEK_REPEAT_MS) return;
      lastSeek = now();
    } else if (name === 'left' || name === 'right') {
      var feedSeek = name === 'right' && !dlgEl && !diagEl && !readEl && !menuEl && !searchEl && !navOpen() && !ctlFull && !modal() && (mode() === 'feed' || mode() === 'viewer');
      var gapLR = feedSeek ? SEEK_REPEAT_MS : LR_REPEAT_MS;
      if (e.repeat && now() - lastLR < gapLR) return;
      lastLR = now();
    } else if (e.repeat) return;
    handle(name);
  }, true);

  window.addEventListener('keyup', function (e) {
    if (!KEYS[e.keyCode]) return;
    if (e.keyCode === 13 && okDown) {
      okDown = false;
      stop(e);
      if (okTimer) { clearTimeout(okTimer); okTimer = null; handle('ok'); }
    }
  }, true);

  window.addEventListener('blur', function () { okDown = false; if (okTimer) { clearTimeout(okTimer); okTimer = null; } });

  // LIVE no Para voce: selo, link ou marcacao de live dentro do item
  var LIVE_SEL = '[data-e2e*="live"],a[href*="/live"],[class*="LiveRoom"],[class*="LivePlayer"],[class*="LiveTag"],[class*="LiveBadge"],[class*="DivLive"]';
  var AD_LABEL = /^(Patrocinado|Sponsored|Anúncio|Publicidade|Promoted|Ad)$/;
  function isAdArticle(it) {
    if (!it || !blockAds) return false;
    if (it.__ttfAdAt && (it.__ttfAdFix || now() - it.__ttfAdAt < 3000)) return it.__ttfAd;
    var r = $$('span,div,p,a', it).some(function (e) { return !e.children.length && AD_LABEL.test(e.textContent.trim()); });
    it.__ttfAd = r; it.__ttfAdAt = now(); it.__ttfAdFix = !!itemIdOf(it);   // montado: o selo nao muda mais
    return r;
  }
  function isLive(it) {
    if (!it) return false;
    if (it.__ttfLiveAt && now() - it.__ttfLiveAt < 3000) return it.__ttfLive;
    var r = !!$(LIVE_SEL, it);
    if (!r) r = $$('span,div,p', it).some(function (e) { return !e.children.length && /^(LIVE|AO VIVO)$/.test(e.textContent.trim()); });
    it.__ttfLive = r; it.__ttfLiveAt = now();
    return r;
  }
  function liveTick(md) {
    if (!autoNext || md !== 'feed' || now() - lastGo < 1500 || userPaused || modal()) return;
    if (isLive(currentItem())) { lastGo = now(); go(1); }
  }

  // ---------- avancar sozinho ----------
  // O TikTok repete o video em loop, entao "ended" quase nunca dispara: detecta a volta ao inicio
  var autoNext = load('autoNext', false), loopV = null, loopT = 0;
  function toggleAuto() {
    autoNext = !autoNext; save('autoNext', autoNext);
    var cv = currentVideo();
    if (!autoNext && cv && cv.__ttfLoop !== undefined) cv.loop = cv.__ttfLoop;   // desligou: o TikTok volta a repetir
    toast(autoNext ? 'Rolagem automática ligada: passa para o próximo ao terminar' : 'Rolagem automática desligada: o vídeo repete', 2500);
  }
  // post de fotos nao tem fim: com a rolagem automatica, passa depois de um tempo
  var PHOTO_MS = 9000, photoItem = null, photoAt = 0;
  function photoTick(md) {
    if (!autoNext || md !== 'feed') { photoItem = null; return; }
    var it = currentItem();
    if (!it || $('video', it)) { photoItem = null; return; }
    if (it !== photoItem) { photoItem = it; photoAt = now(); return; }
    if (now() - photoAt > PHOTO_MS && !userPaused && !menuEl && !searchEl && !diagEl && !readEl && !dlgEl && !ctlFull && !navOpen() && !modal()) {
      photoItem = null;
      go(1);
    }
  }
  function autoGo(v) {
    if (!autoNext || userPaused || menuEl || searchEl || diagEl || readEl || dlgEl || navOpen() || now() - seekAt < 1500) return;
    if (mode() !== 'feed' || v !== currentVideo()) return;
    loopV = null;
    go(1);
  }
  document.addEventListener('timeupdate', function (e) {
    var v = e.target;
    if (!autoNext || !v || v.tagName !== 'VIDEO' || v.paused) return;
    var d = v.duration, t = v.currentTime;
    // a TV pode mandar poucas atualizacoes de tempo: vale "estava perto do fim e voltou para o comeco"
    var near = Math.max(1.5, Math.min(4, d * 0.2));
    if (v === loopV && isFinite(d) && d > 1.5 && loopT > d - near && t < Math.min(2.5, loopT - 1)) autoGo(v);
    else { loopV = v; loopT = t; }
  }, true);
  // sem repetir, o video termina de verdade e o "ended" leva ao proximo (nao depende das atualizacoes de tempo)
  function noLoop(v) {
    if (!autoNext || !v || v.tagName !== 'VIDEO') return;
    if (v.__ttfLoop === undefined) v.__ttfLoop = !!v.loop;
    if (v.loop) v.loop = false;
  }
  document.addEventListener('ended', function (e) { if (e.target && e.target.tagName === 'VIDEO') autoGo(e.target); }, true);

  // ---------- inicio ----------
  var lastUrl = '', paths = [];
  function trackPath(p) {                       // pilha de telas visitadas, para o Voltar das grades
    if (paths.length > 1 && paths[paths.length - 2] === p) paths.pop();
    else { paths.push(p); if (paths.length > 30) paths.shift(); }
  }
  var workSum = 0, workN = 0, workMax = 0, parts = {}, lapT = 0;
  function lap(n) { var t = now(), d = t - lapT; lapT = t; if (!(parts[n] >= d)) parts[n] = d; }   // pedaco mais caro de cada ciclo
  function tick() {
    if (document.hidden || !document.documentElement) return;
    var t0 = now(); lapT = t0;
    try { work(); } catch (e) { noteErr(e, 'work'); }
    var d = now() - t0;
    workSum += d; workN++; if (d > workMax) workMax = d;
    if (workN >= 120) { workSum = workSum / 2; workN = 60; }   // media dos ultimos ~minutos
  }
  var loadFallbackDone = false;
  // Texto solto do TikTok no canto de cima (ex.: sugestao de pesquisa que fica trocando, so com conta): some.
  // Procura por pontos (barato) e esconde so blocos pequenos de texto que nao sao do modulo nem do video.
  var cornerHid = [], cornerUntil = now() + 15000, cornerMd = '';
  // o TikTok troca o elemento a cada sugestao: vira uma regra de estilo pelo nome estavel da classe (so no feed/video)
  var cornerRules = load('cornerRules', []), cornerStyle = null;
  function paintCornerRules() {
    if (!cornerRules.length || !document.head) return;
    if (!cornerStyle) { cornerStyle = document.createElement('style'); cornerStyle.id = 'ttf-corner'; document.head.appendChild(cornerStyle); }
    cornerStyle.textContent = cornerRules.map(function (n) {
      return 'html[data-ttf="feed"] [class*="--' + n + '"],html[data-ttf="viewer"] [class*="--' + n + '"]{visibility:hidden!important}';
    }).join('');
  }
  function stableName(el) {
    var m = /css-[a-z0-9]+-[a-z0-9]+--([A-Za-z][A-Za-z0-9]{3,40})/.exec(String(el.className || ''));
    return m && !/^(Div|Span|Styled|Container|Wrapper)$/.test(m[1]) ? m[1] : '';
  }
  paintCornerRules();
  function cleanCorner() {
    if (!document.elementsFromPoint) return;
    for (var x = 40; x <= 680; x += 120) for (var y = 16; y <= 136; y += 40) {
      var es = document.elementsFromPoint(x, y);
      for (var i = 0; i < es.length && i < 6; i++) {
        var e = es[i];
        if (e === document.body || e === document.documentElement || e.tagName === 'VIDEO' || e.tagName === 'ARTICLE') break;
        if (e.closest('[id^="ttf-"],[role="dialog"],[aria-modal],[class*="Modal"]') || e.__ttfHid) break;
        if (e.childElementCount > 3) continue;
        var t = (e.textContent || '').trim();
        if (!t || t.length > 80) continue;
        var b = e.getBoundingClientRect();
        if (b.height > 90 || b.width > 760 || b.bottom > 170) continue;
        var box = e;                                  // sobe enquanto o bloco continuar pequeno e no canto
        while (box.parentElement && box.parentElement !== document.body) {
          var pb = box.parentElement.getBoundingClientRect();
          if (pb.height > 110 || pb.width > 800 || pb.bottom > 190 || box.parentElement.tagName === 'ARTICLE' || box.parentElement.id === 'column-list-container') break;
          box = box.parentElement;
        }
        if (box.closest('[role="dialog"],[aria-modal],[class*="Modal"],[class*="modal"],[class*="Captcha"],[id*="captcha"],[class*="Login"],[class*="login"],form')) break;
        box.__ttfHid = true;
        var sn = stableName(box) || stableName(e);
        if (sn && cornerRules.indexOf(sn) < 0 && cornerRules.length < 8) { cornerRules.push(sn); save('cornerRules', cornerRules); paintCornerRules(); mark('regra do canto: ' + sn); }
        box.style.setProperty('visibility', 'hidden', 'important');
        var nm = box.tagName + '.' + String(box.className && box.className.baseVal != null ? box.className.baseVal : box.className).replace(/css-[a-z0-9]+-[a-z0-9]+--/g, '').slice(0, 40);
        if (cornerHid.length < 6) { cornerHid.push(nm + ' "' + t.slice(0, 24) + '"'); mark('texto do canto escondido: ' + nm); }
        break;
      }
    }
  }

  function work() {
    injectCss();
    applyTheme();
    if (!T.b && document.body) T.b = now();
    buildNav();
    var md = mode();
    rootAttrs(md);
    if (!logoDone) addLogo();
    lap('base');
    var urlChanged = lastUrl !== location.pathname;
    if (urlChanged) { urlAt = now(); lastUrl = location.pathname; trackPath(lastUrl); qrDone = null; retries = 0; gridMoved = false; clearModal(); }
    paintNav();
    lap('nav');
    var m = modal(md);
    lap('modal');
    if (urlChanged && !m) setFocus(null);
    if (m) {
      openQr();
      if (m !== lastModalEl) {
        if (!dlgEl && !diagEl && !readEl && !searchEl) {
          lastModalEl = m;
          closeNav(); closeCtl(); if (menuEl) closeMenu();
          modalMoved = false; modalSince = now(); lastStep = stepSig(m);
          if (!typing() && !inModal(m, focusEl)) setFocus(preferredTarget(m));
        }
      } else if (stepSig(m) !== lastStep) {     // o aviso trocou de etapa (ex.: login -> aniversario)
        lastStep = stepSig(m); modalMoved = false; modalSince = now();
        if (!typing()) { var p0 = preferredTarget(m); if (p0) setFocus(p0); }
      } else if (!dlgEl && !diagEl && !readEl && !searchEl && !typing() &&
                 (!alive(focusEl) || (!modalMoved && now() - modalSince < 5000))) {
        // o aviso monta aos pedacos: ate o usuario mexer, o foco acompanha a melhor opcao
        var pt = preferredTarget(m);
        if (pt && pt !== focusEl) setFocus(pt);
      }
    } else {
      lastModalEl = null;
      if (md === 'feed' && focusEl) setFocus(null);
    }
    lap('foco-aviso');
    if (focusEl) placeRing();
    if (md === 'grid') autoRetry();
    paintCtl(md);
    lap('ctl');
    if (!T.n && navEl && navEl.parentNode) T.n = now();
    if (!T.l && getList()) T.l = now();
    if (md === 'grid' && !navOpen() && !searchEl && !dlgEl && !diagEl && !readEl && !m) {
      // resultados chegam depois das abas: ate a pessoa mexer, o foco vai para o primeiro video
      var onTile = focusEl && alive(focusEl) && /\/(video|photo)\/|\/@/.test(focusEl.getAttribute('href') || '');
      if (!focusEl || !alive(focusEl) || (!gridMoved && !onTile)) { var f = firstTile(gridTargets()); if (f && f !== focusEl) setFocus(f); }
    }
    lap('grade');
    if (!isReady && (!COLD || m || (md === 'feed' ? T.l && now() - T.l > 2500 : document.readyState !== 'loading' && T.b && now() - T.b > 1500) || now() > 6000)) markReady();
    if (!loadFallbackDone && !dlgEl && !diagEl && !readEl &&
        (location.pathname === '/' || location.pathname === '/foryou' || location.pathname === '/following') &&
        now() - T.s > 15000 && !getList() && !$('video') && !m && !loginPage() && gridTargets().length < 3) {
      loadFallbackDone = true;
      openDialog('O TikTok não carregou nesta TV', [['Recarregar', reload], ['Diagnóstico', openDiag], ['Fechar', null]], 0);
    }
    photoTick(md);
    liveTick(md);
    lap('foto-live');
    paintLoad(md, m);
    lap('bolinhas');
    if (md === 'grid' && beat % 2 === 0) eagerGrid();
    lap('miniaturas');
    if (heldN) releaseCurrent();
    if (md !== cornerMd) { cornerMd = md; cornerUntil = now() + 6000; }
    if ((md === 'feed' || md === 'viewer') && beat % 4 === 3 && !m && now() < cornerUntil) cleanCorner();
    lap('canto');
    if (beat % 2 === 1) keepPlaying();           // a cada 1 s
    lap('tocando');
    if (logicalOn && beat % 4 === 2) logicalTags();   // Chromium 85: folhas novas do TikTok
    if (++beat % 4 === 0) sample();             // a cada 2 s
    if (beat % 2 === 0) { paintPerf(); paintDiag(); }
  }
  // ---------- carregando ----------
  var loadEl = null, loadSince = 0, loadDone = '', urlAt = 0;
  function gridHasContent() {
    var root = $('main') || document, imgs = $$('img', root), vh = window.innerHeight, n = 0;
    for (var i = 0; i < imgs.length && n < 2; i++) {
      var im = imgs[i];
      if (!im.complete || !im.naturalWidth) continue;
      var r = im.getBoundingClientRect();
      if (r.width >= 90 && r.bottom > 0 && r.top < vh) n++;
    }
    if (n >= 2) return true;
    // pagina sem imagens (lista de texto, "nenhum resultado"): vale se nao ha esqueleto carregando
    return !imgs.length && !$('[class*="Skeleton"],[class*="skeleton"]', root) && $$('a[href],button', root).length > 4;
  }
  function needLoad(md, m) {
    if (!isReady || m || menuEl || searchEl || dlgEl || diagEl || readEl || navOpen()) return false;
    if (md === 'grid') {
      if (loadDone === location.href) return false;
      if (gridHasContent() || now() - urlAt > 12000) { loadDone = location.href; return false; }
      return true;
    }
    return false;                                  // no video: o TikTok mostra as bolinhas dele no centro
  }
  function paintLoad(md, m) {
    var need = needLoad(md, m);
    if (need) { var tl = $('[class*="StyledLoading"]'); if (tl && shown(tl)) need = false; }   // a do TikTok ja esta na tela
    if (need && !loadSince) loadSince = now();
    if (!need) loadSince = 0;
    var show = need && now() - loadSince > 350;     // carregamento rapido nem pisca
    if (show && !loadEl && document.body) {
      loadEl = document.createElement('div'); loadEl.id = 'ttf-load';
      loadEl.appendChild(document.createElement('i')); loadEl.appendChild(document.createElement('i'));
    }
    if (!loadEl) return;
    if (show && !loadEl.parentNode) document.body.appendChild(loadEl);
    var d = show ? 'block' : 'none';
    if (loadEl.style.display !== d) loadEl.style.display = d;
  }
  // grade (busca, perfil...): as miniaturas das proximas linhas carregam antes de chegar nelas
  function eagerGrid() {
    var imgs = $$('img', $('main') || document), vh = window.innerHeight;
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (im.getAttribute('data-ttf-e')) continue;
      var r = im.getBoundingClientRect();
      if (r.top > vh * 3 || r.bottom < -vh) continue;
      if (im.loading === 'lazy' || im.getAttribute('loading') === 'lazy') im.loading = 'eager';
      im.decoding = 'async';
      im.setAttribute('data-ttf-e', '1');
      if (r.top < vh) preconnect(im.currentSrc || im.src);
    }
  }

  // "Algo deu errado": tenta de novo sozinho, no maximo 3 vezes e cada vez mais espacado
  var beat = 0, retries = 0, retryAt = 0;
  function autoRetry() {
    if (retries >= 3 || now() < retryAt || !navigator.onLine) return;
    var b = $$('main button').filter(function (e) { return /^(atualizar|tentar novamente|tente novamente|recarregar|refresh|reload|retry|try again|reintentar)$/i.test(e.textContent.trim()) && shown(e); })[0];
    if (!b) return;
    retryAt = now() + [5000, 15000, 40000][retries++];
    b.click();
  }
  window.addEventListener('offline', function () { toast('Sem internet. O vídeo volta quando a conexão voltar.', 6000); });
  window.addEventListener('online', function () { hideToast(); var v = currentVideo(); if (v && v.paused && !userPaused && !searchEl && mode() === 'feed') playIt(v); });
  // ---------- o video atual nao para sozinho ----------
  // Na TV o TikTok as vezes pausa o video novo logo depois de comecar (o player dele perde o passo
  // com a troca rapida ou a TV barra o som automatico). Pausa que a pessoa nao pediu volta a tocar.
  var resumes = 0, resumeV = null, resumeAt0 = 0, resumeN = 0, soundTold = false;
  function canResume(v) {
    if (!v || !alive(v) || v.ended || v.error || v !== currentVideo()) return false;
    if (userPaused || document.hidden || !navigator.onLine || searchEl || menuEl || diagEl || readEl || dlgEl) return false;
    if (prepAt && now() - prepAt < 900) return false;   // trocando de video
    if (isFinite(v.duration) && v.duration > 0 && v.duration - v.currentTime < 0.4) return false;   // fim do video
    var md = mode();
    if (md !== 'feed' && md !== 'viewer') return false;
    return !navOpen() && !modal(md);              // o mais caro por ultimo
  }
  function resume(v) {
    if (v !== resumeV || now() - resumeAt0 > 10000) { resumeV = v; resumeAt0 = now(); resumeN = 0; }
    if (++resumeN > 4) return;                   // o TikTok insiste: nao briga com ele
    resumes++;
    if (played.indexOf(v) < 0) { played.push(v); if (played.length > 6) played.shift(); }
    var p = v.play();
    if (p && p.catch) p.catch(function (e) {
      if (!e || e.name !== 'NotAllowedError' || v.muted) return;
      v.muted = true; playIt(v);                 // a TV barrou o som automatico: toca sem som
      if (!soundTold) { soundTold = true; toast('A TV bloqueou o som automático. Aperte OK e depois Som para ligar.', 4000); }
    });
  }
  document.addEventListener('pause', function (e) {
    var v = e.target;
    if (!v || v.tagName !== 'VIDEO' || v !== currentVideo()) return;   // pausas dos de fora (inclusive as nossas) nao contam
    setTimeout(function () { if (v.paused && canResume(v)) resume(v); }, 150);
  }, true);
  function keepPlaying() {                       // o TikTok troca o elemento do video: confere o atual tambem
    pauseGhosts();
    var v = currentVideo();
    if (!v) return;
    if (mode() === 'feed') noLoop(v);
    if (TIZEN && !v.paused && mode() === 'feed') {
      // na TV so um video toca: outro tocando escondido disputa o decodificador com o da tela
      var vs = document.getElementsByTagName('video');
      for (var i = 0; i < vs.length; i++) if (vs[i] !== v && !vs[i].paused && !vs[i].closest(OUR_UI)) { try { vs[i].pause(); } catch (e) {} }
    }
    if (v.paused && v.readyState >= 1 && canResume(v)) resume(v);
  }

  // fora da tela, o decodificador fica livre
  var hiddenPaused = null;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      var cv = currentVideo();
      if (cv && !cv.paused) hiddenPaused = cv;
      var vs = document.getElementsByTagName('video');
      for (var i = 0; i < vs.length; i++) if (!vs[i].paused) { try { vs[i].pause(); } catch (e) {} }
    } else if (hiddenPaused) {
      if (alive(hiddenPaused) && !userPaused) playIt(hiddenPaused);
      hiddenPaused = null;
    }
  });
  // Mede quanto tempo apos o video tocar os controles (curtir/autor) aparecem
  var infoMs = [], lastInfoVideo = null, infoTimer = null;
  function measureInfo(v) {
    if (v === lastInfoVideo) return;
    lastInfoVideo = v;
    clearInterval(infoTimer);
    var t0 = now(), item = (v.closest && v.closest('article')) || currentItem();
    function check() {
      var lk = (item && $(LIKE, item)) || inCurrent(LIKE);
      var au = (item && $(AUTHOR, item)) || inCurrent(AUTHOR);
      if (shown(lk) && shown(au)) {
        preconnectAvatar(item);
        infoMs.push(Math.round(now() - t0));
        if (infoMs.length > 5) infoMs.shift();
        clearInterval(infoTimer); infoTimer = null;
        return true;
      }
      if (now() - t0 >= 10000) { clearInterval(infoTimer); infoTimer = null; return true; }
      return false;
    }
    if (!check()) infoTimer = setInterval(check, 250);
  }
  // Tela de abertura: esconde o TikTok montando a pagina aos pedacos; sai quando o primeiro video toca
  var isReady = false;
  function markReady() {
    if (isReady || !document.documentElement) return;
    isReady = true;
    document.documentElement.setAttribute('data-ready', '1');
    try { sessionStorage.setItem('ttf.boot', '1'); } catch (e0) { /* sem storage */ }
    if (prevTrail && prevTrail.length) setTimeout(function () { toast('O app fechou sozinho da última vez. Opções → Diagnóstico mostra o que houve antes.', 6000); }, 1500);
    var first = false;
    try { first = !sessionStorage.getItem('ttf.hi'); sessionStorage.setItem('ttf.hi', '1'); } catch (e) { /* sem storage */ }
    if (first) toast('TikTizen ' + VERSION + '\n▲▼ trocar   ·   OK controles   ·   ◄ ou Voltar: menu', 4500);
  }
  var lastMuteV = null, lastMuted = null;
  document.addEventListener('volumechange', function (e) {
    var v = e.target;
    if (!v || v.tagName !== 'VIDEO' || v !== currentVideo()) return;
    if (v === lastMuteV && v.muted === lastMuted) return;
    var prevV = lastMuteV;
    lastMuteV = v;
    lastMuted = v.muted;
    if (!ctlFull && prevV === v) toast(v.muted ? 'Som desligado' : 'Som ligado', 1500);
  }, true);
  document.addEventListener('playing', function (e) {
    if (!T.v) T.v = now();
    markReady();
    if (e.target && e.target.tagName === 'VIDEO') {
      var v = e.target, art = (v.closest && v.closest('article')) || null;
      if (v !== currentVideo()) return;          // video de fundo/pre-carregado nao conta
      lastMuteV = v; lastMuted = v.muted;
      preconnect(v.currentSrc || v.src);
      preconnectAvatar(art);
      eagerMedia(art);
      applySubs(v);
      measureInfo(v);
    }
  }, true);

  // O modulo pode rodar antes de existir a pagina: estilo assim que houver <html>, barra assim que houver <body>
  injectCss();
  if (window.MutationObserver && !document.body) {
    var early = new MutationObserver(function () {
      if (document.documentElement) injectCss();
      if (document.body) { early.disconnect(); tick(); }
    });
    early.observe(document, { childList: true, subtree: true });
  }
  // o ciclo roda no comeco de um quadro: as medidas que ele le (posicao dos itens) saem do mesmo calculo de
  // layout que a tela ja ia fazer, em vez de forcar um calculo extra no meio do trabalho do TikTok
  var tickWait = 0;
  setInterval(function () {
    if (!window.requestAnimationFrame) { tick(); return; }
    if (tickWait && now() - tickWait < 400) return;
    var my = tickWait = now();
    requestAnimationFrame(function () { if (tickWait === my) { tickWait = 0; tick(); } });
    setTimeout(function () { if (tickWait === my) { tickWait = 0; tick(); } }, 350);   // quadro atrasado demais: roda assim mesmo
  }, 500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();
