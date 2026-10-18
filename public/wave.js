/* DIA-WAVE-V2 */
(function () {
  var callBtn = document.getElementById("callBtn");
  if (!callBtn) return;
  var panel = document.createElement("div");
  panel.className = "callpanel";
  panel.innerHTML =
    '<div class="cp-orb">✨</div><div class="wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cp-status">Live</div><button class="cp-cam" aria-label="Analyze selfie">📸</button><button class="cp-end" aria-label="End call">✕</button>';
  document.body.appendChild(panel);
  var status = panel.querySelector(".cp-status");
  function isHi() {
    try {
      return typeof SESSION !== "undefined" && SESSION.lang === "hi";
    } catch (e) {
      return false;
    }
  }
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
      status.textContent = isHi() ? "Dia bol rahi hai…" : "Dia speaking…";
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
  new MutationObserver(function () {
    if (!callBtn.classList.contains("live")) panel.classList.remove("show");
    else panel.classList.add("show");
  }).observe(callBtn, { attributes: true, attributeFilter: ["class"] });
})();
