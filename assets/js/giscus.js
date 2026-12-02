(function () {
  "use strict";

  var body = document.getElementById("giscus-body");
  var slot = document.getElementById("giscus-slot");
  var toggle = document.getElementById("giscus-toggle");
  var box = document.getElementById("giscus-box");
  var loading = document.getElementById("giscus-loading");
  if (!body || !slot || !toggle || !box) return;

  var SLOW_MS = 12000;
  var GIVEUP_MS = 120000;

  var state = "idle";
  var slowTimer = null;
  var giveupTimer = null;
  var frameObserver = null;
  var nearObserver = null;
  var connectionHintsAdded = false;

  function clearTimers() {
    if (slowTimer) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    if (giveupTimer) {
      clearTimeout(giveupTimer);
      giveupTimer = null;
    }
  }

  function stopWatchingFrames() {
    if (frameObserver) {
      frameObserver.disconnect();
      frameObserver = null;
    }
  }

  function hasFrame() {
    return !!slot.querySelector("iframe.giscus-frame");
  }

  function keepTogglePosition(beforeTop) {
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(function () {
      var delta = toggle.getBoundingClientRect().top - beforeTop;
      if (Math.abs(delta) <= 1) return;

      var scroller = document.scrollingElement || document.documentElement;
      scroller.scrollTop += delta;
    });
  }

  function setState(next) {
    state = next;
    body.dataset.state = next;
    clearTimers();
    box.classList.toggle("is-loading", next === "opening" || next === "slow");

    var wasOpen = box.classList.contains("is-open");
    var willOpen = next === "open";
    var beforeTop = toggle.getBoundingClientRect().top;

    if (willOpen) {
      stopWatchingFrames();
      box.classList.add("is-open");
      toggle.setAttribute("aria-label", "收起评论");
      toggle.setAttribute("aria-expanded", "true");
      if (loading) loading.hidden = true;
      if (wasOpen !== willOpen) keepTogglePosition(beforeTop);
      return;
    }

    box.classList.remove("is-open");
    toggle.setAttribute("aria-label", "展开评论");

    toggle.setAttribute("aria-expanded", "false");

    if (loading) {
      if (next === "opening") {
        loading.textContent = "正在加载评论…";
        loading.hidden = false;
      } else if (next === "slow") {
        loading.textContent = "加载有点慢，点上方「评论」再试一次";
        loading.hidden = false;
      } else {
        loading.hidden = true;
      }
    }

    if (wasOpen !== willOpen) keepTogglePosition(beforeTop);
  }

  function watchForFrame() {
    if (frameObserver || typeof MutationObserver === "undefined") return;
    frameObserver = new MutationObserver(function () {
      if (!hasFrame()) return;
      if (state === "opening") setState("open");
      else if (state === "loading") setState("ready");
    });
    frameObserver.observe(slot, { childList: true, subtree: true });
  }

  function addConnectionHints() {
    if (connectionHintsAdded) return;
    connectionHintsAdded = true;

    var preconnect = document.createElement("link");
    preconnect.rel = "preconnect";
    preconnect.href = "https://giscus.app";
    preconnect.crossOrigin = "anonymous";
    document.head.appendChild(preconnect);

    var dnsPrefetch = document.createElement("link");
    dnsPrefetch.rel = "dns-prefetch";
    dnsPrefetch.href = "https://giscus.app";
    document.head.appendChild(dnsPrefetch);
  }

  function inject() {
    addConnectionHints();
    var script = document.createElement("script");
    script.src = "https://giscus.app/client.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.setAttribute("data-loading", "lazy");
    for (var key in slot.dataset) {
      script.setAttribute("data-" + key.replace(/([A-Z])/g, "-$1").toLowerCase(), slot.dataset[key]);
    }
    slot.appendChild(script);
  }

  function preload() {
    if (state !== "idle") return;
    setState("loading");
    watchForFrame();
    inject();
    giveupTimer = setTimeout(function () {
      if (state !== "loading") return;
      slot.innerHTML = "";
      setState("idle");
    }, GIVEUP_MS);
  }

  function requestOpen() {
    if (state === "open") return;
    if (state === "ready") {
      setState("open");
      return;
    }
    if (state === "slow") {
      slot.innerHTML = "";
      setState("idle");
      requestOpen();
      return;
    }

    var firstTime = state === "idle";
    setState("opening");
    watchForFrame();
    if (firstTime) inject();
    slowTimer = setTimeout(function () {
      if (state === "opening") setState("slow");
    }, SLOW_MS);
  }

  function onToggle() {
    if (state === "open") {
      setState(hasFrame() ? "ready" : "idle");
      return;
    }
    requestOpen();
  }

  function watchApproach() {
    if (typeof IntersectionObserver === "undefined") return;
    nearObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        nearObserver.disconnect();
        nearObserver = null;
        preload();
        return;
      }
    }, { rootMargin: "300px 0px" });
    nearObserver.observe(slot);
  }

  toggle.addEventListener("mousedown", function (e) {
    e.preventDefault();
  });

  toggle.addEventListener("click", function (e) {
    e.preventDefault();
    onToggle();
  });
  setState("idle");

  if (document.prerendering) {
    document.addEventListener("prerenderingchange", watchApproach, { once: true });
  } else {
    watchApproach();
  }
})();
