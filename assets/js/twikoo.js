(function () {
  var box = document.getElementById('comments-box');
  var slot = document.getElementById('comments-slot');
  var toggle = document.getElementById('comments-toggle');
  var adminButton = document.getElementById('comments-admin');
  if (!box || !slot || !toggle) return;

  var scriptPromise = null;
  var initialized = false;
  var starting = false;
  var adminObserver = null;
  var adminGear = null;

  function keepPosition(beforeTop) {
    if (typeof requestAnimationFrame !== 'function') return;
    requestAnimationFrame(function () {
      var delta = toggle.getBoundingClientRect().top - beforeTop;
      if (Math.abs(delta) <= 1) return;
      (document.scrollingElement || document.documentElement).scrollTop += delta;
    });
  }

  var cssPromise = null;

  function loadCss() {
    if (!slot.dataset.css) return Promise.resolve();
    if (cssPromise) return cssPromise;
    cssPromise = new Promise(function (resolve) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = slot.dataset.css;
      if (slot.dataset.cssIntegrity) {
        link.integrity = slot.dataset.cssIntegrity;
        link.crossOrigin = 'anonymous';
      }
      link.onload = resolve;
      link.onerror = resolve;
      document.head.appendChild(link);
    });
    return cssPromise;
  }

  function loadScript() {
    if (window.twikoo) return loadCss();
    if (scriptPromise) return scriptPromise;
    scriptPromise = Promise.all([
      loadCss(),
      new Promise(function (resolve, reject) {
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
      })
    ]).catch(function (error) {
      scriptPromise = null;
      throw error;
    });
    return scriptPromise;
  }

  function positionAdmin() {
    if (!adminButton || adminButton.hidden) return;
    adminButton.style.left = (toggle.offsetWidth + 2) + 'px';
  }

  /* 头像说明放进邮箱输入框：Twikoo 的占位符只有「必填」，这里改写为更短的提示，
     完整说明挂在 title；Vue 重建输入框后由 MutationObserver 重新写入。
     桌面端三个输入框并排，单个内宽只有 87px（16px 字号），「必填 · 头像」约 76px 才放得下。 */
  var MAIL_PLACEHOLDER = '必填 · 头像';
  var MAIL_TITLE = '填 QQ 邮箱显示 QQ 头像，其他邮箱取 Gravatar 头像，不填则显示默认占位图';

  function applyMailHint() {
    var mail = slot.querySelector('input[name="mail"]');
    if (!mail) return;
    if (mail.placeholder !== MAIL_PLACEHOLDER) mail.placeholder = MAIL_PLACEHOLDER;
    if (mail.title !== MAIL_TITLE) mail.title = MAIL_TITLE;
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

  function init(force) {
    if (initialized || starting) return;
    if (!force && !box.classList.contains('is-open')) return;
    starting = true;

    loadScript().then(function () {
      if (initialized) { starting = false; return; }
      if (!force && !box.classList.contains('is-open')) { starting = false; return; }
      initialized = true;
      starting = false;

      try {
        var result = window.twikoo.init({
          envId: slot.dataset.envId,
          el: '#comments-slot',
          lang: slot.dataset.lang || 'zh-CN',
          path: slot.dataset.path || location.pathname
        });
        syncAdminEntry();
        applyMailHint();
        if (!adminObserver && typeof MutationObserver !== 'undefined') {
          adminObserver = new MutationObserver(function () {
            syncAdminEntry();
            applyMailHint();
          });
          adminObserver.observe(slot, { childList: true, subtree: true });
        }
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
    if (typeof IntersectionObserver === 'undefined') {
      init(true);
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        observer.disconnect();
        init(true);
        return;
      }
    }, { rootMargin: '300px 0px' });
    observer.observe(box);
  }

  function start() {
    openFromHash();
    preload();
  }

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', start, { once: true });
  } else {
    start();
  }
})();
