(function () {
  function announce(text) {
    if (typeof window.hlAnnounce === 'function') {
      window.hlAnnounce(text);
      return;
    }
    var status = document.getElementById('hlCmdStatus');
    if (status) status.textContent = text;
  }

  function codeText(pre) {
    if (!pre.querySelector('.ln')) return pre.innerText;
    var parts = [];
    pre.querySelectorAll('.cl').forEach(function (el) {
      parts.push(el.textContent);
    });
    return parts.join('');
  }

  function init() {
    var boxes = document.querySelectorAll('div.highlight');
    if (!boxes.length) return;

    boxes.forEach(function (box) {
      if (box.querySelector('.code-copy')) return;

      var pre = box.querySelector('pre');
      if (!pre) return;

      var code = box.querySelector('code');
      var lang = code ? (code.getAttribute('data-lang') || '') : '';

      var head = document.createElement('div');
      head.className = 'code-head';
      if (lang) {
        var badge = document.createElement('span');
        badge.className = 'code-lang';
        badge.textContent = lang;
        head.appendChild(badge);
      }

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制这段代码');

      var timer = null;
      btn.addEventListener('click', function () {
        if (timer) clearTimeout(timer);
        timer = null;
        btn.classList.remove('is-done', 'is-failed');
        btn.textContent = '复制';
        btn.setAttribute('aria-label', '复制这段代码');
        var copy = window.hlCopy || function () { return Promise.reject(); };
        copy(codeText(pre)).then(function () {
          btn.textContent = '已复制';

          btn.setAttribute('aria-label', '已复制');
          btn.classList.add('is-done');
          if (timer) clearTimeout(timer);
          timer = setTimeout(function () {
            timer = null;
            btn.textContent = '复制';
            btn.setAttribute('aria-label', '复制这段代码');
            btn.classList.remove('is-done');
          }, 1600);
        }, function () {
          btn.textContent = '复制失败，请手动选中';
          btn.setAttribute('aria-label', '复制失败，请手动选中代码');
          btn.classList.add('is-failed');
          announce('复制失败，请手动选中代码');
        });
      });

      head.appendChild(btn);
      box.insertBefore(head, pre);
    });
  }

  /* 等首屏渲染完再插入复制按钮，不和首次布局抢主线程；timeout 兜底，最迟约 2 秒内初始化。 */
  function schedule() {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(init, { timeout: 2000 });
    } else {
      setTimeout(init, 200);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', schedule);
  } else {
    schedule();
  }
})();
