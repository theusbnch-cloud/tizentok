'use strict';

const assert = require('assert');
const { load } = require('./env');

class SkipError extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'SkipError';
  }
}

function assertWithKey(env, fn) { fn(); }

function feedHtml() {
  return (
    '<div id="column-list-container" data-rect="0,0,1920,1080">' +
      '<article data-e2e="recommend-list-item-container" data-rect="0,0,1920,1080"><video></video></article>' +
      '<article data-e2e="recommend-list-item-container" data-rect="0,0,1920,1080"><video></video></article>' +
      '<article data-e2e="recommend-list-item-container" data-rect="0,0,1920,1080"><video></video></article>' +
    '</div>'
  );
}

const cases = [
  {
    name: 'a. Quality: JSON.parse rewrites bitrateInfo above ttf.cap',
    async fn() {
      const env = load('');
      try {
        await env.wait(300);
        const payload = {
          pad: 'x'.repeat(2100),
          item: {
            video: {
              bitrateInfo: [
                { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 2160, Height: 3840 } },
                { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 1440, Height: 2560 } },
                { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 1080, Height: 1920 } },
                { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 720, Height: 1280 } }
              ]
            }
          }
        };
        const raw = JSON.stringify(payload);
        assert.ok(raw.length > 2000, 'payload must exceed 2000 chars');

        const parsed = env.window.JSON.parse(raw);
        const capRaw = env.window.localStorage.getItem('ttf.cap');
        assert.ok(capRaw !== null, 'ttf.cap should be stored in localStorage');
        const cap = JSON.parse(capRaw);
        const list = parsed.item.video.bitrateInfo;
        assert.ok(Array.isArray(list) && list.length > 0, 'bitrateInfo should remain non-empty');
        for (const entry of list) {
          const h = Math.min(entry.PlayAddr.Width, entry.PlayAddr.Height);
          assert.ok(h <= cap, `entry height ${h} exceeds ttf.cap ${cap}`);
        }
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'b. Feed: pressing Back (10009) opens #ttf-nav rail',
    async fn() {
      const env = load(feedHtml(), '/foryou');
      try {
        await env.wait(200);
        env.key(10009);
        assertWithKey(env, () => {
          const nav = env.document.getElementById('ttf-nav');
          assert.ok(nav, '#ttf-nav should exist');
          assert.ok(nav.classList.contains('open'), '#ttf-nav should have class open');
        });
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'c. Login modal: QR is not auto-opened; Back clicks close button',
    async fn() {
      let qrClicked = false;
      let closeClicked = false;
      const html =
        '<div id="login-modal-parent" data-rect="560,200,800,600">' +
          '<div id="loginModalContentContainer" data-rect="560,200,800,600">' +
            '<div data-e2e="channel-item" data-rect="600,300,300,60">Use QR code</div>' +
            '<div data-e2e="channel-item" data-rect="600,380,300,60">Use phone</div>' +
          '</div>' +
          '<div data-e2e="modal-close-inner-button" data-rect="1300,210,40,40"></div>' +
        '</div>';

      const env = load(html, '/foryou', (win) => {
        const items = win.document.querySelectorAll('[data-e2e="channel-item"]');
        items[0].addEventListener('click', () => { qrClicked = true; });
        const closeBtn = win.document.querySelector('[data-e2e="modal-close-inner-button"]');
        closeBtn.addEventListener('click', () => { closeClicked = true; });
      });

      try {
        await env.wait(700);
        assert.strictEqual(qrClicked, false, 'guest login modal must NOT auto-open the QR (it spins forever on the TV)');
        env.key(10009);
        assertWithKey(env, () => {
          assert.strictEqual(closeClicked, true, 'Back should click modal close button');
        });
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'd. Generic dialog: focus ring, Right+OK clicks button, Back closes, Blue ignores menu',
    async fn() {
      let actionClicked = false;
      let closeClicked = false;
      const html =
        feedHtml() +
        '<div role="dialog" style="position:fixed" data-rect="600,300,700,400">' +
          '<button data-rect="650,600,200,60">Cancelar</button>' +
          '<button data-rect="1000,600,200,60">Excluir</button>' +
          '<button aria-label="Close" data-rect="1250,310,40,40"></button>' +
        '</div>';

      const env = load(html, '/foryou', (win) => {
        const btns = win.document.querySelectorAll('[role="dialog"] button');
        btns[0].addEventListener('click', () => { actionClicked = true; });
        btns[1].addEventListener('click', () => { actionClicked = true; });
        btns[2].addEventListener('click', () => { closeClicked = true; });
      });

      try {
        await env.wait(700);
        const ring = env.document.getElementById('ttf-ring');
        assert.ok(ring && ring.style.display === 'block', '#ttf-ring should be displayed');

        env.key(39);
        env.key(13);
        assertWithKey(env, () => {
          assert.strictEqual(actionClicked, true, 'Right then OK should click a dialog button');
        });

        env.key(10009);
        assertWithKey(env, () => {
          assert.strictEqual(closeClicked, true, 'Back should click Close button');
        });

        env.key(406);
        assert.strictEqual(env.document.getElementById('ttf-menu'), null, 'Blue must not open #ttf-menu while dialog is shown');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'e. Cookie banner: Back clicks Recusar inside open shadowRoot',
    async fn() {
      let recusarClicked = false;
      const html = '<tiktok-cookie-banner data-rect="0,900,1920,180"></tiktok-cookie-banner>';
      const env = load(html, '/foryou', (win) => {
        const banner = win.document.querySelector('tiktok-cookie-banner');
        const sr = banner.attachShadow({ mode: 'open' });
        sr.innerHTML =
          '<button data-rect="100,950,200,60">Recusar</button>' +
          '<button data-rect="400,950,200,60">Aceitar</button>';
        sr.querySelector('button').addEventListener('click', () => { recusarClicked = true; });
      });

      try {
        await env.wait(700);
        env.key(10009);
        assertWithKey(env, () => {
          assert.strictEqual(recusarClicked, true, 'Back should click Recusar in shadowRoot');
        });
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'f. Captcha: Back opens #ttf-dlg with 2 buttons, Back again closes it',
    async fn() {
      const html = '<div id="captcha-verify-container" data-rect="600,200,700,600"></div>';
      const env = load(html, '/foryou');
      try {
        await env.wait(700);
        env.key(10009);
        assertWithKey(env, () => {
          const dlg = env.document.getElementById('ttf-dlg');
          assert.ok(dlg, '#ttf-dlg should open on Back');
          assert.strictEqual(dlg.querySelectorAll('.b').length, 2, '#ttf-dlg should have 2 buttons');
        });

        env.key(10009);
        assertWithKey(env, () => {
          assert.strictEqual(env.document.getElementById('ttf-dlg'), null, 'second Back should close #ttf-dlg');
        });
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'g. Dialog without close button: Back sends one Escape; a second Back offers a way out',
    async fn() {
      const env = load(feedHtml() + '<div role="dialog" style="position:fixed" data-rect="600,300,700,400"><button data-rect="650,600,200,60">Ok</button></div>', '/foryou');
      try {
        let esc = 0;
        env.document.addEventListener('keydown', (e) => { if (e.keyCode === 27) esc++; });
        await env.wait(700);
        env.key(10009);
        await env.wait(500);
        assert.ok(esc >= 1, 'Escape must reach the page');
        const nav = env.document.getElementById('ttf-nav');
        assert.ok(!nav || !nav.classList.contains('open'), 'our Escape must not open #ttf-nav');
        env.key(10009);                          // segundo Voltar: o aviso nao fechou, oferece saida
        await env.wait(100);
        const dlg = env.document.getElementById('ttf-dlg');
        assert.ok(dlg && /não fecha/.test(dlg.textContent), 'second Back should offer a way out');
        assert.strictEqual(dlg.querySelectorAll('.b').length, 3, 'three exits');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'h. Perf panel: Red (403) creates #ttf-perf with expected text',
    async fn() {
      const env = load(feedHtml(), '/foryou');
      try {
        await env.wait(200);
        env.key(403);
        assertWithKey(env, () => {
          const perf = env.document.getElementById('ttf-perf');
          assert.ok(perf, '#ttf-perf should be created');
          assert.ok(perf.textContent.includes('TikTizen'), '#ttf-perf should contain TikTizen');
          assert.ok(perf.textContent.includes('Info do vídeo'), '#ttf-perf should contain Info do vídeo');
        });
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'k. A non-floating role=dialog in the page is not treated as a modal; Down still changes video',
    async fn() {
      const env = load(feedHtml() + '<div role="dialog" data-rect="600,300,700,400"><button data-rect="650,600,200,60">x</button></div>', '/foryou');
      try {
        await env.wait(700);
        const ring = env.document.getElementById('ttf-ring');
        assert.ok(!ring || ring.style.display !== 'block', 'focus ring must stay hidden');
        env.key(406);
        await env.wait(100);
        assert.ok(env.document.getElementById('ttf-menu'), 'Blue opens our menu, so no modal is detected');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'n. A TikTok modal that is closing (transition exiting / opacity 0) is not a modal; the remote stays on the feed',
    async fn() {
      const html = feedHtml() +
        '<div class="TUXModal-overlay" data-transition-status="exiting" style="position:fixed" data-rect="0,0,1920,1080">' +
          '<div class="TUXModal" role="dialog" aria-modal="true" data-rect="740,300,440,320"><div data-rect="760,320,200,40">Legendas</div><button data-rect="760,500,300,50">Traduzir</button></div>' +
        '</div>' +
        '<div style="opacity:0"><div class="TUXModal" role="dialog" aria-modal="true" data-rect="740,300,440,320"><button data-rect="760,500,300,50">Fechar</button></div></div>';
      const env = load(html, '/foryou');
      try {
        await env.wait(700);
        env.key(406);
        await env.wait(100);
        assert.ok(env.document.getElementById('ttf-menu'), 'Blue opens our menu, so no modal is detected');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'o. Verification slider: Right moves the piece with a continuous drag, OK releases, Back undoes without sending',
    async fn() {
      const html = feedHtml() +
        '<div class="TUXModal captcha-verify-container" role="dialog" style="position:fixed" data-rect="706,282,380,400">' +
          '<div id="captcha-verify-container-main-page" data-rect="706,282,380,400">' +
            '<button id="captcha_close_button" aria-label="Fechar" data-rect="1040,300,30,30">x</button>' +
            '<div class="track" data-rect="730,560,330,40"><div draggable="true" data-rect="730,560,64,40">' +
              '<button id="captcha_slide_button" class="secsdk-captcha-drag-icon" aria-disabled="true" data-rect="730,560,64,40">&gt;</button>' +
            '</div></div>' +
          '</div></div>';
      const env = load(html, '/foryou');
      try {
        const ev = [];
        ['mousedown', 'mousemove', 'mouseup'].forEach((t) => env.document.addEventListener(t, (e) => ev.push([t, e.clientX, e.clientY])));
        await env.wait(700);
        for (let i = 0; i < 4; i++) { env.key(39); await env.wait(60); }
        await env.wait(300);
        assert.ok(ev.length > 4 && ev[0][0] === 'mousedown', 'drag starts with mousedown: ' + JSON.stringify(ev.slice(0, 2)));
        assert.ok(!ev.some((x) => x[0] === 'mouseup'), 'no release before OK');
        const x0 = ev[0][1], moves = ev.filter((x) => x[0] === 'mousemove');
        const last = moves[moves.length - 1][1];
        assert.ok(last - x0 > 10 && last - x0 <= 330 - 64 + 2, 'piece moved right inside the track: ' + (last - x0));
        assert.ok(moves.length >= 8, 'movement is continuous, not a jump: ' + moves.length + ' moves');
        const ys = moves.map((x) => x[2]);
        assert.ok(Math.max.apply(null, ys) - Math.min.apply(null, ys) < 6, 'vertical wobble stays small');
        env.key(13); await env.wait(400);
        const up = ev.filter((x) => x[0] === 'mouseup');
        assert.strictEqual(up.length, 1, 'OK releases once');
        assert.ok(Math.abs(up[0][1] - last) < 3, 'released where the piece is');
        // segunda tentativa: Voltar no meio desfaz (volta ao comeco antes de soltar)
        ev.length = 0;
        env.key(39); await env.wait(60); env.key(39); await env.wait(250);
        env.key(10009); await env.wait(700);
        const up2 = ev.filter((x) => x[0] === 'mouseup');
        assert.strictEqual(up2.length, 1, 'Back releases once');
        assert.ok(Math.abs(up2[0][1] - ev[0][1]) < 3, 'Back returns the piece to the start before releasing');
        assert.ok(!env.document.getElementById('ttf-dlg'), 'Back during a drag does not open the exit dialog');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'p. Auto-scroll on: Down skips a LIVE item in For You',
    async fn() {
      const html =
        '<div id="column-list-container" data-rect="0,0,1920,1080">' +
          '<article data-e2e="recommend-list-item-container" data-rect="0,0,1920,1080"><video></video></article>' +
          '<article data-e2e="recommend-list-item-container" data-rect="0,1080,1920,1080"><video></video><span data-rect="40,1120,60,24">LIVE</span></article>' +
          '<article data-e2e="recommend-list-item-container" data-rect="0,2160,1920,1080"><video></video></article>' +
        '</div>';
      let top = 0;
      const env = load(html, '/foryou', (w) => {
        w.localStorage.setItem('ttf.autoNext', 'true');
        Object.defineProperty(w.document.getElementById('column-list-container'), 'scrollTop', { get: () => top, set: (v) => { top = v; }, configurable: true });
      });
      try {
        await env.wait(700);
        env.key(40); await env.wait(200);
        assert.strictEqual(top, 2160, 'landed on the item after the live (scrollTop ' + top + ')');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'q. One video at a time: the next video gets its address only when Down makes it current',
    async fn() {
      const html =
        '<div id="column-list-container" data-rect="0,0,1920,1080">' +
          '<article data-e2e="recommend-list-item-container" data-rect="0,0,1920,1080"><video id="v1"></video></article>' +
          '<article data-e2e="recommend-list-item-container" data-rect="0,1080,1920,1080"><video id="v2"></video></article>' +
          '<article data-e2e="recommend-list-item-container" data-rect="0,2160,1920,1080"><video id="v3"></video></article>' +
        '</div>';
      let top = 0;
      const env = load(html, '/foryou', (w) => {
        w.localStorage.setItem('ttf.oneVideo2', 'true');
        Object.defineProperty(w.document.getElementById('column-list-container'), 'scrollTop', { get: () => top, set: (v) => { top = v; }, configurable: true });
      });
      try {
        await env.wait(700);
        const d = env.document;
        d.getElementById('v1').src = 'blob:https://www.tiktok.com/a';
        d.getElementById('v2').src = 'blob:https://www.tiktok.com/b';
        d.getElementById('v2').setAttribute('src', 'blob:https://www.tiktok.com/b');
        assert.ok(d.getElementById('v1').getAttribute('src'), 'the video on screen loads normally');
        assert.strictEqual(d.getElementById('v2').getAttribute('src'), null, 'the next video does not load yet');
        assert.strictEqual(d.getElementById('v2').src, 'blob:https://www.tiktok.com/b', 'the page still reads the address it set');
        env.key(40); await env.wait(900);
        assert.strictEqual(top, 1080, 'Down moved to the next video');
        assert.strictEqual(d.getElementById('v2').getAttribute('src'), 'blob:https://www.tiktok.com/b', 'the next video got its address');
        d.getElementById('v1').src = 'blob:https://www.tiktok.com/a';
        assert.ok(d.getElementById('v1').getAttribute('src'), 'an address already used passes straight through (list remounted)');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'r. Crash diary: after an unclean exit the Diagnostics screen lists the last actions',
    async fn() {
      const env = load(feedHtml(), '/foryou', (w) => {
        w.localStorage.setItem('ttf.clean', JSON.stringify('0'));
        w.localStorage.setItem('ttf.trail', JSON.stringify(['21:00:01 troca ▼ (memória 300 MB, vídeos 2)', '21:00:02 vídeo liberado (memória 340 MB)']));
      });
      try {
        await env.wait(700);
        const t = env.window.__ttf.diag();
        assert.ok(/fechou sozinha/.test(t), 'diagnostics mentions the crash');
        assert.ok(/21:00:02 vídeo liberado/.test(t), 'diagnostics shows the saved actions');
        assert.strictEqual(JSON.parse(env.window.localStorage.getItem('ttf.clean')), '0', 'this session is marked as running');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 's. Ads: feed items marked isAd are removed before TikTok sees the list',
    async fn() {
      const env = load('');
      try {
        await env.wait(300);
        const br = () => [{ CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 1080, Height: 1920 } }, { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 720, Height: 1280 } }];
        const item = (id, ad) => ({ id: id, isAd: ad, author: { uniqueId: 'a' + id }, video: { bitrateInfo: br() }, desc: 'x'.repeat(700) });
        const raw = JSON.stringify({ statusCode: 0, itemList: [item('1', false), item('2', true), item('3', false), item('4', true)] });
        const parsed = env.window.JSON.parse(raw);
        assert.strictEqual(JSON.stringify(Array.from(parsed.itemList, (i) => i.id)), '["1","3"]', 'ads removed, order kept');
        assert.strictEqual(env.window.__ttf.state().adsCut, 2, 'counted');
        env.window.localStorage.setItem('ttf.blockAds', 'false');
      } finally {
        env.close();
      }
      const env2 = load('', '/foryou', (w) => { w.localStorage.setItem('ttf.blockAds', 'false'); });
      try {
        await env2.wait(300);
        const br = () => [{ CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 1080, Height: 1920 } }, { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 720, Height: 1280 } }];
        const raw = JSON.stringify({ itemList: [{ id: '9', isAd: true, author: {}, video: { bitrateInfo: br() }, desc: 'y'.repeat(2100) }] });
        assert.strictEqual(env2.window.JSON.parse(raw).itemList.length, 1, 'option off: ads kept');
      } finally {
        env2.close();
      }
    }
  },
  {
    name: 'l. Birthday combobox in the login modal: OK opens it, arrows pick an option, Back closes only the list',
    async fn() {
      const html = feedHtml() +
        '<div id="loginModalContentContainer" style="position:fixed" data-rect="560,200,800,600">' +
          '<div role="combobox" aria-expanded="false" data-rect="600,400,120,50">M\u00eas' +
            '<div role="listbox" hidden data-rect="600,450,120,300"><div role="option" data-rect="600,450,120,40">Janeiro</div><div role="option" data-rect="600,490,120,40">Fevereiro</div></div>' +
          '</div>' +
          '<button data-rect="600,700,300,50" disabled>Avan\u00e7ar</button>' +
        '</div>';
      const env = load(html, '/foryou', (win) => {
        const cb = win.document.querySelector('[role="combobox"]'), lb = win.document.querySelector('[role="listbox"]');
        cb.addEventListener('click', () => { const open = cb.getAttribute('aria-expanded') === 'true'; cb.setAttribute('aria-expanded', open ? 'false' : 'true'); if (open) lb.setAttribute('hidden', ''); else lb.removeAttribute('hidden'); });
        Array.from(win.document.querySelectorAll('[role="option"]')).forEach((o) => o.addEventListener('click', (e) => { e.stopPropagation(); win.__picked = o.textContent; cb.setAttribute('aria-expanded', 'false'); lb.setAttribute('hidden', ''); }));
      });
      try {
        await env.wait(700);
        env.key(13);                              // OK no Mes: abre
        await env.wait(300);
        assert.strictEqual(env.document.querySelector('[role="combobox"]').getAttribute('aria-expanded'), 'true', 'OK opens the list');
        env.key(40); await env.wait(200);         // foco vai para as opcoes
        env.key(40); await env.wait(200);
        env.key(13); await env.wait(300);
        assert.ok(/Janeiro|Fevereiro/.test(env.window.__picked || ''), 'an option was picked: ' + env.window.__picked);
        env.key(13); await env.wait(300);         // reabre e fecha com Voltar
        env.key(10009); await env.wait(300);
        assert.strictEqual(env.document.querySelector('[role="combobox"]').getAttribute('aria-expanded'), 'false', 'Back closes only the list');
        assert.ok(env.document.getElementById('loginModalContentContainer'), 'modal stays');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'm. Login whose Pular does nothing: second Back hides it and the remote is free again',
    async fn() {
      const html = feedHtml() +
        '<div class="css-x-DivModalContainer" style="position:fixed" data-rect="0,0,1920,1080">' +
          '<div id="loginModalContentContainer" data-rect="740,250,440,560">' +
            '<div role="button" data-rect="1100,270,60,30">Pular</div><div role="button" data-rect="800,500,300,50">Usar c\u00f3digo QR</div>' +
          '</div></div>';
      const env = load(html, '/foryou');
      try {
        await env.wait(700);
        env.key(10009); await env.wait(400);      // Pular (nao faz nada)
        env.key(10009); await env.wait(400);      // ainda la: esconde
        const shell = env.document.querySelector('[class*="DivModalContainer"]');
        assert.strictEqual(shell.style.display, 'none', 'login container hidden');
        await env.wait(600);
        env.key(406); await env.wait(150);
        assert.ok(env.document.getElementById('ttf-menu'), 'remote is free: Blue opens our menu');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'i. Blue opens the options menu; Diagnóstico opens #ttf-diag; Back closes it',
    async fn() {
      const env = load(feedHtml(), '/foryou');
      try {
        await env.wait(700);
        env.key(406);
        await env.wait(100);
        const menu = env.document.getElementById('ttf-menu');
        assert.ok(menu, '#ttf-menu should open');
        const labels = Array.from(menu.children).map((c) => c.textContent);
        const idx = labels.indexOf('Diagnóstico');
        assert.ok(idx >= 0, 'menu should list Diagnóstico: ' + labels.join(' | '));
        for (let i = 0; i < idx; i++) env.key(40);
        env.key(13);
        await env.wait(1200);
        const diag = env.document.getElementById('ttf-diag');
        assert.ok(diag, '#ttf-diag should open');
        assert.ok(/[✓✗]/.test(diag.textContent), 'diagnostic should list selector checks');
        assert.ok(!env.document.getElementById('ttf-menu'), 'menu should close');
        env.key(10009);
        await env.wait(100);
        assert.ok(!env.document.getElementById('ttf-diag'), 'Back should close #ttf-diag');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'j. OK opens 9 player controls; the Som button toggles mute',
    async fn() {
      const env = load(feedHtml(), '/foryou');
      try {
        await env.wait(700);
        env.key(13);
        await env.wait(150);
        const ctl = env.document.getElementById('ttf-ctl');
        assert.ok(ctl && ctl.className === 'full', '#ttf-ctl should open full');
        const btns = ctl.querySelectorAll('.b');
        assert.strictEqual(btns.length, 9, 'nine buttons');
        const names = Array.from(btns).map((b) => b.textContent.trim());
        const si = names.findIndex((t) => /^(Som|Sem som)$/.test(t));
        assert.ok(si >= 0, 'sound button present: ' + names.join(' | '));
        const v = env.document.querySelector('#column-list-container article video');
        const before = v.muted;
        for (let i = 0; i < si; i++) env.key(39);
        env.key(13);
        await env.wait(100);
        assert.notStrictEqual(v.muted, before, 'mute should toggle');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 't. Safe codec: prefers H.264 30fps and avoids AV1/HEVC/60fps when enabled',
    async fn() {
      const makePayload = () => JSON.stringify({
        pad: 'x'.repeat(2100),
        item: {
          video: {
            bitrateInfo: [
              { CodecType: 'bytevc2', BitrateFPS: 30, PlayAddr: { Width: 1080, Height: 1920 } },
              { CodecType: 'bytevc1', BitrateFPS: 60, PlayAddr: { Width: 1080, Height: 1920 } },
              { CodecType: 'h264', BitrateFPS: 60, PlayAddr: { Width: 1080, Height: 1920 } },
              { CodecType: 'h264', BitrateFPS: 30, PlayAddr: { Width: 1080, Height: 1920 } }
            ]
          }
        }
      });
      const env1 = load('', '/foryou', (w) => {
        w.localStorage.setItem('ttf.safeCodec', 'true');
        w.localStorage.setItem('ttf.cap', '1080');
      });
      try {
        await env1.wait(200);
        const list = env1.window.JSON.parse(makePayload()).item.video.bitrateInfo;
        assert.strictEqual(list.length, 1, 'safe codec should keep only one matching entry');
        assert.strictEqual(list[0].CodecType, 'h264', 'safe codec should prefer h264');
        assert.strictEqual(list[0].BitrateFPS, 30, 'safe codec should prefer 30fps');
      } finally {
        env1.close();
      }
      const env2 = load('', '/foryou', (w) => {
        w.localStorage.setItem('ttf.safeCodec', 'false');
        w.localStorage.setItem('ttf.cap', '1080');
      });
      try {
        await env2.wait(200);
        const list = env2.window.JSON.parse(makePayload()).item.video.bitrateInfo;
        assert.ok(list.some((b) => b.BitrateFPS === 60), 'safe codec off should allow 60fps/HEVC entries');
      } finally {
        env2.close();
      }
    }
  },
  {
    name: 'u. Real TV memory: tizen.systeminfo populates diag() and triggers memHigh on LOW_MEMORY',
    async fn() {
      let memCb = null;
      const env = load(feedHtml(), '/foryou', (w) => {
        w.tizen = {
          systeminfo: {
            getTotalMemory: () => 1536 * 1048576,
            getAvailableMemory: () => 120 * 1048576,
            getCapability: (k) => (k === 'http://tizen.org/system/model_name' ? 'QN50Q60TAGXZD' : ''),
            addPropertyValueChangeListener: (prop, cb) => { if (prop === 'MEMORY') memCb = cb; }
          }
        };
      });
      try {
        await env.wait(200);
        const d = env.window.__ttf.diag();
        assert.ok(d.indexOf('QN50Q60TAGXZD') >= 0, 'diag should include TV model: ' + d);
        assert.ok(d.indexOf('120/1536 MB') >= 0, 'diag should include real TV RAM: ' + d);
        assert.strictEqual(typeof memCb, 'function', 'MEMORY listener should be registered');
        memCb({ status: 'LOW_MEMORY' });
        assert.strictEqual(env.window.__ttf.state().memHigh, true, 'LOW_MEMORY should set memHigh');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'v. Video cleanup: detached played video is purged and visibilitychange pauses all videos',
    async fn() {
      const env = load(feedHtml(), '/foryou');
      try {
        await env.wait(200);
        const d = env.document;
        const vs = d.querySelectorAll('#column-list-container article video');
        const v1 = vs[0], v2 = vs[1];
        let v1Paused = false, v1Loaded = false, v2Paused = false;
        Object.defineProperty(v1, 'paused', { get: () => true, configurable: true });
        v1.setAttribute('src', 'blob:https://www.tiktok.com/test1');
        v1.pause = () => { v1Paused = true; };
        v1.load = () => { v1Loaded = true; };
        env.key(415); // MediaPlay -> playIt(v1) tracks v1 in played[]
        v1.parentNode.removeChild(v1);
        await env.wait(1200);
        assert.strictEqual(v1Paused, true, 'detached video should be paused');
        assert.strictEqual(v1.getAttribute('src'), null, 'detached video src should be removed');
        assert.strictEqual(v1Loaded, true, 'detached video load() should be called');

        Object.defineProperty(v2, 'paused', { get: () => false, configurable: true });
        v2.pause = () => { v2Paused = true; };
        Object.defineProperty(d, 'hidden', { get: () => true, configurable: true });
        d.dispatchEvent(new env.window.Event('visibilitychange'));
        assert.strictEqual(v2Paused, true, 'visibilitychange hidden should pause all videos');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'w. Remote: seek repeat throttle and MediaStop (413)',
    async fn() {
      const env = load(feedHtml(), '/foryou');
      try {
        await env.wait(200);
        const v = env.document.querySelector('#column-list-container article video');
        let ct = 10, stopPaused = false;
        Object.defineProperty(v, 'duration', { get: () => 120, configurable: true });
        Object.defineProperty(v, 'currentTime', { get: () => ct, set: (x) => { ct = x; }, configurable: true });
        Object.defineProperty(v, 'paused', { get: () => false, configurable: true });
        v.pause = () => { stopPaused = true; };
        const sendRepeatRight = () => {
          const ev = new env.window.KeyboardEvent('keydown', { keyCode: 39, which: 39, key: 'ArrowRight', repeat: true, bubbles: true, cancelable: true });
          if (ev.keyCode !== 39) Object.defineProperty(ev, 'keyCode', { get: () => 39, configurable: true });
          if (ev.which !== 39) Object.defineProperty(ev, 'which', { get: () => 39, configurable: true });
          env.document.dispatchEvent(ev);
        };
        sendRepeatRight();
        sendRepeatRight();
        assert.strictEqual(ct, 15, 'back-to-back repeat ArrowRight should seek only once (+5s), got ' + ct);
        env.key(413); // MediaStop
        assert.strictEqual(stopPaused, true, 'MediaStop (413) should pause the video');
      } finally {
        env.close();
      }
    }
  },
  {
    name: 'x. compat() polyfills: Object.hasOwn and structuredClone',
    async fn() {
      const env = load('', '/foryou', (w) => {
        try { delete w.Object.hasOwn; } catch (_) {}
        try { delete w.structuredClone; } catch (_) {}
      });
      try {
        const w = env.window;
        assert.strictEqual(typeof w.Object.hasOwn, 'function', 'Object.hasOwn should exist');
        assert.strictEqual(w.Object.hasOwn({ a: 1 }, 'a'), true, 'own property should return true');
        assert.strictEqual(w.Object.hasOwn({}, 'toString'), false, 'inherited property should return false');
        assert.strictEqual(typeof w.structuredClone, 'function', 'structuredClone should exist');
        const orig = { a: [1, { b: new w.Date(1000) }], r: /x/i };
        orig.self = orig;
        const copy = w.structuredClone(orig);
        assert.notStrictEqual(copy, orig, 'clone root should be a new object');
        assert.notStrictEqual(copy.a, orig.a, 'clone array should be a new array');
        assert.notStrictEqual(copy.a[1].b, orig.a[1].b, 'clone Date should be a new Date');
        assert.strictEqual(copy.a[1].b.getTime(), 1000, 'clone Date value should match');
        assert.strictEqual(copy.r.source, 'x', 'clone RegExp source should match');
        assert.strictEqual(copy.r.ignoreCase, true, 'clone RegExp flags should match');
        assert.strictEqual(copy.self, copy, 'clone should preserve circular reference');
      } finally {
        env.close();
      }
    }
  }
];

async function main() {
  let failed = 0;
  let skipped = 0;
  let passed = 0;

  for (const c of cases) {
    try {
      await c.fn();
      passed++;
      console.log(`PASS: ${c.name}`);
    } catch (err) {
      if (err instanceof SkipError) {
        skipped++;
        console.log(`SKIP: ${c.name} (${err.message})`);
      } else {
        failed++;
        console.error(`FAIL: ${c.name}`);
        console.error(err && err.stack ? err.stack : err);
      }
    }
  }

  console.log(`\nSummary: ${passed} passed, ${skipped} skipped, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
