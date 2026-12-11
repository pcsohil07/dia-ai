/* DIA-MIC-JS */
(function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var mic = document.getElementById("mic");
  if (!SR || !mic) return;
  mic.style.display = "flex";
  var rec = new SR();
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  var listening = false;
  function setLang() {
    try {
      rec.lang = typeof SESSION !== "undefined" && SESSION.lang === "hi" ? "hi-IN" : "en-IN";
    } catch (e) {
      rec.lang = "en-IN";
    }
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
  };
  rec.onend = function () {
    listening = false;
    mic.classList.remove("listening");
    mic.setAttribute("aria-pressed", "false");
  };
  rec.onerror = function (ev) {
    listening = false;
    mic.classList.remove("listening");
    mic.setAttribute("aria-pressed", "false");
    window.DiaApp?.notice(
      ev.error === "not-allowed"
        ? "Microphone permission was denied. You can keep typing."
        : "Voice input is unavailable. Please type instead.",
    );
  };
  document.addEventListener("diaVoiceState", function (e) {
    if (e.detail && e.detail.live && listening) {
      try {
        rec.abort();
      } catch (err) {}
    }
  });
  rec.onresult = function (ev) {
    var t = "";
    try {
      t = ev.results[0][0].transcript;
    } catch (e) {}
    t = (t || "").trim();
    if (t) {
      var inp = document.getElementById("input");
      if (inp) inp.value = t;
      if (typeof send === "function") send(t);
    }
  };
})();
