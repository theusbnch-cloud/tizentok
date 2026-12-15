(function () {
  var out = [];
  [].forEach.call(document.querySelectorAll('body *'), function (e) {
    var cs = getComputedStyle(e); var r = e.getBoundingClientRect();
    if (r.width < 20 || r.width > 300 || r.height < 15 || r.height > 200) return;
    if (r.left < 700 || r.left > 1500 || r.top < 300 || r.top > 700) return;
    var b = cs.borderTopColor + ' ' + cs.borderTopWidth + ' / ' + cs.outlineColor + ' ' + cs.outlineWidth + ' ' + cs.outlineStyle + ' / ' + cs.boxShadow.slice(0, 40);
    if (!/254, 44, 85|255, 59, 92|rgb\(2[45]\d, [0-9]{1,2}, [0-9]{2}/.test(b)) return;
    out.push({ tag: e.tagName, id: e.id, cls: String(e.className).slice(-50), r: [r.left, r.top, r.width, r.height].map(Math.round), b: b, focus: document.activeElement === e, disp: cs.display, txt: (e.textContent || '').slice(0, 30) });
  });
  return { out: out.slice(0, 8), active: document.activeElement && (document.activeElement.tagName + '.' + String(document.activeElement.className).slice(-40)) };
})()
