(function () {
  [].forEach.call(document.querySelectorAll('[class*="DivModalContainer"],[class*="TUXModal"]'), function (m) { m.remove(); });
  var c = document.getElementById('column-list-container'), a = c && c.querySelector('article');
  if (!window.__fake && a) {
    var d = document.createElement('div'); d.style.cssText = 'position:fixed;left:120px;top:40px;color:#fff;font-size:14px;z-index:50';
    var s = document.createElement('span'); s.textContent = 'Mouse Gamer'; d.appendChild(s);
    (document.querySelector('[data-e2e="anchoring-player-column"]') || a).appendChild(d); window.__fake = d;
    setInterval(function () { s.textContent = s.textContent === 'Mouse Gamer' ? 'Teclado RGB' : 'Mouse Gamer'; }, 1500);
    return 'criado';
  }
  var f = window.__fake;
  if (window.__ttfDbg) return 0;
  return { visivel: f ? getComputedStyle(f).visibility + '/' + getComputedStyle(f.firstChild).visibility : 'sem', escondidos: (window.__ttf.diag().match(/Canto de cima.*$/m) || [''])[0] };
})()
