(function () {
  var arts = document.querySelectorAll('article[data-e2e="recommend-list-item-container"]'), ids = [];
  for (var i = 0; i < Math.min(arts.length, 4); i++) {
    var a = arts[i], hit = [];
    [].forEach.call(a.querySelectorAll('*'), function (e) { [].forEach.call(e.attributes, function (at) { var m = /\d{18,20}/.exec(at.value); if (m && hit.length < 4) hit.push(e.tagName + '@' + at.name + '=' + at.value.slice(0, 70)); }); });
    var im = a.querySelector('img'); ids.push({ i: i, hit: hit, img: im ? im.src.split('?')[0].slice(-30) : '', poster: (a.querySelector('video') || {}).poster || '' });
  }
  return { fx: window.__probe.fx, arts: ids };
})()
