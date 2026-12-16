(function () {
  var out = [];
  [].forEach.call(document.querySelectorAll('body *'), function (e) {
    if (e.children.length > 2) return;
    var t = (e.textContent || '').trim(); if (!t || t.length > 60) return;
    var b = e.getBoundingClientRect(); if (b.width < 1 || b.height < 1 || b.left > 700 || b.top > 140) return;
    var cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) return;
    var p = [], x = e; for (var i = 0; i < 5 && x; i++, x = x.parentElement) p.push(x.tagName + (x.id ? '#' + x.id : '') + '.' + String(x.className && x.className.baseVal != null ? x.className.baseVal : x.className).replace(/css-[a-z0-9]+-[a-z0-9]+--/g, '').slice(0, 40) + (x.getAttribute && x.getAttribute('data-e2e') ? '[' + x.getAttribute('data-e2e') + ']' : ''));
    out.push(Math.round(b.left) + ',' + Math.round(b.top) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height) + ' op' + cs.opacity + ' "' + t.slice(0, 40) + '" ' + p.join(' < '));
  });
  return out.slice(0, 15);
})()
