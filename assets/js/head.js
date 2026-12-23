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

  /* 统一复制能力：邮箱按钮、标题锚点、代码复制共用。 */
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = d.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      d.body.appendChild(ta);
      ta.select();
      try {
        if (d.execCommand('copy')) resolve(); else reject();
      } catch (e) {
        reject(e);
      }
      d.body.removeChild(ta);
    });
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  window.hlCopy = copyText;

  d.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-copy]');
    if (!btn) return;
    if (!btn.dataset.copyLabel) btn.dataset.copyLabel = btn.textContent;
    var label = btn.dataset.copyLabel;
    if (btn._copyTimer) clearTimeout(btn._copyTimer);
    btn.classList.remove('is-copied', 'is-failed');
    copyText(btn.dataset.copy || '').then(function () {
      btn.textContent = '已复制';
      btn.classList.add('is-copied');
      btn.setAttribute('aria-label', '已复制');
      window.hlAnnounce('邮箱地址已复制');
    }, function () {
      btn.textContent = '复制失败';
      btn.classList.add('is-failed');
      btn.setAttribute('aria-label', '复制失败，请手动选中邮箱地址');
      window.hlAnnounce('复制失败，请手动选中邮箱地址');
    }).then(function () {
      btn._copyTimer = setTimeout(function () {
        btn.textContent = label;
        btn.classList.remove('is-copied', 'is-failed');
        btn.setAttribute('aria-label', '复制邮箱地址 ' + (btn.dataset.copy || ''));
      }, 1600);
    });
  });

  /* 命令面板：首次交互时才加载 palette.js 和 palette.css */
  var btn = d.getElementById('hlOpenCmdBtn');
  if (btn) {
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
    function warm() { load(null); }

    function typing() {
      var el = d.activeElement;
      var tag = el ? el.tagName : '';
      return tag === 'INPUT' || tag === 'TEXTAREA' || (el && el.isContentEditable);
    }

    function onKey(e) {
      var k = (e.key || '').toLowerCase();
      if ((e.key === '/' && !typing()) || ((e.metaKey || e.ctrlKey) && k === 'k')) {
        e.preventDefault();
        open();
      }
    }
    function onOpen(e) { e.preventDefault(); open(); }
    function init() {
      d.addEventListener('keydown', onKey, true);
      btn.addEventListener('click', onOpen, true);
      btn.addEventListener('pointerenter', warm);
      btn.addEventListener('touchstart', warm, { passive: true });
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
