(function () {
  var d = document.querySelector('[data-e2e="anchoring-description-layer"]'); if (!d) return null;
  var out = [];
  (function walk(e, dep) { if (dep > 9 || out.length > 40) return; var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    out.push(new Array(dep + 1).join(' ') + e.tagName + '.' + String(e.className).replace(/css-\w+-7937d88b--/g, '').slice(0, 40) + ' [' + [r.left, r.top, r.width, r.height].map(Math.round) + '] ' + cs.display + ' ' + cs.position + ' w=' + cs.width + ' clamp=' + cs.webkitLineClamp + ' ov=' + cs.overflow + (e.children.length ? '' : ' "' + (e.textContent || '').slice(0, 40) + '"'));
    [].forEach.call(e.children, function (c) { walk(c, dep + 1); }); })(d, 0);
  return out;
})()
