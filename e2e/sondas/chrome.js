(function () {
  function info(q) { var e = document.querySelector(q); if (!e) return null; var cs = getComputedStyle(e), r = e.getBoundingClientRect(), pr = e.parentElement.getBoundingClientRect();
    return { pos: cs.position, left: cs.left, right: cs.right, ins: cs.getPropertyValue('inset-inline-end'), w: cs.width, r: [r.left, r.top, r.width, r.height].map(Math.round), par: [pr.left, pr.width].map(Math.round), pcls: String(e.parentElement.className).slice(-40) }; }
  var more = [].filter.call(document.querySelectorAll('button,span,div'), function (e) { return !e.children.length && /^(mais|more)$/i.test((e.textContent || '').trim()); }).slice(0, 2).map(function (e) { var r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { r: [r.left, r.top].map(Math.round), pos: cs.position, left: cs.left, pcls: String(e.parentElement.className).slice(-40) }; });
  var d = document.querySelector('[data-e2e="anchoring-description-layer"] [data-e2e*="desc"],[data-e2e="anchoring-description-layer"] [class*="Desc"]');
  return { desc: info('[data-e2e="anchoring-description-layer"]'), eng: info('[data-e2e="anchoring-engagement-vertical"]'), more: more, descTxt: d && [d.textContent.slice(0, 60), getComputedStyle(d).width, d.className.slice(-40)] };
})()
