(function () {
  var all = document.querySelectorAll('img'), vis = [];
  [].forEach.call(all, function (im) { var b = im.getBoundingClientRect(); if (b.width >= 90 && b.bottom > 0 && b.top < innerHeight) vis.push({ w: Math.round(b.width), c: im.complete, nw: im.naturalWidth, inMain: !!im.closest('main'), lz: im.loading, src: String(im.currentSrc || im.src).slice(0, 60) }); });
  var ld = document.getElementById('ttf-load');
  var pics = document.querySelectorAll('picture source').length;
  var bgs = [].filter.call(document.querySelectorAll('main div, div[class*="DivContainer"]'), function (d) { var s = getComputedStyle(d).backgroundImage; return s && s !== 'none' && /url/.test(s); }).length;
  return { main: !!document.querySelector('main'), imgs: all.length, vis: vis.slice(0, 6), nVis: vis.length, pics: pics, bgs: bgs, load: ld && ld.style.display, ttf: window.__ttf && window.__ttf.state().mode };
})()
