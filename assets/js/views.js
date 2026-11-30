/* 文章阅读数：只在长文页加载（custom_head.html 按 posts / weekly 输出）。
   数据走同源 /stats/views（functions/stats/[[path]].js 反代 GoatCounter 的计数器）：
   先请求本站，避免第三方域名被拦截插件挡掉；失败就保持隐藏，不显示错误的 0。

   ⚠️ 尊重 Do Not Track / Global Privacy Control：它们本来就让 GoatCounter 不计数，
      这里也不再发读取请求。 */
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
      /* 统计接口失败时保持隐藏，文章不受影响。 */
    });
})();
