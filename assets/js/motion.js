(function () {
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* 内联代码里的长路径（无空格）在 / 后插入 <wbr>，让窄屏断行落在路径边界而不是词中间。 */
  each(document.querySelectorAll('content :not(pre) > code'), function (code) {
    if (code.children.length) return;
    var t = code.textContent;
    if (t.indexOf('/') === -1 || /\s/.test(t)) return;
    code.innerHTML = t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\//g, '/<wbr>');
  });

  /* 阅读边界渐隐：滚过页头后显示顶部，接近页底时隐藏底部，避免盖住页脚链接。 */
  var fadeTop = document.querySelector('.page-fade-top');
  var fadeBottom = document.querySelector('.page-fade-bottom');
  if (fadeTop || fadeBottom) {
    var updateFades = function () {
      var y = window.scrollY || window.pageYOffset;
      if (fadeTop) fadeTop.classList.toggle('is-hidden', y < 140);
      if (fadeBottom) {
        var remaining = document.documentElement.scrollHeight - (y + window.innerHeight);
        fadeBottom.classList.toggle('is-hidden', remaining < 120);
      }
    };
    window.addEventListener('scroll', updateFades, { passive: true });
    window.addEventListener('resize', updateFades);
    updateFades();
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
