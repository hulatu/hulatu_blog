
(function () {
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var root = document.documentElement;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  var lazyImgs = document.querySelectorAll('.image-zoom-label > img[loading="lazy"]');
  if (lazyImgs.length) {
    root.classList.add('img-fade');
    each(lazyImgs, function (img) {
      if (img.complete) return;
      img.classList.add('img-wait');
      var show = function () { img.classList.remove('img-wait'); };

      var done = function () {
        if (typeof img.decode !== 'function') return show();
        setTimeout(show, 800);
        img.decode().then(show, show);
      };
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', show, { once: true });
    });
  }

  var toast = null;
  var toastTimer = null;

  function showToast(text) {
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'hl-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    requestAnimationFrame(function () {
      toast.textContent = text;
      toast.classList.add('is-on');
    });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 1600);
  }

  window.hlAnnounce = showToast;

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
    copyText(url).then(function () { showToast('已复制本节链接'); }, function () {});
  });

  var runChart = document.querySelector('.chart');
  if (runChart && runChart.scrollWidth > runChart.clientWidth) runChart.tabIndex = 0;

  var charts = document.querySelectorAll('.chart, .heatmap-block');
  if (charts.length && !reduce && 'IntersectionObserver' in window) {
    root.classList.add('chart-anim');
    var bars = document.querySelectorAll('.chart .month-bar');
    each(bars, function (bar, i) {
      bar.style.transitionDelay = Math.min((bars.length - 1 - i) * 25, 400) + 'ms';
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { threshold: 0.25 });
    each(charts, function (el) { io.observe(el); });
  }

  var POST = /^\/posts\/\d{4}\//;
  var LISTPAGE = /^\/(?:archive\/|weekly\/|posts\/|categories\/[^/]+\/|tags\/[^/]+\/)?$/;
  var LISTLINKS = 'ul.blog-posts a, .recent-posts a';

  window.addEventListener('pageswap', function (e) {
    var act = e.activation;
    if (!e.viewTransition || !act || !act.entry) return;
    var to = new URL(act.entry.url);
    if (to.origin !== location.origin) return;
    var el = null;
    if (POST.test(to.pathname)) {
      var links = document.querySelectorAll(LISTLINKS);
      for (var i = 0; i < links.length; i++) {
        if (links[i].pathname === to.pathname) { el = links[i]; break; }
      }
    } else if (POST.test(location.pathname) && LISTPAGE.test(to.pathname)) {
      el = document.querySelector('main h1');
    }
    if (!el) return;
    el.style.viewTransitionName = 'post-title';
    el.setAttribute('data-vt-title', '');
  });

  if (!reduce && typeof document.startViewTransition === 'function') {
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest && e.target.closest('button[popovertarget]');
      if (!btn) return;
      var pop = document.getElementById(btn.getAttribute('popovertarget'));
      if (!pop || !pop.classList.contains('image-zoom-overlay') || typeof pop.showPopover !== 'function') return;
      var fig = pop.closest('figure');
      var thumb = (pop.dataset.zoomThumb && document.getElementById(pop.dataset.zoomThumb)) ||
        (fig && fig.querySelector('.zoomable-image'));
      var pic = pop.querySelector('.image-zoom-pic');
      if (!thumb || !pic) return;
      if (pop.hasAttribute('data-collage-zoom') && thumb.naturalWidth) {
        pop.style.setProperty('--zw', thumb.naturalWidth);
        pop.style.setProperty('--zh', thumb.naturalHeight);
      }
      var opening = !pop.matches(':popover-open');
      if (!opening) {
        var r = thumb.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
      }
      e.preventDefault();
      if (opening && thumb.currentSrc) {
        pic.style.setProperty('--zoom-thumb', 'url("' + thumb.currentSrc.replace(/"/g, '%22') + '")');
      }
      var from = opening ? thumb : pic;
      var to = opening ? pic : thumb;
      from.style.viewTransitionName = 'zoom-img';
      root.classList.add('hl-vt-zoom');
      var t;
      try {
        t = document.startViewTransition(function () {
          from.style.viewTransitionName = '';
          to.style.viewTransitionName = 'zoom-img';
          if (opening) pop.showPopover({ source: btn }); else pop.hidePopover();
        });
      } catch (err) {
        from.style.viewTransitionName = '';
        root.classList.remove('hl-vt-zoom');
        if (opening) pop.showPopover({ source: btn }); else pop.hidePopover();
        return;
      }
      t.finished.finally(function () {
        to.style.viewTransitionName = '';
        root.classList.remove('hl-vt-zoom');
      }).catch(function () {});
    });
  }

  var collage = document.querySelector('.hl-collage[data-collage]');
  if (collage) {
    var hoverPlay = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    each(collage.querySelectorAll('.hl-collage-item'), function (el) {
      var video = el.querySelector('video[data-collage-video]');
      var videoLoaded = false;

      function startVideo() {
        if (!video || !hoverPlay || reduce) return;
        if (!videoLoaded) {
          var mp4 = video.getAttribute('data-src-mp4');
          var webm = video.getAttribute('data-src-webm');
          var canMp4 = video.canPlayType && video.canPlayType('video/mp4; codecs="avc1.42E01E"');
          video.muted = true;
          video.playsInline = true;
          video.src = (canMp4 && mp4) ? mp4 : (webm || mp4);
          videoLoaded = true;
        }
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      }

      function stopVideo() {
        if (!video || video.paused) return;
        video.pause();
        try { video.currentTime = 0; } catch (err) {}
      }

      el.addEventListener('pointerenter', startVideo);
      el.addEventListener('pointerleave', stopVideo);
    });
  }
})();
