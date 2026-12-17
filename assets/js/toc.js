(function () {
  var side = document.querySelector('div.toc');
  var mobile = document.querySelector('.toc-mobile');
  var navs = [];
  if (side) { var sn = side.querySelector('.toc-nav'); if (sn) navs.push(sn); }
  if (mobile) { var mn = mobile.querySelector('.toc-mobile-nav'); if (mn) navs.push(mn); }
  if (!navs.length) return;

  var OFFSET = 100;
  var idToLinks = {};
  var headings = [];
  var navHasLinks = [];

  navs.forEach(function (nav) {
    var n = 0;
    Array.prototype.forEach.call(nav.querySelectorAll('a[href^="#"]'), function (a) {
      var raw = a.getAttribute('href').slice(1), id;
      try { id = decodeURIComponent(raw); } catch (e) { id = raw; }
      var h = document.getElementById(id);
      if (!h) return;
      if (!idToLinks[id]) { idToLinks[id] = []; headings.push(h); }
      if (idToLinks[id].indexOf(a) === -1) idToLinks[id].push(a);
      n++;
    });
    navHasLinks.push(n);
  });

  if (!headings.length) {
    if (side) side.style.display = 'none';
    if (mobile) mobile.hidden = true;
    return;
  }
  navs.forEach(function (nav, i) {
    if (!navHasLinks[i]) {
      var box = nav.closest('div.toc') || nav.closest('.toc-mobile');
      if (box) box.style.display = 'none';
    }
  });

  var hasScrollEnd = 'onscrollend' in window;
  var timer = null;
  var currentId = null;
  var lock = null;

  function activeLink() {
    if (!currentId || !idToLinks[currentId] || !side) return null;
    for (var i = 0; i < idToLinks[currentId].length; i++) {
      if (side.contains(idToLinks[currentId][i])) return idToLinks[currentId][i];
    }
    return null;
  }

  function keepActiveInView(a) {
    if (!side || !a || side.classList.contains('toc-scrolling') || side.scrollHeight <= side.clientHeight) return;
    var ar = a.getBoundingClientRect();
    var tr = side.getBoundingClientRect();
    var pad = 12;
    if (ar.top < tr.top + pad) side.scrollTop -= (tr.top + pad - ar.top);
    else if (ar.bottom > tr.bottom - pad) side.scrollTop += (ar.bottom - (tr.bottom - pad));
  }

  function activate(id) {
    if (id === currentId) return;
    if (currentId && idToLinks[currentId]) {
      idToLinks[currentId].forEach(function (a) {
        a.classList.remove('active');
        a.removeAttribute('aria-current');
      });
    }
    currentId = id;
    if (id && idToLinks[id]) {
      idToLinks[id].forEach(function (a) {
        a.classList.add('active');
        a.setAttribute('aria-current', 'location');
      });
    }
    keepActiveInView(activeLink());
  }

  if (side) {
    window.addEventListener('scroll', function () {
      if (!side.classList.contains('toc-scrolling')) side.classList.add('toc-scrolling');
      if (hasScrollEnd) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { side.classList.remove('toc-scrolling'); }, 150);
    }, { passive: true });
    if (hasScrollEnd) {
      window.addEventListener('scrollend', function () { side.classList.remove('toc-scrolling'); });
    }
    side.addEventListener('pointerenter', function () { keepActiveInView(activeLink()); });
    navs[0].addEventListener('focusin', function () {
      requestAnimationFrame(function () { keepActiveInView(activeLink()); });
    });
  }

  function unlock() {
    if (!lock) return;
    lock = null;
    schedule();
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (type) {
    window.addEventListener(type, unlock, { passive: true });
  });
  window.addEventListener('pointerdown', function (e) {
    var inside = (side && side.contains(e.target)) || (mobile && mobile.contains(e.target));
    if (!inside) unlock();
  }, { passive: true });

  function update() {
    if (lock) {
      activate(lock);
      return;
    }
    var hit = null;
    for (var i = headings.length - 1; i >= 0; i--) {
      if (headings[i].getBoundingClientRect().top <= OFFSET) { hit = headings[i].id; break; }
    }

    var doc = document.documentElement;
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4 && doc.scrollHeight > window.innerHeight + 8) {
      for (var j = headings.length - 1; j >= 0; j--) {
        if (headings[j].getBoundingClientRect().top < window.innerHeight) {
          hit = headings[j].id;
          break;
        }
      }
    }
    activate(hit);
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

  navs.forEach(function (nav) {
    nav.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || !nav.contains(a)) return;
      var raw = a.getAttribute('href').slice(1), id;
      try { id = decodeURIComponent(raw); } catch (err) { id = raw; }
      lock = id;
      activate(id);
      var box = a.closest('.toc-mobile');
      if (box && box.open) box.open = false;
    });
  });

  update();
})();
