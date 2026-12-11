/* DIA-MIC-JS */
(function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var mic = document.getElementById("mic");
  if (!SR || !mic) return;
  mic.style.display = "flex";
  mic.dataset.baseLabel = "🎤 Voice input";
  mic.textContent = mic.dataset.baseLabel;
  var rec = new SR();
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  var listening = false;
  function setLang() {
    try {
      if (typeof window.diaVoiceGetLang === "function") {
        var pref = window.diaVoiceGetLang();
        if (pref === "en-IN" || pref === "hi-IN") {
          rec.lang = pref;
          return;
        }
      }
      rec.lang = typeof SESSION !== "undefined" && SESSION.lang === "hi" ? "hi-IN" : "en-IN";
    } catch (e) {
      rec.lang = "en-IN";
    }
  }
  function resetBtn() {
    listening = false;
    mic.classList.remove("listening");
    mic.setAttribute("aria-pressed", "false");
    mic.textContent = mic.dataset.baseLabel;
  }
  mic.addEventListener("click", function () {
    if (listening) {
      try {
        rec.stop();
      } catch (e) {}
      return;
    }
    setLang();
    try {
      rec.start();
    } catch (e) {}
  });
  rec.onstart = function () {
    listening = true;
    mic.classList.add("listening");
    mic.setAttribute("aria-pressed", "true");
    mic.textContent = "⏹ Listening…";
  };
  rec.onend = function () {
    resetBtn();
  };
  rec.onerror = function (ev) {
    resetBtn();
    var msg =
      ev.error === "not-allowed" || ev.error === "service-not-allowed"
        ? "Microphone permission was denied. You can keep typing."
        : ev.error === "no-speech"
          ? "Didn't catch anything—tap mic and speak again."
          : "Voice input is unavailable. Please type instead.";
    window.DiaApp?.notice(msg);
  };
  document.addEventListener("diaVoiceState", function (e) {
    if (e.detail && e.detail.live && listening) {
      try {
        rec.abort();
      } catch (err) {}
    }
  });
  rec.onresult = function (ev) {
    var interim = "",
      finalT = "";
    for (var i = ev.resultIndex; i < ev.results.length; i++) {
      var r = ev.results[i];
      if (r.isFinal) finalT += r[0].transcript;
      else interim += r[0].transcript;
    }
    var inp = document.getElementById("input");
    var preview = (finalT || interim || "").trim();
    if (inp && preview) inp.value = preview;
    var cleanFinal = (finalT || "").trim();
    if (cleanFinal && typeof send === "function") {
      try {
        rec.stop();
      } catch (e) {}
      send(cleanFinal);
    }
  };
})();
