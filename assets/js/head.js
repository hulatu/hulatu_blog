(function () {
  var d = document;

  /* 文章标题的跨页转场（Chrome View Transitions） */
  if ('onpagereveal' in window) {
    window.addEventListener('pagereveal', function (e) {
      var old = d.querySelectorAll('[data-vt-title]'), i, el = null;
      for (i = 0; i < old.length; i++) {
        old[i].style.viewTransitionName = '';
        old[i].removeAttribute('data-vt-title');
      }
      var act = window.navigation && navigation.activation;
      if (!e.viewTransition || !act || !act.from) return;
      var from = new URL(act.from.url), P = /^\/posts\/\d{4}\//;
      if (from.origin !== location.origin) return;
      if (P.test(location.pathname) && /^\/(?:archive\/|weekly\/|posts\/|categories\/[^/]+\/)?$/.test(from.pathname)) {
        el = d.querySelector('main h1');
      } else if (P.test(from.pathname)) {
        var a = d.querySelectorAll('.post-list a');
        for (i = 0; i < a.length; i++) if (a[i].pathname === from.pathname) { el = a[i]; break; }
      }
      if (!el) return;
      el.style.viewTransitionName = 'post-title';
      el.setAttribute('data-vt-title', '');
      e.viewTransition.finished.finally(function () {
        el.style.viewTransitionName = '';
        el.removeAttribute('data-vt-title');
      });
    });
  }

  /* 命令面板：首次交互时才加载 palette.js */
  var btn = d.getElementById('hlOpenCmdBtn');
  var random = d.getElementById('archive-random');
  if (btn || random) {
    var meta = d.querySelector('meta[name="palette-js"]');
    var url = meta ? meta.getAttribute('content') : '';
    var integrity = meta ? meta.getAttribute('data-integrity') : '';
    var state = 0, pending = null;

    function detach() {
      d.removeEventListener('keydown', onKey, true);
      if (btn) {
        btn.removeEventListener('click', onOpen, true);
        btn.removeEventListener('pointerenter', warm);
        btn.removeEventListener('touchstart', warm);
      }
      if (random) random.removeEventListener('click', onRandom, true);
    }

    function load(action) {
      if (state === 2) { if (action) action(); return; }
      if (action) pending = action;
      if (state === 1 || !url) return;
      state = 1;
      var s = d.createElement('script');
      s.src = url;
      s.async = false;
      if (integrity) {
        s.integrity = integrity;
        s.crossOrigin = 'anonymous';
      }
      s.onload = function () {
        state = 2;
        detach();
        var run = pending;
        pending = null;
        if (run) run();
      };
      s.onerror = function () { state = 0; pending = null; };
      d.head.appendChild(s);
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

  /* 订阅页的复制按钮 */
  var copyBtn = d.querySelector('.feed-copy');
  var copyStatus = d.getElementById('feed-copy-status');
  if (copyBtn && navigator.clipboard) {
    copyBtn.hidden = false;
    var copyText = copyBtn.getAttribute('data-copy');
    copyBtn.addEventListener('click', function () {
      navigator.clipboard.writeText(copyText).then(function () {
        copyBtn.textContent = '已复制';
        copyBtn.classList.add('is-copied');
        if (copyStatus) copyStatus.textContent = '订阅地址已复制';
        setTimeout(function () {
          copyBtn.textContent = '复制';
          copyBtn.classList.remove('is-copied');
          if (copyStatus) copyStatus.textContent = '';
        }, 1600);
      });
    });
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
