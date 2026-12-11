/* DIA-TALK-V3 */
(function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var synth = window.speechSynthesis;
  var callBtn = document.getElementById("callBtn");
  if (!callBtn) return;
  if (!SR || !synth) {
    callBtn.style.display = "none";
    return;
  }
  callBtn.style.display = "flex";

  var liveOn = false,
    rec = null,
    speaking = false,
    restartTimer = null,
    curSpeech = "";

  function isHindi() {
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
      .replace(/₹\s*(\d[\d,]*)/g, "$1 rupees ")
      .replace(/\bSPF\s*(\d+\+?)/gi, function (_, n) {
        return "S P F " + n.replace("+", " plus");
      })
      .replace(/\bAM\s*\/\s*PM\b/gi, "morning and night")
      .replace(/\bAM\b/g, "morning")
      .replace(/\bPM\b/g, "night")
      .replace(/\s*→\s*/g, ", then ")
      .replace(/[•·]/g, ", ")
      .replace(/[*#_`]/g, "")
      .replace(/:/g, ", ");
  }

  function looksHinglish(s) {
    if (/[\u0900-\u097F]/.test(s)) return true;
    return /\b(hai|hain|karo|karein|lagao|lagayein|subah|raat|aap|aapko|tum|meri|mera|ke|ki|mein|nahi|haan|rakhein|dhoop|dikhao|chahiye|baad)\b/i.test(
      s || "",
    );
  }

  function clean(s) {
    return squash(stripEmoji(formatForSpeech(s || "")));
  }

  function pickVoice(hi) {
    var vs = synth.getVoices() || [];
    var w = hi ? "hi" : "en";
    function score(v) {
      var l = (v.lang || "").toLowerCase();
      var n = (v.name || "").toLowerCase();
      var s = 0;
      if (l.indexOf(w + "-in") >= 0) s += 40;
      else if (l.indexOf(w) === 0) s += 18;
      if (n.indexOf("google") >= 0) s += 16;
      if (n.indexOf("natural") >= 0 || n.indexOf("neural") >= 0) s += 14;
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
  function stopSpeaking() {
    try {
      synth.cancel();
    } catch (e) {}
    speaking = false;
  }

  function speak(text) {
    text = clean(text);
    if (!text) return;
    try {
      synth.cancel();
    } catch (e) {}
    var u = new SpeechSynthesisUtterance(text);
    var hi = looksHinglish(text) || isHindi();
    var v = pickVoice(hi);
    if (v) u.voice = v;
    u.lang = hi ? "hi-IN" : "en-IN";
    u.rate = 0.98;
    u.pitch = 1.03;
    u.volume = 1;
    curSpeech = text.toLowerCase();
    speaking = true;
    voiceEvent("speak");
    u.onend = function () {
      speaking = false;
      if (liveOn) voiceEvent("listen");
    };
    u.onerror = function () {
      speaking = false;
      if (liveOn) voiceEvent("listen");
    };
    try {
      synth.speak(u);
    } catch (e) {
      speaking = false;
    }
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
    return hit / words.length >= 0.6;
  }

  var restarts = 0;
  function startRec() {
    if (!liveOn) return;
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
      rec.lang = isHindi() ? "hi-IN" : "en-IN";
      rec.onresult = function (ev) {
        restarts = 0;
        var interim = "",
          finalT = "";
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var r = ev.results[i];
          if (r.isFinal) finalT += r[0].transcript;
          else interim += r[0].transcript;
        }
        if (speaking) {
          var probe = squash(finalT || interim || "");
          if (probe.length >= 3 && !isEcho(probe)) {
            stopSpeaking();
            voiceEvent("listen");
          }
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
        endCall();
        window.DiaApp?.notice(
          ev.error === "not-allowed"
            ? "Microphone permission was denied. You can type instead."
            : "Voice connection stopped. You can type instead.",
        );
      };
      rec.onend = function () {
        if (liveOn) {
          if (++restarts > 5) {
            endCall();
            window.DiaApp?.notice(
              "Voice paused after repeated interruptions. You can restart it or keep typing.",
            );
            return;
          }
          clearTimeout(restartTimer);
          restartTimer = setTimeout(startRec, 500);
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
      if (!liveOn) return;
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
            !n.dataset.streaming
          ) {
            var b = n.querySelector(".bubble");
            var txt = b ? stripHtml(b.innerHTML) : "";
            if (txt) speak(txt);
          }
        }
      }
    }).observe(chatEl, { childList: true });
  }
  document.addEventListener("diaReplyReady", function (e) {
    if (!liveOn) return;
    var txt = e.detail && e.detail.html ? stripHtml(e.detail.html) : "";
    if (txt) speak(txt);
  });

  function startCall() {
    restarts = 0;
    liveOn = true;
    callBtn.classList.add("live");
    callBtn.textContent = "⏹";
    voiceEvent("listen");
    startRec();
    speak(
      isHindi()
        ? "Namaste! Main Dia hoon. Boliye, aur haan, beech me kabhi bhi tok sakte ho."
        : "Hi! I am Dia. Go ahead, and you can interrupt me anytime.",
    );
  }
  function endCall() {
    liveOn = false;
    callBtn.classList.remove("live", "listening");
    callBtn.textContent = "📞";
    clearTimeout(restartTimer);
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
  window.diaVoiceStop = function () {
    stopSpeaking();
    voiceEvent("listen");
  };
  window.diaVoiceEnd = endCall;
  window.addEventListener("pagehide", endCall);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) endCall();
  });
  if (synth.onvoiceschanged !== undefined) {
    synth.onvoiceschanged = function () {};
  }
})();
