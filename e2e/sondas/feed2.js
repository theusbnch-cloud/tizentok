(function () {
  function cls(e) { return String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).replace(/css-\w+-\w+--/g, '').slice(0, 50); }
  function chain(e, n) { var c = []; for (var i = 0; e && i < n; i++, e = e.parentElement) c.push((e.tagName || '') + '.' + cls(e) + (e.getAttribute && e.getAttribute('data-e2e') ? '[' + e.getAttribute('data-e2e') + ']' : '')); return c; }
  var out = {};
  var g = document.querySelector('[class*="DivGuideContainer"]');
  out.guia = g ? { txt: g.textContent.slice(0, 80), chain: chain(g, 3), html: g.outerHTML.replace(/css-\w+-\w+--/g, '').slice(0, 300) } : null;
  var pc = document.querySelector('[class*="DivVideoProgressContainer"]');
  out.prog = pc ? chain(pc, 6) : null;
  var ps = document.querySelector('[data-e2e="anchoring-progress-bar"]');
  out.prog2 = ps ? chain(ps, 5) : null;
  out.ctl = [].filter.call(document.querySelectorAll('*'), function (e) { return /^\d(\.\d+)?x$/.test((e.textContent || '').trim()) && e.children.length < 2; }).slice(0, 1).map(function (e) { return chain(e, 8); });
  var arts = document.querySelectorAll('article');
  out.live = [].filter.call(arts, function (a) {
    var v = a.querySelector('video');
    return /(^|\s)LIVE(\s|$)/.test(a.innerText || '') || a.querySelector('[data-e2e*="live"],[href*="/live"]') || (v && /^blob:/.test(v.currentSrc || v.src || ''));
  }).map(function (a) { var v = a.querySelector('video'); return { top: Math.round(a.getBoundingClientRect().top), src: v ? (v.currentSrc || v.src || '').slice(0, 50) : '', txt: (a.innerText || '').replace(/\s+/g, ' ').slice(0, 120), e2e: [].map.call(a.querySelectorAll('[data-e2e]'), function (x) { return x.getAttribute('data-e2e'); }).slice(0, 20).join(','), html: a.outerHTML.replace(/css-\w+-\w+--/g, '').slice(0, 500) }; });
  var cur = [].filter.call(document.querySelectorAll('video'), function (v) { var r = v.getBoundingClientRect(); return r.top < 540 && r.bottom > 540; })[0];
  out.srcAtual = cur ? (cur.currentSrc || cur.src || '').slice(0, 60) : '';
  return out;
})()
