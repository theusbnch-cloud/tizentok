try {
  window.__adp = [];
  var op0 = JSON.parse;
  JSON.parse = function (s) {
    var j = op0.apply(this, arguments);
    if (typeof s === 'string' && s.indexOf('"isAd":true') >= 0 && window.__adp.length < 6) {
      (function walk(o, d) { if (!o || typeof o !== 'object' || d < 0) return; if (o.isAd === true && o.author) { window.__adp.push({ au: o.author.uniqueId, desc: String(o.desc || '').slice(0, 50), keys: Object.keys(o).filter(function (k) { return /ad|commerce|promot|anchor/i.test(k); }).join(',') }); return; } for (var k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], d - 1); })(j, 6);
    }
    return j;
  };
  var oj0 = Response.prototype.json;
  Response.prototype.json = function () { return oj0.apply(this, arguments).then(function (j) { try { (function walk(o, d) { if (!o || typeof o !== 'object' || d < 0) return; if (o.isAd === true && o.author && window.__adp.length < 8) { window.__adp.push({ via: 'fetch', au: o.author.uniqueId, desc: String(o.desc || '').slice(0, 50), keys: Object.keys(o).filter(function (k) { return /ad|commerce|promot|anchor/i.test(k); }).join(',') }); return; } for (var k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], d - 1); })(j, 6); } catch (e) {} return j; }); };
} catch (e) {}
