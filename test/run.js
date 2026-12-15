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
    name: 'c. Login modal: auto-clicks QR item and Back clicks close button',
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
        assert.strictEqual(qrClicked, true, 'QR channel item should be clicked automatically');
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
        '<div role="dialog" data-rect="600,300,700,400">' +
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
    name: 'g. Dialog without close button: Back sends our own Escape and does not open the rail',
    async fn() {
      const env = load(feedHtml() + '<div role="dialog" data-rect="600,300,700,400"><button data-rect="650,600,200,60">Ok</button></div>', '/foryou');
      try {
        let esc = 0;
        env.document.addEventListener('keydown', (e) => { if (e.keyCode === 27) esc++; });
        await env.wait(700);
        env.key(10009);
        await env.wait(500);
        assert.ok(esc >= 1, 'Escape must reach the page');
        const nav = env.document.getElementById('ttf-nav');
        assert.ok(!nav || !nav.classList.contains('open'), 'our Escape must not open #ttf-nav');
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
