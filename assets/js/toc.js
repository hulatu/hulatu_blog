
(function () {
  var toc = document.querySelector('div.toc');
  if (!toc) return;
  var nav = toc.querySelector('.toc-nav');
  if (!nav || !nav.querySelector('a')) {
    toc.style.display = 'none';
    return;
  }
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
  toc.addEventListener('pointerenter', function () { keepActiveInView(current); });
  nav.addEventListener('focusin', function () { requestAnimationFrame(function () { keepActiveInView(current); }); });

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
  var mobileLinks = {};
  Array.prototype.forEach.call(document.querySelectorAll('.toc-mobile-list a[href^="#"]'), function (a) {
    var id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (!mobileLinks[id]) mobileLinks[id] = a;
  });
  var mobileActive = null;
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
    keepActiveInView(hit || current);
  }

  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; update(); });
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(schedule, { rootMargin: '-' + OFFSET + 'px 0px 0px 0px' });
    headings.forEach(function (h) { io.observe(h); });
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

  nav.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a && nav.contains(a)) {
      lock = a;
      activate(a);
    }
  });

  update();
})();
