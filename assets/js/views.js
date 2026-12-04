
(function () {
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;

  var el = document.querySelector('[data-views-path]');
  if (!el || !window.fetch) return;
  var countEl = el.querySelector('[data-views-count]');
  if (!countEl) return;

  var path = el.getAttribute('data-views-path');
  if (!path) return;

  function format(n) {
    if (n >= 10000) {
      return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
    }
    return String(n);
  }

  function load() {
    fetch('/stats/views?path=' + encodeURIComponent(path), {
      headers: { Accept: 'application/json' },
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var n = parseInt(data && data.count, 10);
        if (!isFinite(n)) return;
        countEl.textContent = format(n);
        el.hidden = false;
      })
      .catch(function () {
      });
  }

  function schedule() {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(load, { timeout: 3000 });
    } else {
      setTimeout(load, 1200);
    }
  }

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', schedule, { once: true });
  } else {
    schedule();
  }
})();
