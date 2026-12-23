(function () {
  var overlay = document.getElementById('hlCmdOverlay');
  var input = document.getElementById('hlCmdInput');
  var resultsEl = document.getElementById('hlCmdResults');
  var statusEl = document.getElementById('hlCmdStatus');
  if (!overlay || !input || !resultsEl) return;

  var indexCache = null;
  var indexPromise = null;
  var indexFailed = false;
  var selectedIdx = 0;
  var currentItems = [];
  var indexVerMeta = document.querySelector('meta[name="index-version"]');
  var indexUrl = '/index.json' + (indexVerMeta && indexVerMeta.getAttribute('content')
    ? '?v=' + encodeURIComponent(indexVerMeta.getAttribute('content')) : '');

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(value) {
    return String(value == null ? '' : value).toLowerCase();
  }

  function loadIndex() {
    if (indexCache) return Promise.resolve(indexCache);
    if (indexPromise) return indexPromise;
    indexFailed = false;
    indexPromise = fetch(indexUrl)
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        indexCache = (Array.isArray(data) ? data : []).map(function (item) {
          return {
            title: item.t || '',
            url: item.u || '',
            categories: Array.isArray(item.c) ? item.c : [],
            summary: item.d || '',
            date: item.dt || '',
            section: item.s || '文章'
          };
        });
        return indexCache;
      })
      .catch(function () {
        indexFailed = true;
        indexPromise = null;
        return [];
      });
    return indexPromise;
  }

  function announce(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function renderLoading() {
    resultsEl.setAttribute('aria-busy', 'true');
    resultsEl.innerHTML = '<li class="hl-cmd-empty">正在加载…</li>';
  }

  function resetA11y() {
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    announce('');
  }

  function setSelected(idx, scroll) {
    var options = resultsEl.querySelectorAll('.hl-cmd-item');
    if (!options.length) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    if (idx < 0 || idx >= options.length) idx = 0;
    selectedIdx = idx;
    for (var i = 0; i < options.length; i++) {
      var selected = i === idx;
      options[i].classList.toggle('selected', selected);
      options[i].setAttribute('aria-selected', selected ? 'true' : 'false');
    }
    var item = options[idx];
    input.setAttribute('aria-activedescendant', item.id);
    if (!scroll) return;
    var listRect = resultsEl.getBoundingClientRect();
    var itemRect = item.getBoundingClientRect();
    if (itemRect.top < listRect.top) {
      resultsEl.scrollTop -= listRect.top - itemRect.top;
    } else if (itemRect.bottom > listRect.bottom) {
      resultsEl.scrollTop += itemRect.bottom - listRect.bottom;
    }
  }

  function renderResults(posts) {
    var query = norm(input.value.trim());
    var matched = query ? posts.filter(function (item) {
      return norm(item.title).indexOf(query) !== -1 ||
        norm(item.summary).indexOf(query) !== -1 ||
        item.categories.some(function (category) { return norm(category).indexOf(query) !== -1; });
    }) : posts;

    currentItems = matched.slice(0, 10);
    if (selectedIdx >= currentItems.length) selectedIdx = 0;
    resultsEl.removeAttribute('aria-busy');
    resultsEl.innerHTML = '';

    if (!currentItems.length) {
      var message = document.createElement('li');
      message.className = 'hl-cmd-empty';
      message.textContent = indexFailed ? '搜索索引加载失败，请稍后重试' : '没有找到匹配的内容';
      resultsEl.appendChild(message);
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      announce(indexFailed ? '搜索索引加载失败' : '没有找到相关内容');
      return;
    }

    currentItems.forEach(function (item, idx) {
      var li = document.createElement('li');
      li.setAttribute('role', 'none');
      var link = document.createElement('a');
      link.href = item.url;
      link.id = 'hlCmdOpt' + idx;
      link.className = 'hl-cmd-item';
      link.setAttribute('role', 'option');
      link.setAttribute('aria-selected', 'false');
      link.tabIndex = -1;
      link.innerHTML = '<span>' + esc(item.title) + '</span><span>' + esc(item.date || item.section) + '</span>';
      link.addEventListener('pointermove', function () {
        if (selectedIdx !== idx) setSelected(idx, false);
      });
      li.appendChild(link);
      resultsEl.appendChild(li);
    });

    input.setAttribute('aria-expanded', 'true');
    setSelected(selectedIdx, true);
    announce(query ? '找到 ' + matched.length + ' 篇' + (matched.length > 10 ? '，显示前 10 篇' : '') : '');
  }

  var hasModal = typeof overlay.showModal === 'function';

  function lockPageScroll() {
    document.documentElement.classList.add('hl-cmd-open');
  }

  function unlockPageScroll() {
    document.documentElement.classList.remove('hl-cmd-open');
  }

  function openCmd() {
    overlay.hidden = false;
    overlay.classList.add('open');
    lockPageScroll();
    if (hasModal && !overlay.open) overlay.showModal();
    input.value = '';
    selectedIdx = 0;
    if (!indexCache) renderLoading();
    loadIndex().then(renderResults);
    setTimeout(function () { input.focus(); }, 20);
  }

  function closeCmd() {
    overlay.classList.remove('open');
    unlockPageScroll();
    if (hasModal && overlay.open) overlay.close();
    resetA11y();
  }

  function activate(item, newTab) {
    if (!item || !item.url) return;
    if (newTab) {
      window.open(item.url, '_blank', 'noopener');
      return;
    }
    closeCmd();
    window.location.href = item.url;
  }

  overlay.addEventListener('close', function () {
    overlay.classList.remove('open');
    unlockPageScroll();
    resetA11y();
  });
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) closeCmd();
  });
  var closeBtn = document.getElementById('hlCmdClose');
  if (closeBtn) closeBtn.addEventListener('click', closeCmd);
  input.addEventListener('input', function () {
    selectedIdx = 0;
    loadIndex().then(renderResults);
  });

  document.addEventListener('keydown', function (e) {
    var active = document.activeElement;
    var tag = active ? active.tagName : '';
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || (active && active.isContentEditable);
    if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (overlay.classList.contains('open')) closeCmd(); else openCmd();
      return;
    }
    if (!overlay.classList.contains('open')) return;
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      closeCmd();
    } else if (e.key === 'ArrowDown' && currentItems.length) {
      e.preventDefault();
      setSelected((selectedIdx + 1) % currentItems.length, true);
    } else if (e.key === 'ArrowUp' && currentItems.length) {
      e.preventDefault();
      setSelected((selectedIdx - 1 + currentItems.length) % currentItems.length, true);
    } else if (e.key === 'Enter' && currentItems[selectedIdx]) {
      e.preventDefault();
      activate(currentItems[selectedIdx], e.metaKey || e.ctrlKey);
    }
  });

  window.__hlOpenCmd = openCmd;
})();
