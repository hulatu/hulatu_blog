(function () {
  var links = document.querySelectorAll('.toc-nav a[href^="#"], .toc-mobile-nav a[href^="#"]');
  if (!links.length || !('IntersectionObserver' in window)) return;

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
  function activate(id) {
    if (id === activeId) return;
    (byId[activeId] || []).forEach(function (link) {
      link.classList.remove('active');
      link.removeAttribute('aria-current');
    });
    activeId = id;
    (byId[id] || []).forEach(function (link) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'location');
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
})();
