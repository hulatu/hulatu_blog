(function () {
  var links = document.querySelectorAll('.toc-nav a[href^="#"], .toc-mobile-nav a[href^="#"]');
  if (!links.length || !('IntersectionObserver' in window)) return;

  var allLinks = Array.prototype.slice.call(links);
  var byId = {};
  var headings = [];
  links.forEach(function (link) {
    var id = link.getAttribute('href').slice(1);
    try { id = decodeURIComponent(id); } catch (error) {}
    var heading = document.getElementById(id);
    if (!heading) return;
    if (!byId[id]) {
      byId[id] = [];
      headings.push(heading);
    }
    byId[id].push(link);
  });
  if (!headings.length) return;

  var activeId = '';
  /* 子目录高亮时把所属的上一级（以及更上层）目录也标成 .is-parent：
     只改视觉，aria-current 仍只留给当前小节。
     同时在父级 li 上量出「父级圆点底部 → 当前分支所在 li 顶部」这段主线的起点与长度
     （--toc-branch-start / --toc-branch-len），让竖线从父级圆点一路连续变蓝，
     不因子项排在第二、第三个而断在灰色主线里。 */
  function clearBranches() {
    var marked = document.querySelectorAll('.toc-nav li.is-branch');
    for (var i = 0; i < marked.length; i++) {
      marked[i].classList.remove('is-branch');
      marked[i].style.removeProperty('--toc-branch-start');
      marked[i].style.removeProperty('--toc-branch-len');
    }
  }
  function markParents(link) {
    var childLi = link.closest('li');
    var parentLi = childLi && childLi.parentElement ? childLi.parentElement.closest('li') : null;
    while (parentLi) {
      var parentLink = null;
      for (var i = 0; i < parentLi.children.length; i++) {
        if (parentLi.children[i].tagName === 'A') { parentLink = parentLi.children[i]; break; }
      }
      if (parentLink) {
        parentLink.classList.add('is-parent');
        if (parentLi.closest('.toc-nav')) {
          var pr = parentLi.getBoundingClientRect();
          var ar = parentLink.getBoundingClientRect();
          var cr = childLi.getBoundingClientRect();
          var start = ar.top - pr.top + ar.height / 2 + 4.5;
          var len = cr.top - pr.top - start;
          if (pr.height > 0 && len > 0) {
            parentLi.classList.add('is-branch');
            parentLi.style.setProperty('--toc-branch-start', start.toFixed(2) + 'px');
            parentLi.style.setProperty('--toc-branch-len', len.toFixed(2) + 'px');
          }
        }
      }
      childLi = parentLi;
      parentLi = parentLi.parentElement ? parentLi.parentElement.closest('li') : null;
    }
  }
  function activate(id) {
    if (id === activeId) return;
    allLinks.forEach(function (link) {
      link.classList.remove('active', 'is-parent');
      link.removeAttribute('aria-current');
    });
    clearBranches();
    activeId = id;
    (byId[id] || []).forEach(function (link) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'location');
      markParents(link);
    });
  }

  var visible = {};
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      visible[entry.target.id] = entry.isIntersecting;
    });
    var active = activeId || headings[0].id;
    for (var i = 0; i < headings.length; i++) {
      if (visible[headings[i].id]) {
        active = headings[i].id;
        break;
      }
    }
    activate(active);
  }, { rootMargin: '-16px 0px 0px 0px', threshold: 0 });

  activate(headings[0].id);
  headings.forEach(function (heading) { observer.observe(heading); });

  /* 桌面侧栏与移动折叠目录互斥显示：跨断点后重算一次树枝长度，避免沿用隐藏时的测量值。 */
  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var id = activeId;
      activeId = '';
      activate(id);
    }, 120);
  });
})();
