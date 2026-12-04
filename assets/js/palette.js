
(function () {
  var indexCache = null;
  var selectedIdx = 0;
  var currentItems = [];

  var indexPromise = null;
  var indexFailed = false;

  function loadIndex() {
    if (indexCache) return Promise.resolve(indexCache);
    if (indexPromise) return indexPromise;
    indexFailed = false;
    var versionEl = document.querySelector('meta[name="search-index-version"]');
    var version = versionEl ? versionEl.getAttribute('content') : '';
    var indexUrl = '/index.json' + (version ? '?v=' + encodeURIComponent(version) : '');
    indexPromise = fetch(indexUrl)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {

        indexCache = (Array.isArray(data) ? data : []).map(function (p) {
          return {
            title: p.title || p.t || '',
            url: p.url || p.u || '',
            date: p.dt || p.date || '',
            section: p.s || p.section || '文章',
            categories: Array.isArray(p.c) ? p.c : (Array.isArray(p.categories) ? p.categories : []),
            tags: Array.isArray(p.g) ? p.g : (Array.isArray(p.tags) ? p.tags : []),
            summary: p.summary || p.d || ''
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

  function warmIndexOnIdle() {
    var conn = navigator.connection;
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;
    var run = function () { loadIndex(); };
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: 4000 });
    } else {
      setTimeout(run, 3000);
    }
  }

  function renderLoading() {
    resultsEl.setAttribute('aria-busy', 'true');
    resultsEl.innerHTML =
      '<li class="hl-cmd-skel" aria-hidden="true"></li>' +
      '<li class="hl-cmd-skel" aria-hidden="true"></li>' +
      '<li class="hl-cmd-skel" aria-hidden="true"></li>';
  }

  function retryIndex() {
    indexPromise = null;
    indexFailed = false;
    openCmd();
  }

  function openRandomPost() {
    loadIndex().then(function (posts) {
      if (!posts.length) return;
      var pick = posts[Math.floor(Math.random() * posts.length)];
      if (pick && pick.url) window.location.href = pick.url;
    });
  }

  var openCmdBtn = document.getElementById('hlOpenCmdBtn');
  if (openCmdBtn) openCmdBtn.addEventListener('click', openCmd);

  if (openCmdBtn) {
    var warmIndex = function () { loadIndex(); };
    openCmdBtn.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') warmIndex();
    }, { once: true });
    openCmdBtn.addEventListener('touchstart', warmIndex, { once: true, passive: true });
  }

  if (document.prerendering) {
    document.addEventListener('prerenderingchange', warmIndexOnIdle, { once: true });
  } else {
    warmIndexOnIdle();
  }

  var archiveRandom = document.getElementById('archive-random');
  if (archiveRandom) {
    archiveRandom.addEventListener('click', function (e) {
      e.preventDefault();
      openRandomPost();
    });
  }

  var overlay = document.getElementById('hlCmdOverlay');
  var input = document.getElementById('hlCmdInput');
  var resultsEl = document.getElementById('hlCmdResults');
  var statusEl = document.getElementById('hlCmdStatus');

  var hintEl = document.getElementById('hlCmdHint');
  var platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '';
  if (hintEl && !/Mac|iPhone|iPad|iPod/i.test(platform)) hintEl.textContent = '按 / 或 Ctrl K 随时唤起';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function markHit(text, q) {
    text = String(text || '');
    var i = q ? text.toLowerCase().indexOf(q) : -1;
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }

  function norm(value) {
    return String(value == null ? '' : value).toLowerCase();
  }

  function firstHit(list, q) {
    for (var i = 0; i < list.length; i++) {
      if (norm(list[i]).indexOf(q) !== -1) return list[i];
    }
    return '';
  }

  function renderCmd(posts) {
    var q = (input.value || '').trim().toLowerCase();

    var matched = [];
    posts.forEach(function (p, idx) {
      var score = 0;
      var reason = '';
      var hit = '';
      if (!q) {
        score = 1;
      } else {
        var catHit = firstHit(p.categories, q);
        var tagHit = firstHit(p.tags, q);
        if (norm(p.title).indexOf(q) !== -1) {
          score = 5;
          reason = 'title';
        } else if (catHit) {
          score = 3.5;
          reason = 'category';
          hit = catHit;
        } else if (tagHit) {
          score = 3;
          reason = 'tag';
          hit = tagHit;
        } else if (norm(p.summary).indexOf(q) !== -1) {
          score = 1;
          reason = 'summary';
        }
      }
      if (score) matched.push({ p: p, score: score, idx: idx, reason: reason, hit: hit });
    });

    matched.sort(function (a, b) {
      return b.score - a.score || a.idx - b.idx;
    });

    currentItems = matched.slice(0, 10).map(function (m) {
      var p = m.p;
      var metaHtml = esc(p.date || p.section);
      var fullMeta = p.date || p.section;
      if (m.reason === 'category') {
        metaHtml = '分类 · ' + markHit(m.hit, q);
        fullMeta = '分类 · ' + m.hit;
      } else if (m.reason === 'tag') {
        metaHtml = '标签 · #' + markHit(m.hit, q);
        fullMeta = '标签 · #' + m.hit;
      } else if (m.reason === 'summary') {
        metaHtml = '摘要';
        fullMeta = '摘要';
      }
      return {
        label: p.title,
        labelHtml: m.reason === 'title' ? markHit(p.title, q) : esc(p.title),
        metaHtml: metaHtml,
        fullMeta: fullMeta,
        url: p.url
      };
    });

    resultsEl.removeAttribute('aria-busy');
    if (indexFailed) {
      currentItems.unshift({ label: '搜索索引加载失败，点这里重试', meta: '重试', action: retryIndex });
    }

    var randomItem = { label: '随机读一篇文章（Surprise me）', meta: '快捷指令', action: openRandomPost };
    var hasRandom = false;
    if (!q || '随机'.indexOf(q) !== -1 || 'random'.indexOf(q) !== -1) {
      currentItems.push(randomItem);
      hasRandom = true;
    }

    var noMatch = !!q && !matched.length;
    if (noMatch) {
      currentItems.push({ label: '去归档页，按分类 / 系列浏览', meta: '归档', url: '/archive/' });
      currentItems.push({ label: '打开网站地图', meta: '地图', url: '/map/' });
      if (!hasRandom) currentItems.push(randomItem);
    }

    if (selectedIdx >= currentItems.length) selectedIdx = 0;

    announce(
      indexFailed ? '搜索索引加载失败，可以选择重试' :
      noMatch ? '没有找到相关文章，列出了其他入口' :
      q ? '找到 ' + matched.length + ' 篇' + (matched.length > 10 ? '，显示前 10 篇' : '') : ''
    );

    if (!currentItems.length) {
      resultsEl.innerHTML = '<li style="padding:14px;text-align:center;color:var(--hl-mute);font-size:13.5px;">没有找到匹配的内容</li>';
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      return;
    }

    resultsEl.innerHTML = '';
    if (noMatch) {
      var empty = document.createElement('li');
      empty.className = 'hl-cmd-empty';
      empty.setAttribute('aria-hidden', 'true');
      empty.textContent = '没有找到「' + (input.value || '').trim() + '」相关的文章，可以试试：';
      resultsEl.appendChild(empty);
    }

    currentItems.forEach(function (item, idx) {
      var li = document.createElement('li');
      li.setAttribute('role', 'none');
      var el = document.createElement(item.url ? 'a' : 'button');
      if (item.url) el.href = item.url; else el.type = 'button';
      el.id = 'hlCmdOpt' + idx;
      el.className = 'hl-cmd-item';
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', 'false');
      el.tabIndex = -1;
      if (item.fullMeta) el.title = item.label + ' — ' + item.fullMeta;
      el.innerHTML = '<span>' + (item.labelHtml || esc(item.label)) + '</span><span class="hl-tag-pill">' + (item.metaHtml || esc(item.meta)) + '</span>';
      el.addEventListener('click', function (e) {
        if (item.url) {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          closeCmd();
          return;
        }
        closeCmd();
        item.action();
      });
      el.addEventListener('pointermove', function () {
        if (selectedIdx !== idx) setSelected(idx, false);
      });
      li.appendChild(el);
      resultsEl.appendChild(li);
    });

    input.setAttribute('aria-expanded', 'true');
    setSelected(selectedIdx, true);
  }

  function setSelected(idx, scroll) {
    var opts = resultsEl.querySelectorAll('.hl-cmd-item');
    if (!opts.length) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    if (idx < 0 || idx >= opts.length) idx = 0;
    selectedIdx = idx;
    for (var i = 0; i < opts.length; i++) {
      var on = i === idx;
      opts[i].classList.toggle('selected', on);
      opts[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var sel = opts[idx];
    input.setAttribute('aria-activedescendant', sel.id);
    if (!scroll) return;
    var listRect = resultsEl.getBoundingClientRect();
    var itemRect = sel.getBoundingClientRect();
    if (itemRect.top < listRect.top) {
      resultsEl.scrollTop -= (listRect.top - itemRect.top);
    } else if (itemRect.bottom > listRect.bottom) {
      resultsEl.scrollTop += (itemRect.bottom - listRect.bottom);
    }
  }

  var announceTimer = null;
  function announce(text) {
    if (!statusEl) return;
    if (announceTimer) clearTimeout(announceTimer);
    announceTimer = setTimeout(function () { statusEl.textContent = text; }, 400);
  }

  function resetA11y() {
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    if (announceTimer) clearTimeout(announceTimer);
    if (statusEl) statusEl.textContent = '';
  }

  function activate(item, newTab) {
    if (item.url) {
      if (newTab) {
        window.open(item.url, '_blank', 'noopener');
        return;
      }
      closeCmd();
      window.location.href = item.url;
      return;
    }
    closeCmd();
    item.action();
  }

  var hasModal = typeof overlay.showModal === 'function';

  function lockPageScroll() {
    document.documentElement.classList.add('hl-cmd-open');
  }
  function unlockPageScroll() {
    document.documentElement.classList.remove('hl-cmd-open');
  }

  function openCmd() {
    overlay.classList.add('open');
    lockPageScroll();
    if (hasModal && !overlay.open) overlay.showModal();
    input.value = '';
    selectedIdx = 0;
    if (!indexCache) renderLoading();
    loadIndex().then(renderCmd);
    setTimeout(function () { input.focus(); }, 20);
  }

  function closeCmd() {
    overlay.classList.remove('open');
    unlockPageScroll();
    if (hasModal && overlay.open) overlay.close();
    resetA11y();
  }

  overlay.addEventListener('close', function () {
    overlay.classList.remove('open');
    unlockPageScroll();
    resetA11y();
  });

  overlay.addEventListener('click', function (e) { if (e.target === overlay) closeCmd(); });
  var closeBtn = document.getElementById('hlCmdClose');
  if (closeBtn) closeBtn.addEventListener('click', closeCmd);
  input.addEventListener('input', function () { selectedIdx = 0; loadIndex().then(renderCmd); });

  document.addEventListener('keydown', function (e) {
    var tag = document.activeElement ? document.activeElement.tagName : '';
    var isTyping = tag === 'INPUT' || tag === 'TEXTAREA';
    if ((e.key === '/' && !isTyping) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (overlay.classList.contains('open')) closeCmd(); else openCmd();
      return;
    }
    if (!overlay.classList.contains('open')) return;
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Tab') {
      var focusables = Array.prototype.filter.call(
        overlay.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
        function (el) { return el.tabIndex >= 0 && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }
      );
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (focusables.length === 1) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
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
})();
