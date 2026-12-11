/* DIA-PWA-JS */
(function () {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function (e) {
        console.warn("Dia SW failed", e);
      });
    });
  }

  var CSS =
    ".pwa-banner{position:fixed;left:12px;right:12px;bottom:14px;z-index:99999;" +
    "background:linear-gradient(135deg,#211a12,#17120c);border:1px solid rgba(217,184,119,.35);" +
    "border-radius:18px;padding:12px 14px;display:none;align-items:center;gap:12px;" +
    "box-shadow:0 14px 40px rgba(0,0,0,.5);max-width:460px;margin:0 auto;animation:pwaUp .4s ease;} " +
    ".pwa-banner.show{display:flex;} " +
    "@keyframes pwaUp{from{transform:translateY(130%);opacity:0}to{transform:translateY(0);opacity:1}} " +
    ".pwa-ic{width:46px;height:46px;border-radius:13px;flex:0 0 auto;background-size:cover;background-position:center;box-shadow:0 4px 12px rgba(0,0,0,.45);} " +
    ".pwa-tx{flex:1;min-width:0;} " +
    ".pwa-tx b{display:block;font-size:14px;color:#f5f0ea;line-height:1.2;} " +
    ".pwa-tx span{display:block;font-size:12px;color:#b3a894;margin-top:3px;line-height:1.3;} " +
    ".pwa-get{flex:0 0 auto;background:linear-gradient(135deg,#d9b877,#e6a690);color:#1a1206;" +
    "border:none;border-radius:12px;padding:10px 16px;font-weight:800;font-size:13px;cursor:pointer;white-space:nowrap;} " +
    ".pwa-x{flex:0 0 auto;background:transparent;border:none;color:#8a7f6d;font-size:22px;cursor:pointer;padding:0 4px;line-height:1;}";
  var st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);

  var deferred = null,
    banner = null;
  function standalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }
  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  }
  function dismissedRecently() {
    try {
      var t = +localStorage.getItem("diaInstallDismiss") || 0;
      return Date.now() - t < 3 * 24 * 3600 * 1000;
    } catch (e) {
      return false;
    }
  }
  function toastSafe(m) {
    try {
      if (window.DiaApp && typeof window.DiaApp.notice === "function") window.DiaApp.notice(m);
    } catch (e) {}
  }

  function build(title, sub, mode) {
    if (banner) banner.remove();
    banner = document.createElement("div");
    banner.className = "pwa-banner";
    var ic = document.createElement("div");
    ic.className = "pwa-ic";
    ic.style.backgroundImage = "url(/icon-192.png)";
    var tx = document.createElement("div");
    tx.className = "pwa-tx";
    var b = document.createElement("b");
    b.textContent = title;
    var s = document.createElement("span");
    s.textContent = sub;
    tx.appendChild(b);
    tx.appendChild(s);
    var x = document.createElement("button");
    x.className = "pwa-x";
    x.setAttribute("aria-label", "Dismiss install prompt");
    x.innerHTML = "&times;";
    x.onclick = function () {
      hide();
      try {
        localStorage.setItem("diaInstallDismiss", String(Date.now()));
      } catch (e) {}
    };
    banner.appendChild(ic);
    banner.appendChild(tx);
    if (mode === "install") {
      var g = document.createElement("button");
      g.className = "pwa-get";
      g.textContent = "Install";
      g.onclick = doInstall;
      banner.appendChild(g);
    }
    banner.appendChild(x);
    document.body.appendChild(banner);
    requestAnimationFrame(function () {
      banner.classList.add("show");
    });
  }
  function hide() {
    if (banner) banner.classList.remove("show");
  }

  function doInstall() {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.then(function (c) {
      deferred = null;
      hide();
      if (c && c.outcome === "accepted") toastSafe("Installing Dia… 💖");
    });
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    if (standalone() || dismissedRecently()) return;
    setTimeout(function () {
      build("Install the Dia app", "One tap — add Dia to your home screen", "install");
    }, 2500);
  });
  window.addEventListener("appinstalled", function () {
    hide();
    toastSafe("Dia installed! 🎉");
  });
  window.addEventListener("load", function () {
    if (isIOS() && !standalone() && !dismissedRecently()) {
      setTimeout(function () {
        build("Add Dia to Home Screen", "Tap Share, then “Add to Home Screen”", "ios");
      }, 3000);
    }
  });
  window.diaInstall = doInstall;
})();
