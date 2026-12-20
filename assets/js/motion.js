(function () {
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* 内联代码里的长路径（无空格）在 / 后插入 <wbr>，让窄屏断行落在路径边界而不是词中间。 */
  each(document.querySelectorAll('content :not(pre) > code'), function (code) {
    if (code.children.length) return;
    var t = code.textContent;
    if (t.indexOf('/') === -1 || /\s/.test(t)) return;
    code.innerHTML = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\//g, '/<wbr>');
  });

  /* 返回顶部：滚动超过 480px 才显示，避免在页首常驻一个浮动按钮。 */
  var backTop = document.querySelector('.back-top');
  if (backTop) {
    var syncBackTop = function () {
      backTop.classList.toggle('is-visible', (window.scrollY || document.documentElement.scrollTop) > 480);
    };
    window.addEventListener('scroll', syncBackTop, { passive: true });
    syncBackTop();
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        if (document.execCommand('copy')) resolve(); else reject();
      } catch (e) {
        reject(e);
      }
      document.body.removeChild(ta);
    });
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a.heading-anchor');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var url = location.origin + location.pathname + a.getAttribute('href');
    copyText(url).then(function () {
      if (typeof window.hlAnnounce === 'function') window.hlAnnounce('已复制本节链接');
    }, function () {});
  });

  var runChart = document.querySelector('.chart');
  if (runChart && runChart.scrollWidth > runChart.clientWidth) runChart.tabIndex = 0;
})();
