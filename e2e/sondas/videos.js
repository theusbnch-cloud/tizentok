(function () {
  var arts = [].slice.call(document.querySelectorAll('article[data-e2e="recommend-list-item-container"]'));
  var cur = -1;
  arts.forEach(function (a, i) { var r = a.getBoundingClientRect(); if (r.top < 540 && r.bottom > 540) cur = i; });
  var vids = [].map.call(document.querySelectorAll('video'), function (v) {
    var a = v.closest('article'), b = 0;
    for (var k = 0; k < v.buffered.length; k++) b += v.buffered.end(k) - v.buffered.start(k);
    var src = v.currentSrc || v.src || (v.querySelector('source') || {}).src || '';
    return { art: a ? arts.indexOf(a) : 'fora', src: src ? src.slice(0, 5) : '', rs: v.readyState, ns: v.networkState, p: v.paused, t: +v.currentTime.toFixed(1), buf: +b.toFixed(1), w: v.videoWidth, pre: v.preload, loop: v.loop, mute: v.muted };
  });
  var m = performance.memory || {};
  return { cur: cur, arts: arts.length, artIds: arts.map(function (a) { return a.id.replace('one-column-item-', ''); }).join(','), vids: vids, heapMB: Math.round((m.usedJSHeapSize || 0) / 1048576), nos: document.getElementsByTagName('*').length, imgs: document.images.length,
    loaders: [].filter.call(document.querySelectorAll('[class*="Loading"],[class*="loading"],[class*="Spinner"],[class*="spinner"],[class*="Lottie"],[class*="lottie"]'), function (e) { return e.getClientRects().length; }).slice(0, 8).map(function (e) { var r = e.getBoundingClientRect(); return String(e.className).slice(-45) + ' [' + [r.left, r.top, r.width, r.height].map(Math.round) + '] ' + (e.closest('article') ? 'art' + arts.indexOf(e.closest('article')) : '') + ' op=' + getComputedStyle(e).opacity; }) };
})()
