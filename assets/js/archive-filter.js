// Archive page category filter: 全部 is a single newest-first list; picking a
// category narrows that same list in place. Without JS the links go to the
// category pages instead, which are already chronological.
(function () {
  var nav = document.querySelector('.archive-cats');
  var list = document.getElementById('archive-list');
  if (!nav || !list) return;
  var links = Array.prototype.slice.call(nav.querySelectorAll('a[data-cat]'));
  var items = Array.prototype.slice.call(list.querySelectorAll('.post-item'));
  var count = document.getElementById('archive-count');
  if (!links.length || !items.length) return;

  function apply(cat) {
    links.forEach(function (a) {
      a.setAttribute('aria-pressed', String((a.getAttribute('data-cat') || '') === cat));
    });
    var shown = 0;
    items.forEach(function (li) {
      var cats = ' ' + (li.getAttribute('data-cats') || '') + ' ';
      var on = !cat || cats.indexOf(' ' + cat + ' ') !== -1;
      li.hidden = !on;
      if (on) shown++;
    });
    if (count) count.textContent = String(shown);
  }

  nav.addEventListener('click', function (event) {
    var a = event.target.closest('a[data-cat]');
    if (!a) return;
    event.preventDefault();
    var cat = a.getAttribute('data-cat') || '';
    history.replaceState(null, '', cat ? '#cat-' + encodeURIComponent(cat) : '#all');
    apply(cat);
  });

  var hash = decodeURIComponent((location.hash || '').slice(1));
  var initial = hash.indexOf('cat-') === 0 ? hash.slice(4) : '';
  var known = links.some(function (a) { return (a.getAttribute('data-cat') || '') === initial; });
  apply(known ? initial : '');
})();
