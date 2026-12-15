(function () {
  function cls(e) { return String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).replace(/css-\w+-\w+--/g, '').slice(0, 60); }
  function chain(e, n) { var c = []; for (var i = 0; e && i < n; i++, e = e.parentElement) c.push((e.tagName || '') + '.' + cls(e) + (e.getAttribute && e.getAttribute('data-e2e') ? '[' + e.getAttribute('data-e2e') + ']' : '')); return c; }
  function rect(e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }
  var out = {};
  out.tema = { html: [].map.call(document.documentElement.attributes, function (a) { return a.name + '=' + a.value.slice(0, 40); }), body: document.body.className.slice(0, 80),
    ls: Object.keys(localStorage).filter(function (k) { return /theme|dark|color/i.test(k); }).map(function (k) { return k + '=' + String(localStorage.getItem(k)).slice(0, 60); }),
    ck: document.cookie.split(';').filter(function (c) { return /theme|dark/i.test(c); }), claro: matchMedia('(prefers-color-scheme: light)').matches, bg: getComputedStyle(document.body).backgroundColor };
  // barra de controle do player do TikTok (texto 1.0x)
  out.controles = [].filter.call(document.querySelectorAll('div,span,p'), function (e) { return !e.children.length && /^\d\.\d+x$/.test(e.textContent.trim()); }).slice(0, 2).map(function (e) { return { r: rect(e), chain: chain(e, 9) }; });
  // barras de progresso
  out.progresso = [].filter.call(document.querySelectorAll('[class*="Progress"],[class*="SeekBar"],[class*="Slider"],[role="slider"],[role="progressbar"]'), function (e) { return e.getClientRects().length; }).slice(0, 8).map(function (e) { return { c: cls(e), e2e: e.getAttribute('data-e2e'), r: rect(e), op: getComputedStyle(e).opacity, vis: getComputedStyle(e).visibility }; });
  // carregamentos visiveis
  out.loaders = [].filter.call(document.querySelectorAll('[class*="oading"],[class*="pinner"],[class*="ottie"],[role="progressbar"],[data-e2e*="loading"]'), function (e) { var r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight; }).slice(0, 10).map(function (e) { return { c: cls(e), r: rect(e), chain: chain(e.parentElement, 4), op: getComputedStyle(e).opacity }; });
  // itens do feed: lives
  var arts = document.querySelectorAll('#column-list-container > article, article');
  out.itens = [].map.call(arts, function (a, i) {
    var live = a.querySelector('[data-e2e*="live"],[class*="Live"],[href*="/live"]');
    var r = a.getBoundingClientRect();
    return { i: i, top: Math.round(r.top), live: live ? (live.getAttribute('data-e2e') || cls(live)) : '', video: !!a.querySelector('video'), e2e: [].map.call(a.querySelectorAll('[data-e2e]'), function (x) { return x.getAttribute('data-e2e'); }).filter(function (x, j, l) { return l.indexOf(x) === j; }).slice(0, 25).join(',') };
  }).filter(function (x) { return Math.abs(x.top) < 3000; });
  return out;
})()
