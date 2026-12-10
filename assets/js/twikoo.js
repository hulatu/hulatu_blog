(function () {
  var box = document.getElementById('comments-box');
  var slot = document.getElementById('comments-slot');
  var toggle = document.getElementById('comments-toggle');
  var loading = document.getElementById('comments-loading');
  if (!box || !slot || !toggle) return;

  var scriptPromise = null;
  var initialized = false;
  var starting = false;
  var slowTimer = null;
  var errorObserver = null;

  function setLoading(text) {
    box.classList.toggle('is-loading', !!text);
    if (!loading) return;
    if (text) {
      loading.textContent = text;
      loading.hidden = false;
    } else {
      loading.hidden = true;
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
      slowTimer = setTimeout(function () {
        if (initialized) setLoading('加载有点慢，可以收起再展开重试');
      }, 12000);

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
