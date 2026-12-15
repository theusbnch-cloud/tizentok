(function () {
  var n = document.getElementById('ttf-nav'); if (!n) return null;
  var out = [].map.call(n.querySelectorAll('.logo svg'), function (g) {
    var fills = {}; [].forEach.call(g.querySelectorAll('*'), function (e) { var f = e.getAttribute('fill') || getComputedStyle(e).fill; fills[f] = (fills[f] || 0) + 1; });
    var r = g.getBoundingClientRect();
    return { cls: g.getAttribute('class'), vb: g.getAttribute('viewBox'), r: [r.left, r.top, r.width, r.height].map(Math.round), disp: getComputedStyle(g).display, fills: fills, html: g.outerHTML.slice(0, 300) };
  });
  var src = document.querySelector('[data-e2e="tiktok-logo"] svg');
  return { ours: out, srcVb: src && src.getAttribute('viewBox'), srcHtml: src && src.outerHTML.slice(0, 500) };
})()
