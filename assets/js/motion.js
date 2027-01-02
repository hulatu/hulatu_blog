(function () {
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* 内联代码里的长路径（无空格）在 / . - _ 后插入 <wbr>，让窄屏断行落在路径分段边界，
     而不是靠 overflow-wrap 把 SoftwareUpdate 断成 Softwar / eUpdate。 */
  each(document.querySelectorAll('content :not(pre) > code'), function (code) {
    if (code.children.length) return;
    var t = code.textContent;
    if (/\s/.test(t) || !/[\/._-]/.test(t)) return;
    code.innerHTML = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/([\/._-])/g, '$1<wbr>');
  });

  /* 代码块横向滚动提示：真正滚动的容器是 pre > code（pre code 带 overflow-x:auto），
     所以测量和 scroll 监听都挂在 code 上，is-overflow-* 类写到 pre 供 CSS 命中内层。
     还能往右滚时右缘渐隐，滚到末尾取消；向左滚过则左缘也渐隐。 */
  var pres = document.querySelectorAll('content pre');
  if (pres.length) {
    var syncPre = function (pre) {
      var inner = pre.querySelector('code') || pre;
      var max = inner.scrollWidth - inner.clientWidth;
      pre.classList.toggle('is-overflow-right', max > 1 && inner.scrollLeft < max - 1);
      pre.classList.toggle('is-overflow-left', max > 1 && inner.scrollLeft > 1);
    };
    each(pres, function (pre) {
      var inner = pre.querySelector('code') || pre;
      if (inner.scrollWidth - inner.clientWidth <= 1) return;
      inner.addEventListener('scroll', function () { syncPre(pre); }, { passive: true });
      syncPre(pre);
    });
    var reflow = function () { each(pres, syncPre); };
    window.addEventListener('load', reflow);
    /* 等宽字体加载完成后代码宽度会变，溢出状态要重算一次，否则遮罩类停留在字体加载前的结论上。 */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(reflow);
    var preTimer;
    window.addEventListener('resize', function () {
      clearTimeout(preTimer);
      preTimer = setTimeout(reflow, 150);
    });
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a.heading-anchor');
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (typeof window.hlCopy !== 'function') return;
    var url = location.origin + location.pathname + a.getAttribute('href');
    window.hlCopy(url).then(function () {
      if (typeof window.hlAnnounce === 'function') window.hlAnnounce('已复制本节链接');
    }, function () {});
  });
})();
