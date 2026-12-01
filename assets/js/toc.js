/* 右侧目录（>1200px）的当前节高亮与自动滚动。
   用 IntersectionObserver 盯住「距视口顶 100px」那条阅读线，标题跨线时才重新算一次，
   滚动过程中不再每帧测量；滚动停下（scrollend）再校正一次，防止快速拖动跳过了标题。
   2026-12-01：补两件事，让目录真正跟着阅读位置走 ——
     · 滚到页面底部时点亮视口里最后一个可见标题（短页面的最后几节原本永远不亮）；
     · 点目录后锁住被点的那一项，直到用户主动滚动才交还给阅读线
       （平滑滚动期间 IO 会把高亮算回上一节）。
   窄屏折叠目录（.toc-mobile-list）里的同名链接也一起点亮。
   ⚠️ 没有 div.toc 的页面直接 return（全站共用一个 site.js）。 */
(function () {
  var toc = document.querySelector('div.toc');
  if (!toc) return;
  var nav = toc.querySelector('.toc-nav');
  if (!nav || !nav.querySelector('a')) {
    toc.style.display = 'none';
    return;
  }
  /* 滚动期间挂 .toc-scrolling，自动滚动延后到 scrollend；有 scrollend 就用它，
     没有再退回 150ms 计时器。 */
  var hasScrollEnd = 'onscrollend' in window;
  var timer = null;
  window.addEventListener('scroll', function () {
    if (!toc.classList.contains('toc-scrolling')) toc.classList.add('toc-scrolling');
    if (hasScrollEnd) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { toc.classList.remove('toc-scrolling'); }, 150);
  }, { passive: true });
  if (hasScrollEnd) {
    window.addEventListener('scrollend', function () { toc.classList.remove('toc-scrolling'); });
  }
  /* 面板常显，触屏第一下直接走原生锚点，不再「第一下只展开」。 */
  toc.addEventListener('pointerenter', function () { keepActiveInView(current); });
  nav.addEventListener('focusin', function () { requestAnimationFrame(function () { keepActiveInView(current); }); });

  /* ── 当前节高亮（从后往前找第一个 top ≤ 100px 的标题）── */
  var OFFSET = 100;
  var links = nav.querySelectorAll('a[href^="#"]');
  var idToLink = {};
  var headings = [];
  Array.prototype.forEach.call(links, function (a) {
    var id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (idToLink[id]) return;
    var h = document.getElementById(id);
    if (!h) return;
    idToLink[id] = a;
    headings.push(h);
  });
  if (!headings.length) return;

  var current = null;
  var mobileCurrent = document.getElementById('tocMobileCurrent');
  /* 窄屏折叠目录里的同名链接：桌面端也一起点亮，展开时能看到当前位置。 */
  var mobileLinks = {};
  Array.prototype.forEach.call(document.querySelectorAll('.toc-mobile-list a[href^="#"]'), function (a) {
    var id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (!mobileLinks[id]) mobileLinks[id] = a;
  });
  var mobileActive = null;
  /* 点目录后锁住被点的那一项；用户主动滚动（滚轮 / 触摸 / 键盘 / 拖滚动条）时解锁。 */
  var lock = null;
  function unlock() {
    if (!lock) return;
    lock = null;
    schedule();
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (type) {
    window.addEventListener(type, unlock, { passive: true });
  });
  window.addEventListener('pointerdown', function (e) {
    if (!toc.contains(e.target)) unlock();
  }, { passive: true });

  function updateMobileCurrent(a) {
    if (!mobileCurrent) return;
    mobileCurrent.textContent = a ? ' · ' + a.textContent.trim() : '';
  }
  /* 把当前节滚进面板可视区。页面滚动期间先不动（.toc-scrolling），
     等 scrollend 再校正。用 toc.scrollTop 而不是 scrollIntoView ——
     后者会连整页一起滚。 */
  function keepActiveInView(a) {
    if (!a || toc.classList.contains('toc-scrolling') || toc.scrollHeight <= toc.clientHeight) return;
    var ar = a.getBoundingClientRect();
    var tr = toc.getBoundingClientRect();
    var pad = 12;
    if (ar.top < tr.top + pad) toc.scrollTop -= (tr.top + pad - ar.top);
    else if (ar.bottom > tr.bottom - pad) toc.scrollTop += (ar.bottom - (tr.bottom - pad));
  }
  function activate(a) {
    if (a === current) return;
    if (current) {
      current.classList.remove('active');
      current.removeAttribute('aria-current');
    }
    current = a;
    if (a) {
      a.classList.add('active');
      a.setAttribute('aria-current', 'location');
    }
    var id = a ? decodeURIComponent(a.getAttribute('href').slice(1)) : '';
    if (mobileActive) mobileActive.classList.remove('active');
    mobileActive = (id && mobileLinks[id]) || null;
    if (mobileActive) mobileActive.classList.add('active');
    updateMobileCurrent(a);
    keepActiveInView(a);
  }
  function update() {
    if (lock) {
      activate(lock);
      keepActiveInView(lock);
      return;
    }
    var hit = null;
    for (var i = headings.length - 1; i >= 0; i--) {
      if (headings[i].getBoundingClientRect().top <= OFFSET) { hit = idToLink[headings[i].id] || null; break; }
    }
    /* 滚到页面底部：最后几节可能始终越不过阅读线（短页面尤其明显，
       关于页的两节就是这样），此时点亮视口里最后一个可见标题，
       保证目录最后几项也有亮起的时候。 */
    var doc = document.documentElement;
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4 && doc.scrollHeight > window.innerHeight + 8) {
      for (var j = headings.length - 1; j >= 0; j--) {
        if (headings[j].getBoundingClientRect().top < window.innerHeight) {
          hit = idToLink[headings[j].id] || hit;
          break;
        }
      }
    }
    activate(hit);
    /* 滚动期间先不滚面板；scrollend 后 .toc-scrolling 被移除，
       schedule 会再跑一次，把当前节滚进可视区。 */
    keepActiveInView(hit || current);
  }

  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; update(); });
  }

  if ('IntersectionObserver' in window) {
    /* 观察区 = 阅读线以下的整个视口：标题向上越过阅读线（离开）或回到线下（进入）都会触发。 */
    var io = new IntersectionObserver(schedule, { rootMargin: '-' + OFFSET + 'px 0px 0px 0px' });
    headings.forEach(function (h) { io.observe(h); });
    /* 校正：快速拖动时标题可能一帧之内从视口下方跳到阅读线上方，IO 不会报。
       停下后补算一次；没有 scrollend 的浏览器（Safari）用 150ms 防抖代替，仍不是每帧测量。 */
    if (hasScrollEnd) {
      window.addEventListener('scrollend', schedule);
    } else {
      var settle = null;
      window.addEventListener('scroll', function () {
        if (settle) clearTimeout(settle);
        settle = setTimeout(schedule, 150);
      }, { passive: true });
    }
  } else {
    window.addEventListener('scroll', schedule, { passive: true });
  }
  window.addEventListener('resize', schedule, { passive: true });

  /* 点目录：立即点亮被点的那一项，并锁住它，直到用户下一次主动滚动。
     跳转本身走原生锚点。 */
  nav.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && nav.contains(a)) {
      lock = a;
      activate(a);
    }
  });

  update();
})();
