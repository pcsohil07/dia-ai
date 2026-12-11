/* DIA-WAVE-V3 */
(function () {
  var callBtn = document.getElementById("callBtn");
  if (!callBtn) return;
  var panel = document.createElement("div");
  panel.className = "callpanel";
  var curLang = typeof window.diaVoiceGetLang === "function" ? window.diaVoiceGetLang() : "auto";
  var langLabel = curLang === "en-IN" ? "EN" : curLang === "hi-IN" ? "HI" : "Auto";
  panel.innerHTML =
    '<div class="cp-orb">✨</div><div class="wave" title="Tap to interrupt Dia and speak"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cp-status">Live</div><button class="cp-lang" type="button" aria-label="Switch voice language">' +
    langLabel +
    '</button><button class="cp-cam" type="button" aria-label="Explore shades">📸</button><button class="cp-end" type="button" aria-label="End call">✕</button>';
  document.body.appendChild(panel);
  var status = panel.querySelector(".cp-status");
  var langBtn = panel.querySelector(".cp-lang");
  function isHi() {
    try {
      return typeof SESSION !== "undefined" && SESSION.lang === "hi";
    } catch (e) {
      return false;
    }
  }
  langBtn.addEventListener("click", function () {
    if (typeof window.diaVoiceCycleLang === "function") {
      var next = window.diaVoiceCycleLang();
      langBtn.textContent = next === "en-IN" ? "EN" : next === "hi-IN" ? "HI" : "Auto";
      window.DiaApp?.notice(
        next === "hi-IN"
          ? "Voice set to Hindi (hi-IN)"
          : next === "en-IN"
            ? "Voice set to Hinglish / Indian English (en-IN)"
            : "Voice set to Auto language",
      );
    }
  });
  panel.querySelector(".cp-end").addEventListener("click", function () {
    try {
      callBtn.click();
    } catch (e) {}
  });
  panel.querySelector(".cp-cam").addEventListener("click", function () {
    if (typeof window.diaVoiceSelfie === "function") {
      window.diaVoiceSelfie();
    } else {
      var c = document.getElementById("camBtn");
      if (c) c.click();
    }
  });
  panel.querySelector(".wave").addEventListener("click", function () {
    if (typeof window.diaVoiceStop === "function") {
      window.diaVoiceStop();
    } else {
      try {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      } catch (e) {}
    }
  });
  function setSt(state) {
    var live = callBtn.classList.contains("live");
    if (!live) {
      panel.classList.remove("show");
      return;
    }
    panel.classList.add("show");
    if (state === "speak") {
      panel.setAttribute("data-state", "speak");
      status.textContent = isHi() ? "Dia bol rahi hai… (tap wave)" : "Dia speaking… (tap wave)";
    } else {
      panel.setAttribute("data-state", "listen");
      status.textContent = isHi() ? "Sun rahi hoon…" : "Listening…";
    }
  }
  document.addEventListener("diaVoiceState", function (e) {
    try {
      setSt(e.detail && e.detail.state);
    } catch (err) {}
  });
  var heardTimer = null;
  document.addEventListener("diaVoiceHeard", function (e) {
    var t = (e.detail && e.detail.text) || "";
    if (!t || !callBtn.classList.contains("live")) return;
    status.textContent = "“" + (t.length > 26 ? t.slice(0, 26) + "…" : t) + "”";
    clearTimeout(heardTimer);
    heardTimer = setTimeout(function () {
      if (callBtn.classList.contains("live") && panel.getAttribute("data-state") !== "speak") {
        status.textContent = isHi() ? "Sun rahi hoon…" : "Listening…";
      }
    }, 2200);
  });
  new MutationObserver(function () {
    if (!callBtn.classList.contains("live")) panel.classList.remove("show");
    else panel.classList.add("show");
  }).observe(callBtn, { attributes: true, attributeFilter: ["class"] });
})();
