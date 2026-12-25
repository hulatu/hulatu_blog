(function () {
  var box = document.getElementById('comments-box');
  var slot = document.getElementById('comments-slot');
  var toggle = document.getElementById('comments-toggle');
  if (!box || !slot || !toggle) return;

  var scriptPromise = null;
  var starting = false;
  var initialized = false;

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

  function syncToggle() {
    var open = box.open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? '收起评论' : '展开评论');
  }

  function openFromHash() {
    if (location.hash !== '#comments' && location.hash !== '#comments-box') return;
    if (box.open) return;
    box.open = true;
    syncToggle();
    init();
  }

  box.addEventListener('toggle', function () {
    syncToggle();
    if (box.open) init();
  });
  window.addEventListener('hashchange', openFromHash);

  /* 距评论区 300px 时预加载 Twikoo（脚本 + 初始化），不要求评论区已点开；
     这样点开折叠时评论已经就绪。观察的是折叠条本身，收起状态也有高度。 */
  function observe() {
    syncToggle();
    openFromHash();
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
    observer.observe(box);
  }

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', observe, { once: true });
  } else {
    observe();
  }
})();
