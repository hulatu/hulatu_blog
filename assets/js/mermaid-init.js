(function () {
  "use strict";

  var nodes = document.querySelectorAll("pre.mermaid");
  if (!nodes.length) return;

  var configEl = document.getElementById("hl-mermaid-assets");
  if (!configEl) return;

  var assets;
  try {
    assets = JSON.parse(configEl.textContent || "{}");
  } catch (e) {
    return;
  }
  if (!assets.lib) return;

  var loaded = false;

  function fail() {
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.add("mermaid-error");
  }

  function loadLibrary() {
    if (loaded) return;
    loaded = true;
    var script = document.createElement("script");
    if (assets.integrity) {
      script.integrity = assets.integrity;
      script.crossOrigin = "anonymous";
    }
    script.src = assets.lib;
    script.async = true;
    script.onload = render;
    script.onerror = fail;
    document.head.appendChild(script);
  }

  function render() {
    var m = window.mermaid;
    if (!m) {
      fail();
      return;
    }

    var font = getComputedStyle(document.body).fontFamily;

    function config(theme) {
      return { startOnLoad: false, securityLevel: "strict", theme: theme, fontFamily: font };
    }

    async function draw(pre, i) {
      var src = pre.textContent;
      var ok = await m.parse(src, { suppressErrors: true });
      if (!ok) {
        pre.classList.add("mermaid-error");
        return;
      }
      m.initialize(config("default"));
      var light = await m.render("hl-mmd-" + i + "-light", src);
      m.initialize(config("dark"));
      var dark = await m.render("hl-mmd-" + i + "-dark", src);

      var box = document.createElement("div");
      box.className = "mermaid-box";
      box.innerHTML =
        '<div class="mermaid-light">' + light.svg + "</div>" +
        '<div class="mermaid-dark">' + dark.svg + "</div>";
      pre.replaceWith(box);
    }

    (async function () {
      for (var i = 0; i < nodes.length; i++) {
        try {
          await draw(nodes[i], i);
        } catch (e) {
          nodes[i].classList.add("mermaid-error");
        }
      }
    })();
  }

  function start() {
    if (typeof IntersectionObserver !== "function") {
      loadLibrary();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        observer.disconnect();
        loadLibrary();
        return;
      }
    }, { rootMargin: "300px 0px" });

    observer.observe(nodes[0]);
  }

  // 预渲染阶段不要拉取 3.4 MB 的库；等页面真正激活再观察
  if (document.prerendering) {
    document.addEventListener("prerenderingchange", start, { once: true });
  } else {
    start();
  }
})();
