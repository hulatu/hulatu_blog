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

  /* 打印：文章页文末「打印」与 RSS 的 ?print=1 共用；版式由 @media print 接管。
     懒加载图没滚到就打印会留白：先把正文里的懒加载图改成立即加载，等它们就绪（最多 1.5s）再弹打印框。 */
  function printArticle() {
    var imgs = d.querySelectorAll('content img[loading="lazy"]');
    var pending = 0, fired = false, timer = null;
    function fire() {
      if (fired) return;
      fired = true;
      if (timer) clearTimeout(timer);
      window.print();
    }
    function settle() { if (--pending <= 0) fire(); }
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      img.loading = 'eager';
      if (!img.complete) {
        pending++;
        img.addEventListener('load', settle, { once: true });
        img.addEventListener('error', settle, { once: true });
      }
    }
    if (!pending) { fire(); return; }
    timer = setTimeout(fire, 1500);
  }
  d.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-print]');
    if (!btn) return;
    printArticle();
  });
  /* 分享按钮：复制本文链接（优先 canonical），按钮短暂显示「已复制」并给轻提示。 */
  d.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-copy-link]');
    if (!btn) return;
    var link = d.querySelector('link[rel="canonical"]');
    var url = (link && link.href) || location.href;
    var label = btn.querySelector('span');
    if (btn._shareTimer) clearTimeout(btn._shareTimer);
    copyText(url).then(function () {
      if (label) {
        if (!label.dataset.label) label.dataset.label = label.textContent;
        label.textContent = '已复制';
      }
      btn.classList.add('is-copied');
      window.hlAnnounce('链接已复制');
      btn._shareTimer = setTimeout(function () {
        if (label) label.textContent = label.dataset.label;
        btn.classList.remove('is-copied');
      }, 1600);
    }, function () {
      window.hlAnnounce('复制失败，请手动复制地址栏链接');
    });
  });
  /* RSS 里的「打印本文」是链接，带 ?print=1 进文章页后自动唤起打印，再把参数从地址栏抹掉。 */
  if (/(?:^|[?&])print=1(?:&|$)/.test(location.search)) {
    try {
      var pu = new URL(location.href);
      pu.searchParams.delete('print');
      history.replaceState(null, '', pu.pathname + pu.search + pu.hash);
    } catch (err) {}
    if (d.readyState === 'complete') printArticle();
    else window.addEventListener('load', function () { setTimeout(printArticle, 150); });
  }

  /* 打印前展开正文里折叠的提示块（> [!tip]-），打印后恢复折叠，避免纸上缺内容。 */
  var printOpened = [];
  window.addEventListener('beforeprint', function () {
    printOpened = [];
    var list = d.querySelectorAll('content details:not([open])');
    for (var i = 0; i < list.length; i++) { list[i].open = true; printOpened.push(list[i]); }
  });
  window.addEventListener('afterprint', function () {
    for (var i = 0; i < printOpened.length; i++) printOpened[i].open = false;
    printOpened = [];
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

    function finish() {
      if (state !== 2 || cssState !== 2) return;
      /* 键盘唤起交给加载后的 palette.js（它负责开/关切换），这里只摘掉自己的 keydown，
         避免 '/' 与 ⌘K 被两边各处理一次；按钮点击与 pointerenter / touchstart 预热监听保留，
         否则用户先悬停预热、资源加载完再点击时，监听已被摘掉，点击会没反应。 */
      d.removeEventListener('keydown', onKey, true);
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
      /* 404 页等处的搜索入口：共用同一面板，不重复 id。 */
      d.addEventListener('click', function (e) {
        var trigger = e.target && e.target.closest && e.target.closest('[data-open-search]');
        if (trigger) onOpen(e);
      });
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
