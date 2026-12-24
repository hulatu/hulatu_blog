(function () {
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* 内联代码里的长路径（无空格）在 / 后插入 <wbr>，让窄屏断行落在路径边界而不是词中间。 */
  each(document.querySelectorAll('content :not(pre) > code'), function (code) {
    if (code.children.length) return;
    var t = code.textContent;
    if (t.indexOf('/') === -1 || /\s/.test(t)) return;
    code.innerHTML = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\//g, '/<wbr>');
  });

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a.heading-anchor');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (typeof window.hlCopy !== 'function') return;
    var url = location.origin + location.pathname + a.getAttribute('href');
    window.hlCopy(url).then(function () {
      if (typeof window.hlAnnounce === 'function') window.hlAnnounce('已复制本节链接');
    }, function () {});
  });

  var runChart = document.querySelector('.chart');
  if (runChart && runChart.scrollWidth > runChart.clientWidth) runChart.tabIndex = 0;
})();
