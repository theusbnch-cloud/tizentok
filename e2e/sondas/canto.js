(function () {
  [].forEach.call(document.querySelectorAll('[class*="DivModalContainer"],[class*="TUXModal"]'), function (m) { m.remove(); });
  var col = document.querySelector('[data-e2e="anchoring-player-column"]');
  if (!window.__fakeOn && col) {
    window.__fakeOn = 1; var words = ['Mouse Gamer', 'Teclado RGB', 'Fone sem fio'], k = 0;
    function make() {
      var old = document.querySelector('.css-abc123-7937d88b--DivSearchHint'); if (old) old.remove();
      var d = document.createElement('div'); d.className = 'css-abc123-7937d88b--DivSearchHint e1abc'; d.style.cssText = 'position:fixed;left:120px;top:40px;color:#fff;font-size:14px;z-index:50';
      var sp = document.createElement('span'); sp.textContent = words[k++ % 3]; d.appendChild(sp); col.appendChild(d);
    }
    make(); setInterval(make, 1500);
    return 'criado';
  }
  var f = document.querySelector('.css-abc123-7937d88b--DivSearchHint');
  return { visivel: f ? getComputedStyle(f).visibility : 'sem', texto: f && f.textContent, escondidos: (window.__ttf.diag().match(/Canto de cima.*$/m) || [''])[0].slice(0, 160) };
})()
