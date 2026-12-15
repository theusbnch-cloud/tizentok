(function () {
  var seen = {};
  [].forEach.call(document.querySelectorAll('#column-list-container *, [data-e2e="anchoring-player-column"] *, main *'), function (e) {
    var c = typeof e.className === 'string' ? e.className : (e.className && e.className.baseVal) || '';
    c.split(/\s+/).forEach(function (t) { t = t.replace(/^css-[a-z0-9]+-[a-z0-9]+--/, ''); if (/load|spin|lottie|buffer|wait|dot|circle|indicator|progress/i.test(t)) seen[t] = (seen[t] || 0) + 1; });
  });
  return seen;
})()
