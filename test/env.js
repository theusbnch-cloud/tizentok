'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const USER_SCRIPT_PATH = path.join(__dirname, '..', 'userScript.js');
const USER_SCRIPT_SOURCE = fs.readFileSync(USER_SCRIPT_PATH, 'utf8');

const ZERO_RECT = Object.freeze({
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  width: 0,
  height: 0,
  x: 0,
  y: 0,
  toJSON() { return this; }
});

const KEY_NAMES = {
  13: 'Enter',
  27: 'Escape',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
  403: 'ColorF0Red',
  404: 'ColorF1Green',
  405: 'ColorF2Yellow',
  406: 'ColorF3Blue',
  413: 'MediaStop',
  417: 'MediaFastForward',
  10009: 'XF86Back'
};

function parentOf(node) {
  if (!node) return null;
  if (node.parentElement) return node.parentElement;
  if (node.parentNode && node.parentNode.host) return node.parentNode.host;
  return null;
}

function resolveRect(el) {
  let rectStr = null;
  let cur = el;
  while (cur) {
    if (cur.hasAttribute && cur.hasAttribute('hidden')) return null;
    if (cur.style && cur.style.display === 'none') return null;
    if (rectStr === null && cur.getAttribute) {
      const attr = cur.getAttribute('data-rect');
      if (attr) rectStr = attr;
    }
    cur = parentOf(cur);
  }
  if (!rectStr) return null;
  const parts = rectStr.split(',').map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return null;
  const [left, top, width, height] = parts;
  if (width <= 0 || height <= 0) return null;
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() { return this; }
  };
}

function patchDom(window) {
  Object.defineProperty(window, 'innerWidth', { value: 1920, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 1080, configurable: true });

  window.Element.prototype.getBoundingClientRect = function () {
    return resolveRect(this) || Object.assign({}, ZERO_RECT);
  };

  window.Element.prototype.getClientRects = function () {
    const r = resolveRect(this);
    return r ? [r] : [];
  };

  if (window.HTMLMediaElement) {
    window.HTMLMediaElement.prototype.play = function () {
      return Promise.resolve();
    };
    window.HTMLMediaElement.prototype.pause = function () {};
    window.HTMLMediaElement.prototype.load = function () {};
  }

  Object.defineProperty(window.navigator, 'mediaCapabilities', {
    value: {
      decodingInfo: function () {
        return Promise.resolve({ supported: true, smooth: true });
      }
    },
    configurable: true
  });

  window.MediaSource = {
    isTypeSupported: function () { return true; }
  };

  window.scrollBy = function () {};
  window.Element.prototype.scrollIntoView = function () {};

  window.matchMedia = window.matchMedia || function (query) {
    return {
      matches: false,
      media: query,
      onchange: null,
      addListener: function () {},
      removeListener: function () {},
      addEventListener: function () {},
      removeEventListener: function () {},
      dispatchEvent: function () { return false; }
    };
  };
}

function makeKeyEvent(window, type, code, tryTrust) {
  const keyName = KEY_NAMES[code] || '';
  const ev = new window.KeyboardEvent(type, {
    keyCode: code,
    which: code,
    key: keyName,
    bubbles: true,
    cancelable: true
  });

  if (ev.keyCode !== code) {
    Object.defineProperty(ev, 'keyCode', { get: function () { return code; }, configurable: true });
  }
  if (ev.which !== code) {
    Object.defineProperty(ev, 'which', { get: function () { return code; }, configurable: true });
  }

  if (tryTrust) {
    try {
      Object.defineProperty(ev, 'isTrusted', {
        get: function () { return true; },
        configurable: true
      });
    } catch (_) {
      // jsdom defines isTrusted as non-configurable on Event instances.
    }
  }

  return ev;
}

function load(html, urlPath, beforeEval) {
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
    url: 'https://www.tiktok.com/foryou',
    pretendToBeVisual: true,
    runScripts: 'outside-only'
  });

  if (urlPath) {
    const normalized = urlPath.startsWith('http')
      ? urlPath
      : 'https://www.tiktok.com' + (urlPath.startsWith('/') ? urlPath : '/' + urlPath);
    dom.reconfigure({ url: normalized });
  }

  const { window } = dom;
  const { document } = window;
  patchDom(window);
  document.body.innerHTML = html || '';

  if (typeof beforeEval === 'function') {
    beforeEval(window);
  }

  // Probe whether jsdom allows overriding isTrusted on synthetic events.
  const probeEv = makeKeyEvent(window, 'keydown', 13, true);
  const trustedKeys = probeEv.isTrusted === true;
  if (!trustedKeys) {
    // Documented fallback flag for tests; userScript.js does not support this.
    window.__ttfAllowUntrusted = true;
  }

  window.eval(USER_SCRIPT_SOURCE);

  function key(code) {
    const down = makeKeyEvent(window, 'keydown', code, true);
    document.dispatchEvent(down);
    const up = makeKeyEvent(window, 'keyup', code, true);
    document.dispatchEvent(up);
    return down.isTrusted;
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function close() {
    dom.window.close();
  }

  return { window, document, key, wait, close, trustedKeys };
}

module.exports = { load };
