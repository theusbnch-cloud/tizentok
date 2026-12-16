try {
  window.__probe = { items: [], parses: 0 };
  var AD = /(^|_)ad|Ad[A-Z]|^is_?ad|promot|commerce|sponsor|brand/i;
  function scan(j, src) {
    var budget = 3000;
    (function walk(o, d) {
      if (!o || typeof o !== 'object' || --budget < 0 || d < 0) return;
      if (o.video && o.author && o.id) {
        var r = { id: String(o.id).slice(-5), src: src, au: (o.author.uniqueId || '').slice(0, 14), keys: [] };
        for (var k in o) if (AD.test(k)) r.keys.push(k + '=' + JSON.stringify(o[k]).slice(0, 60));
        if (window.__probe.items.length < 80) window.__probe.items.push(r);
        return;
      }
      if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) walk(o[i], d - 1); return; }
      for (var k2 in o) if (o[k2] && typeof o[k2] === 'object') walk(o[k2], d - 1);
    })(j, 7);
  }
  var oj = Response.prototype.json;
  Response.prototype.json = function () { var u = this.url || ''; return oj.apply(this, arguments).then(function (j) { if (/item_list|recommend|preload/.test(u)) scan(j, 'fetch'); return j; }); };
  var op = JSON.parse;
  JSON.parse = function (s) { var j = op.apply(this, arguments); if (typeof s === 'string' && s.length > 2000 && s.indexOf('"author"') >= 0 && s.indexOf('bitrateInfo') >= 0) { window.__probe.parses++; scan(j, 'parse'); } return j; };
} catch (e) {}
try {
  window.__probe.fx = [];
  var of = window.fetch;
  window.fetch = function (u, init) {
    var s = typeof u === 'string' ? u : (u && u.url) || '';
    if (/tiktok\.com\/video\/tos|mime_type=video|v16-webapp-prime/.test(s) && window.__probe.fx.length < 20) {
      var h = init && init.headers, hs = '';
      try { hs = h ? JSON.stringify(h instanceof Headers ? Array.from(h.entries()) : h).slice(0, 120) : ''; } catch (e) {}
      var R = typeof u !== 'string' ? u : null; window.__probe.fx.push({ rq: R ? [R.credentials, R.mode, R.cache, R.referrerPolicy, JSON.stringify(Array.from(R.headers.entries())).slice(0, 120)].join(' ') : '',  t: Math.round(performance.now()), path: s.split('?')[0].slice(-12), q: s.length, cred: init && init.credentials, mode: init && init.mode, cache: init && init.cache, h: hs, req: typeof u !== 'string' });
    }
    return of.apply(this, arguments);
  };
} catch (e) {}
