/* DIA-TALK-V4 */
(function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var synth = window.speechSynthesis;
  var callBtn = document.getElementById("callBtn");
  if (!callBtn) return;

  var liveOn = false,
    autoSpeak = false,
    rec = null,
    recPaused = false,
    speaking = false,
    restartTimer = null,
    resumeTimer = null,
    speechQueue = [],
    streamSpokenLen = 0,
    streamSpeakingActive = false,
    cachedVoices = [],
    voiceLangMode = "auto",
    curSpeech = "";

  try {
    autoSpeak = localStorage.getItem("diaAutoSpeak") === "true";
    var savedLang = localStorage.getItem("diaVoiceLang");
    if (savedLang === "auto" || savedLang === "en-IN" || savedLang === "hi-IN") {
      voiceLangMode = savedLang;
    }
  } catch (e) {}

  if (!synth) {
    callBtn.style.display = "none";
    return;
  }
  if (!SR) {
    callBtn.style.display = "none";
  } else {
    callBtn.style.display = "flex";
    callBtn.textContent = "📞 Live talk";
  }

  function refreshVoices() {
    try {
      cachedVoices = synth.getVoices() || [];
    } catch (e) {
      cachedVoices = [];
    }
  }
  refreshVoices();
  if (synth.onvoiceschanged !== undefined) {
    synth.onvoiceschanged = refreshVoices;
  }

  function isHindi() {
    if (voiceLangMode === "hi-IN") return true;
    if (voiceLangMode === "en-IN") return false;
    try {
      return typeof SESSION !== "undefined" && SESSION.lang === "hi";
    } catch (e) {
      return false;
    }
  }
  function isWs(ch) {
    var c = ch.charCodeAt(0);
    return c === 32 || c === 9 || c === 10 || c === 13 || c === 160;
  }
  function squash(s) {
    s = s || "";
    var out = [],
      prev = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (isWs(ch)) {
        if (!prev) {
          out.push(" ");
          prev = true;
        }
      } else {
        out.push(ch);
        prev = false;
      }
    }
    return out.join("").replace(/^ +| +$/g, "");
  }

  function stripEmoji(s) {
    s = s || "";
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var cp = s.codePointAt(i);
      if (cp > 0xffff) {
        i++;
        out += " ";
        continue;
      }
      if (cp === 0x2014 || cp === 0x2013) {
        out += ", ";
        continue;
      }
      if (cp === 0x2026) {
        out += " ";
        continue;
      }
      if (cp === 0xfe0f || cp === 0x20e3 || cp === 0x200d) {
        continue;
      }
      if (
        (cp >= 0x2190 && cp <= 0x21ff) ||
        (cp >= 0x2300 && cp <= 0x23ff) ||
        (cp >= 0x2460 && cp <= 0x24ff) ||
        (cp >= 0x2500 && cp <= 0x25ff) ||
        (cp >= 0x2600 && cp <= 0x27bf) ||
        (cp >= 0x2900 && cp <= 0x297f) ||
        (cp >= 0x2b00 && cp <= 0x2bff)
      ) {
        out += " ";
        continue;
      }
      out += String.fromCharCode(cp);
    }
    return out;
  }

  function formatForSpeech(s) {
    return String(s || "")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/₹\s*(\d[\d,]*)/g, "$1 rupees ")
      .replace(/\bSPF\s*(\d+\+?)/gi, function (_, n) {
        return "S P F " + n.replace("+", " plus");
      })
      .replace(/\bLakm[eé]\b/gi, "Lakme")
      .replace(/\bAM\s*\/\s*PM\b/gi, "morning and night")
      .replace(/\bAM\b/g, "morning")
      .replace(/\bPM\b/g, "night")
      .replace(/\s*→\s*/g, ", then ")
      .replace(/[•·]/g, ". ")
      .replace(/[*#_`]/g, "")
      .replace(/:/g, ", ");
  }

  function looksHinglish(s) {
    if (/[\u0900-\u097F]/.test(s)) return true;
    return /\b(hai|hain|karo|karein|lagao|lagayein|subah|raat|aap|aapko|tum|meri|mera|ke|ki|mein|nahi|haan|rakhein|dhoop|dikhao|chahiye|baad|hoon|kya|kaise|accha|sasta)\b/i.test(
      s || "",
    );
  }

  function clean(s) {
    return squash(stripEmoji(formatForSpeech(s || "")));
  }

  function pickVoice(hi) {
    if (!cachedVoices.length) refreshVoices();
    var vs = cachedVoices;
    var w = hi ? "hi" : "en";
    function score(v) {
      var l = (v.lang || "").toLowerCase();
      var n = (v.name || "").toLowerCase();
      var s = 0;
      if (l.indexOf(w + "-in") >= 0) s += 45;
      else if (l.indexOf("en-in") >= 0) s += 24;
      else if (l.indexOf(w) === 0) s += 18;
      if (n.indexOf("google") >= 0) s += 16;
      if (n.indexOf("natural") >= 0 || n.indexOf("neural") >= 0) s += 15;
      if (n.indexOf("female") >= 0 || n.indexOf("woman") >= 0) s += 8;
      var nm = [
        "heera",
        "swara",
        "kajal",
        "aditi",
        "veena",
        "neerja",
        "samantha",
        "zira",
        "isha",
        "raveena",
        "lekha",
      ];
      for (var i = 0; i < nm.length; i++) {
        if (n.indexOf(nm[i]) >= 0) s += 9;
      }
      return s;
    }
    var best = null,
      bs = -1;
    vs.forEach(function (v) {
      var s = score(v);
      if (s > bs) {
        bs = s;
        best = v;
      }
    });
    return best;
  }

  function stripHtml(h) {
    var d = document.createElement("div");
    d.innerHTML = h;
    Array.prototype.forEach.call(
      d.querySelectorAll(
        ".cards,.skin-report,.opts,.card,.shade-row,.shade-hd,.structured-card,.feedback,.consent-bar,.followups,.stream-status",
      ),
      function (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
    );
    return clean(d.textContent || "");
  }

  function voiceEvent(st) {
    try {
      document.dispatchEvent(
        new CustomEvent("diaVoiceState", { detail: { state: st, live: liveOn } }),
      );
    } catch (e) {}
  }

  function pauseRecForSpeech() {
    clearTimeout(resumeTimer);
    if (!liveOn || !rec || recPaused) return;
    recPaused = true;
    try {
      rec.onend = null;
      rec.onerror = null;
      rec.abort();
    } catch (e) {}
  }

  function resumeRecAfterSpeech() {
    clearTimeout(resumeTimer);
    if (!liveOn) {
      recPaused = false;
      return;
    }
    resumeTimer = setTimeout(function () {
      recPaused = false;
      if (liveOn && !speaking) {
        voiceEvent("listen");
        startRec();
      }
    }, 260);
  }

  function splitSentences(text) {
    var raw = String(text || "").split(/(?<=[.!?।])\s+/);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var part = squash(raw[i]);
      if (!part) continue;
      if (part.length <= 165) {
        out.push(part);
      } else {
        var sub = part.split(/,\s+/);
        var buf = "";
        for (var j = 0; j < sub.length; j++) {
          if ((buf + ", " + sub[j]).length > 165 && buf) {
            out.push(buf);
            buf = sub[j];
          } else {
            buf = buf ? buf + ", " + sub[j] : sub[j];
          }
        }
        if (buf) out.push(buf);
      }
    }
    return out;
  }

  function pumpQueue() {
    if (speaking || !speechQueue.length) {
      if (!speaking && !speechQueue.length && liveOn) {
        resumeRecAfterSpeech();
      }
      return;
    }
    var chunk = speechQueue.shift();
    if (!chunk) {
      pumpQueue();
      return;
    }
    pauseRecForSpeech();
    var u = new SpeechSynthesisUtterance(chunk);
    var hi = voiceLangMode === "hi-IN" ? true : voiceLangMode === "en-IN" ? false : looksHinglish(chunk) || isHindi();
    var v = pickVoice(hi);
    if (v) u.voice = v;
    u.lang = hi ? "hi-IN" : "en-IN";
    u.rate = 0.99;
    u.pitch = 1.03;
    u.volume = 1;
    curSpeech = chunk.toLowerCase();
    speaking = true;
    voiceEvent("speak");
    u.onend = function () {
      speaking = false;
      pumpQueue();
    };
    u.onerror = function () {
      speaking = false;
      pumpQueue();
    };
    try {
      synth.speak(u);
    } catch (e) {
      speaking = false;
      pumpQueue();
    }
  }

  function stopSpeaking() {
    speechQueue = [];
    try {
      synth.cancel();
    } catch (e) {}
    speaking = false;
    streamSpeakingActive = false;
  }

  function enqueueSpeech(text, interrupt) {
    var cleaned = clean(text);
    if (!cleaned) return;
    if (interrupt) stopSpeaking();
    var chunks = splitSentences(cleaned);
    for (var i = 0; i < chunks.length; i++) speechQueue.push(chunks[i]);
    pumpQueue();
  }

  function speak(text) {
    enqueueSpeech(text, true);
  }

  var SELFIE_KW = [
    "selfie",
    "analyse my",
    "analyze my",
    "shade exploration",
    "explore shades",
    "scan my face",
    "photo dekho",
    "skin dekho",
    "skin check",
    "mera face",
    "chehra",
    "face scan",
    "analyse karo",
    "analyze karo",
  ];
  function isSelfieIntent(t) {
    t = (t || "").toLowerCase();
    for (var i = 0; i < SELFIE_KW.length; i++) {
      if (t.indexOf(SELFIE_KW[i]) >= 0) return true;
    }
    return false;
  }

  function handleFinal(t) {
    t = squash(t || "");
    if (!t) return;
    if (isSelfieIntent(t)) {
      var cam = document.getElementById("camBtn");
      if (cam) {
        speak(
          isHindi()
            ? "Zaroor! Optional photo se approximate makeup shades explore kar sakte ho."
            : "Of course! You can explore approximate makeup shades. Photos are optional.",
        );
        setTimeout(function () {
          try {
            cam.click();
          } catch (e) {}
        }, 350);
        return;
      }
    }
    var inp = document.getElementById("input");
    if (inp) inp.value = t;
    if (typeof send === "function") send(t);
  }

  function isEcho(probe) {
    probe = clean((probe || "").toLowerCase());
    if (!probe) return false;
    var words = probe.split(" ").filter(function (w) {
      return w.length > 2;
    });
    if (!words.length) return false;
    var hit = 0;
    for (var i = 0; i < words.length; i++) {
      if (curSpeech.indexOf(words[i]) >= 0) hit++;
    }
    return hit / words.length >= 0.5;
  }

  var restarts = 0;
  function startRec() {
    if (!SR || !liveOn || recPaused || speaking) return;
    try {
      if (rec) {
        rec.onend = null;
        rec.onerror = null;
        rec.abort();
      }
    } catch (e) {}
    try {
      rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = voiceLangMode === "auto" ? (isHindi() ? "hi-IN" : "en-IN") : voiceLangMode;
      rec.onresult = function (ev) {
        restarts = 0;
        var interim = "",
          finalT = "";
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var r = ev.results[i];
          if (r.isFinal) finalT += r[0].transcript;
          else interim += r[0].transcript;
        }
        var heard = squash(finalT || interim || "");
        if (heard && !isEcho(heard)) {
          try {
            document.dispatchEvent(new CustomEvent("diaVoiceHeard", { detail: { text: heard } }));
          } catch (e) {}
        }
        if (finalT && squash(finalT).length >= 2 && !isEcho(finalT)) {
          handleFinal(finalT);
        }
      };
      rec.onerror = function (ev) {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        endCall();
        window.DiaApp?.notice(
          ev.error === "not-allowed" || ev.error === "service-not-allowed"
            ? "Microphone permission was denied. You can type instead."
            : "Voice connection stopped. You can type instead.",
        );
      };
      rec.onend = function () {
        if (liveOn && !recPaused && !speaking) {
          if (++restarts > 12) {
            endCall();
            window.DiaApp?.notice(
              "Voice paused after idle silence. Tap Live talk to resume.",
            );
            return;
          }
          clearTimeout(restartTimer);
          restartTimer = setTimeout(startRec, 400);
        }
      };
      rec.start();
    } catch (e) {
      endCall();
      window.DiaApp?.notice("Voice is unavailable. Please type instead.");
    }
  }

  var chatEl = document.getElementById("chat");
  if (chatEl) {
    new MutationObserver(function (muts) {
      if (!liveOn && !autoSpeak) return;
      for (var j = 0; j < muts.length; j++) {
        var an = muts[j].addedNodes;
        if (!an) continue;
        for (var k = 0; k < an.length; k++) {
          var n = an[k];
          if (n.nodeType !== 1) continue;
          if (
            n.classList &&
            n.classList.contains("row") &&
            n.classList.contains("dia") &&
            n.id !== "typing" &&
            !n.dataset.streaming &&
            !n.dataset.voiceSkip
          ) {
            var b = n.querySelector(".bubble");
            var txt = b ? stripHtml(b.innerHTML) : "";
            if (txt) speak(txt);
          }
        }
      }
    }).observe(chatEl, { childList: true });
  }

  document.addEventListener("diaStreamStart", function () {
    streamSpokenLen = 0;
    streamSpeakingActive = !!(liveOn || autoSpeak);
    if (streamSpeakingActive) stopSpeaking();
  });

  document.addEventListener("diaStreamDelta", function (e) {
    if (!liveOn && !autoSpeak) return;
    var full = String(e.detail?.text || "");
    if (full.length <= streamSpokenLen) return;
    var pending = full.slice(streamSpokenLen);
    var m = pending.match(/^([\s\S]*?[.!?।\n]+)\s+/);
    if (m) {
      streamSpokenLen += m[0].length;
      streamSpeakingActive = true;
      enqueueSpeech(m[1], false);
    }
  });

  document.addEventListener("diaReplyReady", function (e) {
    if (!liveOn && !autoSpeak) return;
    var rawText = e.detail?.text ? String(e.detail.text) : "";
    if (e.detail?.streamed && rawText) {
      var tail = rawText.slice(streamSpokenLen);
      streamSpokenLen = rawText.length;
      if (squash(tail)) enqueueSpeech(tail, false);
      streamSpeakingActive = false;
      return;
    }
    var txt = e.detail && e.detail.html ? stripHtml(e.detail.html) : "";
    if (txt) speak(txt);
  });

  function startCall() {
    if (!SR) return window.DiaApp?.notice("Live microphone is unsupported on this browser.");
    restarts = 0;
    recPaused = false;
    liveOn = true;
    callBtn.classList.add("live");
    callBtn.textContent = "⏹ End talk";
    voiceEvent("listen");
    speak(
      isHindi()
        ? "Namaste! Main Dia hoon. Boliye, kaise help karun?"
        : "Hi! I am Dia. Go ahead, how can I help?",
    );
  }
  function endCall() {
    liveOn = false;
    recPaused = false;
    callBtn.classList.remove("live", "listening");
    if (SR) callBtn.textContent = "📞 Live talk";
    clearTimeout(restartTimer);
    clearTimeout(resumeTimer);
    try {
      rec && rec.abort();
    } catch (e) {}
    stopSpeaking();
    voiceEvent("idle");
  }
  callBtn.addEventListener("click", function () {
    if (liveOn) endCall();
    else startCall();
  });

  window.diaVoiceSelfie = function () {
    var cam = document.getElementById("camBtn");
    if (cam) {
      try {
        cam.click();
      } catch (e) {}
    }
  };
  window.diaVoiceLive = function () {
    return liveOn;
  };
  window.diaAutoSpeak = function (next) {
    if (typeof next === "boolean") {
      autoSpeak = next;
      try {
        localStorage.setItem("diaAutoSpeak", String(autoSpeak));
      } catch (e) {}
      if (!autoSpeak && !liveOn) stopSpeaking();
    }
    return autoSpeak;
  };
  window.diaVoiceGetLang = function () {
    return voiceLangMode;
  };
  window.diaVoiceCycleLang = function () {
    voiceLangMode = voiceLangMode === "auto" ? "en-IN" : voiceLangMode === "en-IN" ? "hi-IN" : "auto";
    try {
      localStorage.setItem("diaVoiceLang", voiceLangMode);
    } catch (e) {}
    if (liveOn && !speaking) {
      try {
        rec && rec.abort();
      } catch (e) {}
      startRec();
    }
    return voiceLangMode;
  };
  window.diaVoiceStop = function () {
    stopSpeaking();
    if (liveOn) {
      resumeRecAfterSpeech();
      voiceEvent("listen");
    }
  };
  window.diaVoiceEnd = endCall;
  window.addEventListener("pagehide", endCall);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) endCall();
  });
})();
