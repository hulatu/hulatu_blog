
(function () {
  var indexCache = null;
  var selectedIdx = 0;
  var currentItems = [];
  var themeTimer = null;
  var vtSeq = 0;
  var vtRunning = false;

  var VT_EASE_FALLBACK = 'cubic-bezier(0.33, 1, 0.68, 1)';

  function vtEase() {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue('--hl-ease-out').trim();
      return v || VT_EASE_FALLBACK;
    } catch (err) {
      return VT_EASE_FALLBACK;
    }
  }

  var indexPromise = null;
  var indexFailed = false;

  function loadIndex() {
    if (indexCache) return Promise.resolve(indexCache);
    if (indexPromise) return indexPromise;
    indexFailed = false;
    indexPromise = fetch('/index.json')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {

        indexCache = (Array.isArray(data) ? data : []).map(function (p) {
          return {
            title: p.title || p.t || '',
            url: p.url || p.u || '',
            date: p.date || '',
            section: p.section || (p.g && p.g[0]) || '文章',
            summary: p.summary || p.d || '',
            headings: Array.isArray(p.h) ? p.h : [],
            keywords: Array.isArray(p.k) ? p.k : []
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

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function applyTheme(theme, persist, animate) {
    if (animate && !prefersReducedMotion()) {
      document.documentElement.classList.add('hl-theme-transition');
      if (themeTimer) clearTimeout(themeTimer);
      themeTimer = setTimeout(function () {
        document.documentElement.classList.remove('hl-theme-transition');
        themeTimer = null;
      }, 360);
    }
    document.documentElement.setAttribute('data-theme', theme);
    var themeBtn = document.getElementById('hlThemeBtn');
    if (themeBtn) themeBtn.setAttribute('aria-label', theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    var meta = document.getElementById('hl-theme-color');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#111214' : '#FCFCFA');
    var slot = document.getElementById('giscus-slot');
    if (slot) slot.dataset.theme = theme;
    var frame = document.querySelector('iframe.giscus-frame');
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage({ giscus: { setConfig: { theme: theme } } }, 'https://giscus.app');
    }
    if (persist !== false) {
      try { localStorage.setItem('hl-theme', theme); } catch (e) {}
    }
  }

  function spinThemeIcon() {
    if (prefersReducedMotion()) return;
    var icon = document.getElementById('hlThemeIcon');
    if (!icon) return;
    icon.classList.remove('hl-theme-spin');
    void icon.offsetWidth;
    icon.classList.add('hl-theme-spin');
  }

  function toggleTheme(e) {
    if (vtRunning) return;
    var cur = document.documentElement.getAttribute('data-theme');
    var next = cur === 'dark' ? 'light' : 'dark';

    if (prefersReducedMotion() || typeof document.startViewTransition !== 'function') {
      applyTheme(next, true, true);
      spinThemeIcon();
      return;
    }

    var btn = document.getElementById('hlThemeBtn');
    var x = window.innerWidth / 2;
    var y = 0;
    if (e && e.detail > 0 && (e.clientX || e.clientY)) {
      x = e.clientX;
      y = e.clientY;
    } else if (btn) {
      var rect = btn.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    var radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    var ease = vtEase();

    var root = document.documentElement;
    root.style.setProperty('--hl-vt-x', x + 'px');
    root.style.setProperty('--hl-vt-y', y + 'px');
    root.classList.add('hl-vt-theme');
    var seq = ++vtSeq;
    var transition;
    try {
      transition = document.startViewTransition(function () {
        applyTheme(next, true, false);
      });
    } catch (err) {
      root.classList.remove('hl-vt-theme');
      root.style.removeProperty('--hl-vt-x');
      root.style.removeProperty('--hl-vt-y');
      applyTheme(next, true, true);
      spinThemeIcon();
      return;
    }
    vtRunning = true;
    transition.finished.finally(function () {
      if (seq !== vtSeq) return;
      vtRunning = false;
      root.classList.remove('hl-vt-theme');
      root.style.removeProperty('--hl-vt-x');
      root.style.removeProperty('--hl-vt-y');
    }).catch(function () {});

    transition.ready.then(function () {
      try {
        root.animate(
          {
            clipPath: [
              'circle(0px at ' + x + 'px ' + y + 'px)',
              'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'
            ]
          },
          {
            duration: 500,
            easing: ease,
            fill: 'both',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      } catch (err) {}
      try {
        root.animate(
          {
            transform: ['rotate(-360deg) scale(0.55)', 'rotate(0deg) scale(1)']
          },
          {
            duration: 550,
            easing: ease,
            fill: 'both',
            pseudoElement: '::view-transition-new(hl-theme-icon)'
          }
        );
      } catch (err) {}
    }).catch(function () {});
  }

  function openRandomPost() {
    loadIndex().then(function (posts) {
      if (!posts.length) return;
      var pick = posts[Math.floor(Math.random() * posts.length)];
      if (pick && pick.url) window.location.href = pick.url;
    });
  }

  var nav = document.querySelector('header nav');
  if (nav && !document.getElementById('hlThemeBtn')) {
    var bar = document.createElement('span');
    bar.className = 'hl-toolbar';

    bar.innerHTML =
      '<button type="button" class="hl-ctrl-btn" id="hlOpenCmdBtn" aria-label="站内搜索">搜索 <span class="hl-kbd">/</span></button>' +
      '<button type="button" class="hl-ctrl-btn" id="hlThemeBtn" aria-label="切换深浅色模式"><span id="hlThemeIcon"><svg class="hl-theme-svg hl-i-moon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="hl-theme-svg hl-i-sun" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></span></button>';
    nav.appendChild(bar);
  }
  var openCmdBtn = document.getElementById('hlOpenCmdBtn');
  var themeToggleBtn = document.getElementById('hlThemeBtn');
  if (openCmdBtn) openCmdBtn.addEventListener('click', openCmd);

  if (openCmdBtn) {
    var warmIndex = function () { loadIndex(); };
    openCmdBtn.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') warmIndex();
    }, { once: true });
    openCmdBtn.addEventListener('touchstart', warmIndex, { once: true, passive: true });
  }
  if (themeToggleBtn) themeToggleBtn.addEventListener('click', toggleTheme);

  var archiveRandom = document.getElementById('archive-random');
  if (archiveRandom) {
    archiveRandom.addEventListener('click', function (e) {
      e.preventDefault();
      openRandomPost();
    });
  }

  applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false);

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

  function snippet(text, q, max) {
    text = String(text || '');
    var i = text.toLowerCase().indexOf(q);
    var start = i > max - q.length - 2 ? Math.max(0, i - 4) : 0;
    var out = text.slice(start, start + max);
    return (start > 0 ? '…' : '') + out + (start + max < text.length ? '…' : '');
  }

  function renderCmd(posts) {
    var q = (input.value || '').trim().toLowerCase();

    function arrayHit(arr, needle) {
      arr = arr || [];
      for (var i = 0; i < arr.length; i++) {
        var v = arr[i];
        if (v && String(v).toLowerCase().indexOf(needle) !== -1) return String(v);
      }
      return '';
    }

    var matched = [];
    posts.forEach(function (p, idx) {
      var score = 0;
      var hit = '';
      var hitKind = '';
      if (!q) {
        score = 1;
      } else if (p.title && p.title.toLowerCase().indexOf(q) !== -1) {
        score = 4;
      } else if ((hit = arrayHit(p.headings, q))) {
        score = 3;
        hitKind = '章节';
      } else if ((hit = arrayHit(p.keywords, q))) {
        score = 2;
        hitKind = '相关';
      } else if (p.summary && p.summary.toLowerCase().indexOf(q) !== -1) {
        score = 1;
        hitKind = '引用';
        hit = p.summary;
      }
      if (score) matched.push({ p: p, score: score, hit: hit, hitKind: hitKind, idx: idx });
    });

    matched.sort(function (a, b) {
      return b.score - a.score || a.idx - b.idx;
    });

    currentItems = matched.slice(0, 10).map(function (m) {
      var p = m.p;
      var metaHtml = esc(p.date || p.section);
      if (m.hit) {
        metaHtml = esc(m.hitKind + ' · ') + markHit(snippet(m.hit, q, 18), q);
      }
      return {
        label: p.title,
        labelHtml: m.score === 4 ? markHit(p.title, q) : esc(p.title),
        metaHtml: metaHtml,
        fullMeta: m.hit ? m.hitKind + ' · ' + m.hit : (p.date || p.section),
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
    if (!q || '深色'.indexOf(q) !== -1 || 'theme'.indexOf(q) !== -1) {
      currentItems.push({ label: '切换浅色 / 深色模式', meta: '主题', action: toggleTheme });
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
