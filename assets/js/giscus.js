(function () {
  var box = document.getElementById('giscus-box');
  var slot = document.getElementById('giscus-slot');
  var toggle = document.getElementById('giscus-toggle');
  var loading = document.getElementById('giscus-loading');
  if (!box || !slot || !toggle) return;

  var injected = false;
  var slowTimer = null;
  var giveupTimer = null;
  var frameObserver = null;

  function hasFrame() {
    return !!slot.querySelector('iframe.giscus-frame');
  }

  function clearTimers() {
    if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
    if (giveupTimer) { clearTimeout(giveupTimer); giveupTimer = null; }
  }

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

  function keepPosition(beforeTop) {
    if (typeof requestAnimationFrame !== 'function') return;
    requestAnimationFrame(function () {
      var delta = toggle.getBoundingClientRect().top - beforeTop;
      if (Math.abs(delta) <= 1) return;
      (document.scrollingElement || document.documentElement).scrollTop += delta;
    });
  }

  function inject() {
    if (injected) return;
    injected = true;

    var pre = document.createElement('link');
    pre.rel = 'preconnect';
    pre.href = 'https://giscus.app';
    pre.crossOrigin = 'anonymous';
    document.head.appendChild(pre);

    var script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.setAttribute('data-loading', 'lazy');
    for (var key in slot.dataset) {
      script.setAttribute('data-' + key.replace(/([A-Z])/g, '-$1').toLowerCase(), slot.dataset[key]);
    }
    slot.appendChild(script);

    if (typeof MutationObserver !== 'undefined') {
      frameObserver = new MutationObserver(function () {
        if (!hasFrame()) return;
        frameObserver.disconnect();
        frameObserver = null;
        clearTimers();
        setLoading('');
      });
      frameObserver.observe(slot, { childList: true, subtree: true });
    }
  }

  function open() {
    var beforeTop = toggle.getBoundingClientRect().top;
    box.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', '收起评论');
    keepPosition(beforeTop);

    if (hasFrame()) {
      setLoading('');
      return;
    }

    inject();
    setLoading('正在加载评论…');
    slowTimer = setTimeout(function () {
      if (!hasFrame()) setLoading('加载有点慢，点上方「评论」再试一次');
    }, 12000);
    giveupTimer = setTimeout(function () {
      if (hasFrame()) return;
      slot.innerHTML = '';
      injected = false;
      setLoading('');
    }, 120000);
  }

  function close() {
    var beforeTop = toggle.getBoundingClientRect().top;
    box.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '展开评论');
    clearTimers();
    setLoading('');
    keepPosition(beforeTop);
  }

  toggle.addEventListener('mousedown', function (e) {
    e.preventDefault();
  });

  toggle.addEventListener('click', function (e) {
    e.preventDefault();
    if (box.classList.contains('is-open')) close();
    else open();
  });

  function preload() {
    if (typeof IntersectionObserver === 'undefined') {
      inject();
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        io.disconnect();
        inject();
        return;
      }
    }, { rootMargin: '300px 0px' });
    io.observe(slot);
  }

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', preload, { once: true });
  } else {
    preload();
  }
})();
