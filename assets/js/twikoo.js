(function () {
  var slot = document.getElementById('comments-slot');
  if (!slot) return;

  var fallback = document.querySelector('.comments-body > .comments-fallback');
  var scriptPromise = null;
  var starting = false;
  var initialized = false;
  var fallbackObserver = null;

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
        reject(new Error('twikoo load failed'));
      };
      document.head.appendChild(script);
    }).catch(function (error) {
      scriptPromise = null;
      throw error;
    });
    return scriptPromise;
  }

  function placeFallback() {
    if (!fallback) return;
    var send = slot.querySelector('.tk-submit .tk-row.actions > .tk-send');
    if (!send || !send.parentNode) return;
    if (fallback.parentNode === send.parentNode && fallback.nextSibling === send) return;
    send.parentNode.insertBefore(fallback, send);
  }

  function init() {
    if (starting || initialized) return;
    starting = true;

    loadScript().then(function () {
      if (initialized) {
        starting = false;
        return;
      }
      starting = false;
      initialized = true;
      try {
        if (!fallbackObserver && fallback && typeof MutationObserver !== 'undefined') {
          fallbackObserver = new MutationObserver(placeFallback);
          fallbackObserver.observe(slot, { childList: true, subtree: true });
        }
        placeFallback();
        var result = window.twikoo.init({
          envId: slot.dataset.envId,
          el: '#comments-slot',
          lang: slot.dataset.lang || 'zh-CN',
          path: slot.dataset.path || location.pathname
        });
        if (result && typeof result.catch === 'function') {
          result.catch(function () {
            initialized = false;
          });
        }
      } catch (error) {
        initialized = false;
      }
    }).catch(function () {
      starting = false;
    });
  }

  function observe() {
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

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', observe, { once: true });
  } else {
    observe();
  }
})();
