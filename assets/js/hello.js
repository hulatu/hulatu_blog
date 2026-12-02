
(function () {
  var nodes = document.querySelectorAll('.hello');
  if (!nodes.length) return;

  var canHover = !window.matchMedia || window.matchMedia('(hover: hover)').matches;

  function copyText(text, onDone, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone, function () {
        legacy(text, onDone, onFail);
      });
      return;
    }
    legacy(text, onDone, onFail);
  }

  function legacy(text, onDone, onFail) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var copied = false;
    try {
      copied = document.execCommand('copy') === true;
    } catch (e) {}
    document.body.removeChild(ta);
    if (copied) onDone();
    else onFail();
  }

  function announce(text) {
    if (typeof window.hlAnnounce === 'function') {
      window.hlAnnounce(text);
      return;
    }
    var status = document.getElementById('hlCmdStatus');
    if (status) status.textContent = text;
  }

  Array.prototype.forEach.call(nodes, function (wrap) {
    var link = wrap.querySelector('.hello-link');
    var chip = wrap.querySelector('.hello-copy');
    if (!link || !chip) return;

    var email = chip.getAttribute('data-email') || '';
    var timer = null;
    var done = chip.querySelector('.hello-done');

    function resetChip() {
      chip.classList.remove('is-copied', 'is-failed');
      chip.setAttribute('aria-label', '复制邮箱地址 ' + email);
      if (done) done.textContent = '已复制';
    }

    function showDone() {
      if (timer) clearTimeout(timer);
      chip.classList.remove('is-failed');
      chip.classList.add('is-copied');
      chip.setAttribute('aria-label', '已复制');
      timer = setTimeout(function () {
        timer = null;
        resetChip();
      }, 1600);
    }

    function showFailed() {
      if (timer) clearTimeout(timer);
      timer = null;
      chip.classList.remove('is-copied');
      chip.classList.add('is-failed');
      chip.setAttribute('aria-label', '复制失败，请手动选中邮箱地址');
      if (done) done.textContent = '复制失败，请手动选中';
      announce('复制失败，请手动选中邮箱地址');
    }

    chip.addEventListener('click', function (e) {
      e.preventDefault();
      if (timer) clearTimeout(timer);
      timer = null;
      chip.classList.remove('is-copied', 'is-failed');
      copyText(email, showDone, showFailed);
    });

    if (!canHover) {
      function closeCard() {
        wrap.classList.remove('is-open');
        link.setAttribute('aria-expanded', 'false');
      }

      link.setAttribute('aria-expanded', 'false');
      link.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var open = wrap.classList.toggle('is-open');
        link.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      document.addEventListener('click', function (e) {
        if (wrap.classList.contains('is-open') && !wrap.contains(e.target)) closeCard();
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && wrap.classList.contains('is-open')) {
          closeCard();
          link.focus();
        }
      });
    }
  });
})();
