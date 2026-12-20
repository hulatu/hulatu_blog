(function () {
  var d = document;

  /* 轻提示：复制链接、邮箱或代码时统一调用 */
  var toast = null;
  var toastTimer = null;
  window.hlAnnounce = function (text) {
    if (!toast) {
      toast = d.createElement('div');
      toast.className = 'hl-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      d.body.appendChild(toast);
    }
    requestAnimationFrame(function () {
      toast.textContent = text;
      toast.classList.add('is-on');
    });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 1600);
  };

  /* 命令面板：首次交互时才加载 palette.js 和 palette.css */
  var btn = d.getElementById('hlOpenCmdBtn');
  var random = d.getElementById('archive-random');
  if (btn || random) {
    var meta = d.querySelector('meta[name="palette-js"]');
    var url = meta ? meta.getAttribute('content') : '';
    var integrity = meta ? meta.getAttribute('data-integrity') : '';
    var cssMeta = d.querySelector('meta[name="palette-css"]');
    var cssUrl = cssMeta ? cssMeta.getAttribute('content') : '';
    var cssIntegrity = cssMeta ? cssMeta.getAttribute('data-integrity') : '';
    var state = 0, cssState = cssUrl ? 0 : 2, pending = null;

    function detach() {
      d.removeEventListener('keydown', onKey, true);
      if (btn) {
        btn.removeEventListener('click', onOpen, true);
        btn.removeEventListener('pointerenter', warm);
        btn.removeEventListener('touchstart', warm);
      }
      if (random) random.removeEventListener('click', onRandom, true);
    }

    function finish() {
      if (state !== 2 || cssState !== 2) return;
      detach();
      var run = pending;
      pending = null;
      if (run) run();
    }

    function load(action) {
      if (state === 2 && cssState === 2) { if (action) action(); return; }
      if (action) pending = action;
      if (state === 0 && url) {
        state = 1;
        var s = d.createElement('script');
        s.src = url;
        s.async = false;
        if (integrity) {
          s.integrity = integrity;
          s.crossOrigin = 'anonymous';
        }
        s.onload = function () { state = 2; finish(); };
        s.onerror = function () { state = 0; pending = null; };
        d.head.appendChild(s);
      }
      if (cssState === 0) {
        cssState = 1;
        var l = d.createElement('link');
        l.rel = 'stylesheet';
        l.href = cssUrl;
        if (cssIntegrity) {
          l.integrity = cssIntegrity;
          l.crossOrigin = 'anonymous';
        }
        l.onload = function () { cssState = 2; finish(); };
        l.onerror = function () { cssState = 2; finish(); };
        d.head.appendChild(l);
      }
    }

    function open() { load(function () { window.__hlOpenCmd && window.__hlOpenCmd(); }); }
    function randomPost() { load(function () { window.__hlRandom && window.__hlRandom(); }); }
    function warm() { load(null); }

    function typing() {
      var el = d.activeElement;
      var tag = el ? el.tagName : '';
      return tag === 'INPUT' || tag === 'TEXTAREA';
    }

    function onKey(e) {
      var k = (e.key || '').toLowerCase();
      if ((e.key === '/' && !typing()) || ((e.metaKey || e.ctrlKey) && k === 'k')) {
        e.preventDefault();
        open();
      }
    }
    function onOpen(e) { e.preventDefault(); open(); }
    function onRandom(e) { e.preventDefault(); randomPost(); }

    function init() {
      d.addEventListener('keydown', onKey, true);
      if (btn) {
        btn.addEventListener('click', onOpen, true);
        btn.addEventListener('pointerenter', warm);
        btn.addEventListener('touchstart', warm, { passive: true });
      }
      if (random) random.addEventListener('click', onRandom, true);
    }

    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
    else init();
  }

  /* 统计：空闲时再加载，尊重 DNT/GPC */
  var gc = d.querySelector('meta[name="goatcounter"]');
  if (gc && gc.getAttribute('content')) {
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
    var endpoint = gc.getAttribute('content');
    var loaded = false;
    function loadStats() {
      if (loaded) return;
      loaded = true;
      var s = d.createElement('script');
      s.async = true;
      s.src = '/stats/count.js';
      s.dataset.goatcounter = endpoint;
      d.body.appendChild(s);
    }
    function scheduleStats() {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(loadStats, { timeout: 2000 });
      } else {
        window.addEventListener('scroll', loadStats, { once: true, passive: true });
        window.addEventListener('pointerdown', loadStats, { once: true, passive: true });
        setTimeout(loadStats, 3000);
      }
    }
    if (d.prerendering) {
      d.addEventListener('prerenderingchange', scheduleStats, { once: true });
    } else {
      scheduleStats();
    }
  }
})();
