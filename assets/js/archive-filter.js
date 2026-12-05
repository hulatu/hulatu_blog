// Archive page category filter: 全部 shows every group, a category shows only
// its own. Without JS every group stays visible and the links just scroll.
(function () {
  var nav = document.querySelector('.archive-cats');
  if (!nav) return;
  var links = Array.prototype.slice.call(nav.querySelectorAll('a'));
  var groups = Array.prototype.slice.call(document.querySelectorAll('.archive-group'));
  if (!groups.length) return;

  function apply(id) {
    links.forEach(function (a) {
      a.setAttribute('aria-pressed', String(a.getAttribute('href') === '#' + id));
    });
    groups.forEach(function (g) {
      g.hidden = id !== 'all' && g.id !== id;
    });
  }

  nav.addEventListener('click', function (event) {
    var a = event.target.closest('a[href^="#"]');
    if (!a) return;
    event.preventDefault();
    var id = a.getAttribute('href').slice(1);
    history.replaceState(null, '', '#' + id);
    apply(id);
  });

  var hash = decodeURIComponent((location.hash || '').slice(1));
  var known = groups.some(function (g) { return g.id === hash; });
  apply(known ? hash : 'all');
})();
