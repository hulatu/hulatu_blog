(function () {
  var box = document.getElementById('comments-box');
  var slot = document.getElementById('comments-slot');
  var toggle = document.getElementById('comments-toggle');
  var loading = document.getElementById('comments-loading');
  var adminButton = document.getElementById('comments-admin');
  if (!box || !slot || !toggle) return;

  var scriptPromise = null;
  var initialized = false;
  var starting = false;
  var slowTimer = null;
  var errorObserver = null;
  var adminObserver = null;
  var adminGear = null;

  function setLoading(text) {
    box.classList.toggle('is-loading', !!text);
    if (!loading) return;
    var textEl = loading.querySelector('.comments-loading-text');
    var spinner = loading.querySelector('.comments-spinner');
    if (text) {
      var isLoading = text === '正在加载评论…';
      loading.hidden = false;
      loading.classList.toggle('is-error', !isLoading);
      if (spinner) spinner.hidden = !isLoading;
      if (textEl) {
        textEl.textContent = text;
        textEl.classList.toggle('sr-only', isLoading);
      }
    } else {
      loading.hidden = true;
      loading.classList.remove('is-error');
      if (spinner) spinner.hidden = false;
      if (textEl) {
        textEl.textContent = '正在加载评论…';
        textEl.classList.add('sr-only');
      }
    }
  }

  function clearSlowTimer() {
    if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
  }

  function keepPosition(beforeTop) {
    if (typeof requestAnimationFrame !== 'function') return;
    requestAnimationFrame(function () {
      var delta = toggle.getBoundingClientRect().top - beforeTop;
      if (Math.abs(delta) <= 1) return;
      (document.scrollingElement || document.documentElement).scrollTop += delta;
    });
  }

  function loadScript() {
    if (window.twikoo) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = slot.dataset.src;
      script.async = true;
      if (slot.dataset.integrity) {
        script.integrity = slot.dataset.integrity;
        script.crossOrigin = 'anonymous';
      }
      script.onload = function () {
        if (window.twikoo) resolve();
        else reject(new Error('twikoo missing'));
      };
      script.onerror = function () {
        scriptPromise = null;
        reject(new Error('twikoo load failed'));
      };
      document.head.appendChild(script);
    });
    return scriptPromise;
  }

  function watchError() {
    if (errorObserver || typeof MutationObserver === 'undefined') return;
    errorObserver = new MutationObserver(function () {
      if (!slot.querySelector('.tk-error')) return;
      errorObserver.disconnect();
      errorObserver = null;
      clearSlowTimer();
      setLoading('');
    });
    errorObserver.observe(slot, { childList: true, subtree: true });
  }

  function positionAdmin() {
    if (!adminButton || adminButton.hidden) return;
    adminButton.style.left = (toggle.offsetWidth + 2) + 'px';
  }

  function isAdminGear(el) {
    var path = el.querySelector('svg path');
    return !!path && (path.getAttribute('d') || '').indexOf('M195.1 9.5') === 0;
  }

  function syncAdminEntry() {
    if (!adminButton) return;
    var icons = slot.querySelectorAll('.tk-comments-actions .tk-icon.__comments');
    var gear = null;
    for (var i = 0; i < icons.length; i++) {
      if (isAdminGear(icons[i])) { gear = icons[i]; break; }
    }
    if (gear === adminGear) return;
    if (adminGear) adminGear.classList.remove('tk-admin-entry');
    adminGear = gear;
    if (gear) {
      gear.classList.add('tk-admin-entry');
      adminButton.hidden = false;
      positionAdmin();
    } else {
      adminButton.hidden = true;
    }
  }

  function init() {
    if (initialized || starting || !box.classList.contains('is-open')) return;
    starting = true;
    setLoading('正在加载评论…');

    loadScript().then(function () {
      if (initialized) { starting = false; return; }
      if (!box.classList.contains('is-open')) {
        starting = false;
        setLoading('');
        return;
      }
      initialized = true;
      starting = false;

      try {
        var result = window.twikoo.init({
          envId: slot.dataset.envId,
          el: '#comments-slot',
          lang: slot.dataset.lang || 'zh-CN',
          path: slot.dataset.path || location.pathname,
          onCommentLoaded: function () {
            clearSlowTimer();
            setLoading('');
          }
        });
        watchError();
        syncAdminEntry();
        if (!adminObserver && typeof MutationObserver !== 'undefined') {
          adminObserver = new MutationObserver(syncAdminEntry);
          adminObserver.observe(slot, { childList: true, subtree: true });
        }
        if (result && typeof result.catch === 'function') {
          result.catch(function () {
            clearSlowTimer();
            initialized = false;
            setLoading('评论加载失败，收起再展开重试');
          });
        }
      } catch (error) {
        clearSlowTimer();
        initialized = false;
        setLoading('评论加载失败，收起再展开重试');
      }
    }).catch(function () {
      starting = false;
      setLoading('评论加载失败，收起再展开重试');
    });
  }

  function open() {
    box.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', '收起评论');
    init();
  }

  function close() {
    box.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '展开评论');
    clearSlowTimer();
    setLoading('');
  }

  function openFromHash() {
    if (location.hash !== '#comments' && location.hash !== '#comments-box') return;
    if (box.open) return;
    box.open = true;
    open();
  }

  window.addEventListener('hashchange', openFromHash);

  toggle.addEventListener('mousedown', function (event) {
    event.preventDefault();
  });

  toggle.addEventListener('click', function (event) {
    event.preventDefault();
    var beforeTop = toggle.getBoundingClientRect().top;
    if (box.open) {
      box.open = false;
      close();
    } else {
      box.open = true;
      open();
    }
    keepPosition(beforeTop);
  });

  if (adminButton) {
    adminButton.addEventListener('click', function () {
      if (!adminGear) return;
      if (!box.classList.contains('is-open')) {
        box.open = true;
        open();
        requestAnimationFrame(function () {
          if (adminGear) adminGear.click();
        });
      } else {
        adminGear.click();
      }
    });
  }
  window.addEventListener('resize', positionAdmin);

  function preload() {
    if (!box.open) return;
    if (typeof IntersectionObserver === 'undefined') {
      init();
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        observer.disconnect();
        init();
        return;
      }
    }, { rootMargin: '300px 0px' });
    observer.observe(slot);
  }

  openFromHash();

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', preload, { once: true });
  } else {
    preload();
  }
})();
