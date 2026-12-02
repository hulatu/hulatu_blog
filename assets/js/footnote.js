
(function () {
  var refs = document.querySelectorAll('a.footnote-ref[href^="#fn"]');
  if (!refs.length || !('popover' in HTMLElement.prototype)) return;

  var EDGE = 12;
  var GAP = 6;
  var HOVER_OPEN = 300;
  var HOVER_CLOSE = 200;

  var pop = document.createElement('div');
  pop.className = 'fn-pop';
  pop.setAttribute('popover', 'auto');
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('tabindex', '-1');
  var head = document.createElement('p');
  head.className = 'fn-pop-head';
  head.setAttribute('aria-hidden', 'true');
  var body = document.createElement('div');
  body.className = 'fn-pop-body';
  pop.appendChild(head);
  pop.appendChild(body);

  var current = null;
  var closedRef = null;
  var viaKeyboard = false;
  var pinned = false;
  var downWhileOpen = false;
  var downPinned = false;
  var openTimer = null;
  var closeTimer = null;

  function isOpen() {
    return pop.matches(':popover-open');
  }

  function cancelOpen() {
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = null;
    }
  }

  function cancelClose() {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function scheduleClose() {
    cancelClose();
    closeTimer = setTimeout(function () {
      closeTimer = null;
      if (isOpen() && !pinned) pop.hidePopover();
    }, HOVER_CLOSE);
  }

  function noteHTML(li) {
    return li.innerHTML
      .replace(/(?:&nbsp;|\s)*<a\b[^>]*\bclass="[^"]*\bfootnote-backref\b[^"]*"[^>]*>[\s\S]*?<\/a>/g, '')
      .replace(/(<[^>]*?)\sid="[^"]*"/g, '$1');
  }

  function place() {
    if (!current) return;
    var r = current.getBoundingClientRect();
    var vw = document.documentElement.clientWidth;
    var vh = window.innerHeight;
    var w = pop.offsetWidth;
    var h = pop.offsetHeight;
    var left = Math.max(EDGE, Math.min(r.left + r.width / 2 - w / 2, vw - EDGE - w));
    var top = r.bottom + GAP;
    var side = 'below';
    if (top + h > vh - EDGE && r.top - GAP - h >= EDGE) {
      top = r.top - GAP - h;
      side = 'above';
    }
    pop.style.left = left + window.scrollX + 'px';
    pop.style.top = top + window.scrollY + 'px';
    pop.setAttribute('data-side', side);
  }

  function open(ref, li, keyboard, pin) {
    cancelOpen();
    cancelClose();
    if (isOpen()) pop.hidePopover();
    var sup = ref.parentNode;
    sup.parentNode.insertBefore(pop, sup.nextSibling);
    var n = ref.textContent.trim();
    head.textContent = '注 ' + n;
    pop.setAttribute('aria-label', '脚注 ' + n);
    body.innerHTML = noteHTML(li);
    current = ref;
    viaKeyboard = keyboard;
    pinned = pin;
    ref.setAttribute('aria-expanded', 'true');
    pop.showPopover({ source: ref });
    place();
    if (keyboard) pop.focus({ preventScroll: true });
  }

  pop.addEventListener('beforetoggle', function (e) {
    if (e.newState !== 'closed' || !current) return;
    closedRef = current;
    current = null;
    pinned = false;
    cancelOpen();
    cancelClose();
    closedRef.setAttribute('aria-expanded', 'false');
  });

  pop.addEventListener('pointerenter', cancelClose);
  pop.addEventListener('pointerleave', function (e) {
    if (e.pointerType === 'mouse' && !pinned && !e.buttons) scheduleClose();
  });

  pop.addEventListener('toggle', function () {
    var ref = closedRef;
    closedRef = null;
    if (!ref || isOpen() || !viaKeyboard) return;
    if (!document.activeElement || document.activeElement === document.body) ref.focus({ preventScroll: true });
  });

  pop.addEventListener('focusout', function (e) {
    var to = e.relatedTarget;
    if (!to || pop.contains(to) || to === current) return;
    setTimeout(function () {
      var a = document.activeElement;
      if (isOpen() && !pop.contains(a) && a !== current) pop.hidePopover();
    }, 0);
  });

  window.addEventListener('resize', function () {
    if (isOpen()) place();
  });

  refs.forEach(function (ref) {
    var id = decodeURIComponent(ref.getAttribute('href').slice(1));
    var li = document.getElementById(id);
    if (!li) return;
    ref.setAttribute('aria-expanded', 'false');
    ref.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      cancelClose();
      cancelOpen();
      if (isOpen() && (current === ref || pinned)) return;
      openTimer = setTimeout(function () {
        openTimer = null;
        if (isOpen() && pinned) return;
        open(ref, li, false, false);
      }, HOVER_OPEN);
    });
    ref.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      cancelOpen();
      if (isOpen() && current === ref && !pinned) scheduleClose();
    });
    ref.addEventListener('pointerdown', function () {
      downWhileOpen = isOpen() && current === ref;
      downPinned = downWhileOpen && pinned;
    });
    ref.addEventListener('click', function (e) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var keyboard = e.detail === 0;
      var openNow = isOpen() && current === ref;
      var byPointer = !keyboard && downWhileOpen;
      var wasOpen = byPointer || openNow;
      var wasPinned = byPointer ? downPinned : openNow && pinned;
      downWhileOpen = false;
      cancelOpen();
      if (wasOpen && wasPinned) {
        if (isOpen()) pop.hidePopover();
        return;
      }
      if (wasOpen && openNow) {
        cancelClose();
        pinned = true;
        if (keyboard) {
          viaKeyboard = true;
          pop.focus({ preventScroll: true });
        }
        return;
      }
      open(ref, li, keyboard, true);
    });
  });
})();
