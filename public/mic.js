/* DIA-MIC-JS (Whisper STT via MediaRecorder + Web Speech API fallback) */
(function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var hasRecorder = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  var mic = document.getElementById("mic");
  if (!mic) return;
  if (!SR && !hasRecorder) return;

  mic.dataset.baseLabel = "🎤 Voice input";
  mic.textContent = mic.dataset.baseLabel;
  if (SR) mic.style.display = "flex";

  document.addEventListener("diaCapabilities", function (e) {
    if ((e.detail?.sttReady && hasRecorder) || SR) mic.style.display = "flex";
  });

  var listening = false;
  var rec = null;
  var mediaRec = null;
  var mediaStream = null;
  var recTimer = null;
  var chunks = [];

  function pickMime() {
    if (!window.MediaRecorder?.isTypeSupported) return "";
    var types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];
    for (var i = 0; i < types.length; i++) {
      if (window.MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "";
  }

  function resetBtn() {
    listening = false;
    mic.disabled = false;
    mic.classList.remove("listening");
    mic.setAttribute("aria-pressed", "false");
    mic.textContent = mic.dataset.baseLabel;
  }

  function stopTracks() {
    clearTimeout(recTimer);
    if (mediaStream) {
      try {
        mediaStream.getTracks().forEach(function (t) {
          t.stop();
        });
      } catch (e) {}
      mediaStream = null;
    }
  }

  function useWhisper() {
    return !!(window.DiaApp?.sttReady?.() && hasRecorder);
  }

  async function startWhisper() {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      resetBtn();
      var denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      window.DiaApp?.notice(
        denied
          ? "Microphone permission was denied. You can keep typing."
          : "Microphone is unavailable. Please type instead.",
      );
      return;
    }
    try {
      var mime = pickMime();
      chunks = [];
      mediaRec = mime ? new MediaRecorder(mediaStream, { mimeType: mime }) : new MediaRecorder(mediaStream);
      listening = true;
      mic.classList.add("listening");
      mic.setAttribute("aria-pressed", "true");
      mic.textContent = "⏹ Tap to send";
      mediaRec.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      mediaRec.onstop = async function () {
        var usedType = mediaRec.mimeType || mime || "audio/webm";
        stopTracks();
        var blob = new Blob(chunks, { type: usedType });
        chunks = [];
        if (blob.size < 400) {
          resetBtn();
          window.DiaApp?.notice("Recording was too short—tap mic and speak clearly.");
          return;
        }
        mic.textContent = "⏳ Transcribing…";
        mic.disabled = true;
        try {
          var vLang = window.diaVoiceGetLang?.();
          var qs = vLang === "hi-IN" ? "?lang=hi" : vLang === "en-IN" ? "?lang=en" : "";
          var resp = await fetch("/transcribe" + qs, {
            method: "POST",
            headers: { "Content-Type": usedType },
            body: blob,
          });
          var data = await resp.json().catch(function () {
            return {};
          });
          if (!resp.ok || !data.text) {
            window.DiaApp?.notice(data.error || "Could not transcribe voice. Please try again.");
            resetBtn();
            return;
          }
          resetBtn();
          var inp = document.getElementById("input");
          if (inp) inp.value = data.text;
          if (typeof send === "function") send(data.text);
        } catch (e) {
          resetBtn();
          window.DiaApp?.notice("Voice upload failed. Please type instead.");
        }
      };
      mediaRec.start();
      recTimer = setTimeout(function () {
        if (mediaRec && mediaRec.state === "recording") mediaRec.stop();
      }, 12000);
    } catch (e) {
      stopTracks();
      resetBtn();
      window.DiaApp?.notice("Voice recording is unsupported here. Please type instead.");
    }
  }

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

  function startBrowserRec() {
    if (!SR) return;
    if (!rec) {
      rec = new SR();
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      rec.onstart = function () {
        listening = true;
        mic.classList.add("listening");
        mic.setAttribute("aria-pressed", "true");
        mic.textContent = "⏹ Listening…";
      };
      rec.onend = resetBtn;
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
    }
    setLang();
    try {
      rec.start();
    } catch (e) {}
  }

  mic.addEventListener("click", function () {
    if (listening) {
      if (mediaRec && mediaRec.state === "recording") {
        try {
          mediaRec.stop();
        } catch (e) {}
        return;
      }
      if (rec) {
        try {
          rec.stop();
        } catch (e) {}
      }
      return;
    }
    if (useWhisper()) startWhisper();
    else startBrowserRec();
  });

  document.addEventListener("diaVoiceState", function (e) {
    if (e.detail && e.detail.live && listening) {
      try {
        if (mediaRec && mediaRec.state === "recording") mediaRec.stop();
        rec && rec.abort();
      } catch (err) {}
    }
  });
})();
