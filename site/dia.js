/* DIA 2.0 website widget. Existing layout retained. No browser-side provider keys.
 * Configure window.DIA_AI.serverUrl and allow the store origin on the backend.
 * Host cart integration requires window.DIA_CART_ADAPTER; legacy addToCart is not assumed safe.
 */
(function () {
  "use strict";
  if (window.__ZULI_DIA__) return;
  window.__ZULI_DIA__ = true;
  const config = window.DIA_AI || {};
  const scriptURL = document.currentScript?.src || location.href;
  const dependencyBase = config.dependenciesBaseUrl || new URL(".", scriptURL).href;
  const serverURL = String(config.serverUrl || "").replace(/\/+$/, "");
  function track(name, ids = []) {
    if (config.analyticsConsent !== true || !serverURL) return;
    fetch(serverURL + "/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, productIds: ids, surface: "widget" }),
    }).catch(() => {});
  }
  const RUPEE = "₹";
  let greeted = false,
    busy = false,
    started = false,
    autoSpeak = false,
    lastCat = null,
    lastIds = [],
    lastProducts = [];
  const els = {};
  let history = [];
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  function speakReply(html) {
    if (!autoSpeak || !synth) return;
    try {
      synth.cancel();
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      tmp.querySelectorAll(".dia-struct,.dia-cmp,.dia-fb").forEach((n) => n.remove());
      const txt = (tmp.textContent || "")
        .replace(/₹\s*(\d[\d,]*)/g, "$1 rupees ")
        .replace(/\bSPF\s*(\d+\+?)/gi, (_, n) => "S P F " + n.replace("+", " plus"))
        .trim();
      if (!txt) return;
      const u = new SpeechSynthesisUtterance(txt.slice(0, 420));
      const hi = /[\u0900-\u097F]|\b(hai|hain|karo|karein|lagao|subah|raat|aapko|meri|mera|nahi|haan)\b/i.test(txt);
      u.lang = hi ? "hi-IN" : "en-IN";
      u.rate = 0.99;
      synth.speak(u);
    } catch {}
  }
  const SESSION_KEY = "diaWidgetSessionV1";
  let transcript = [];
  function saveSession() {
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ history: history.slice(-10), transcript: transcript.slice(-16), lastCat, lastIds }),
      );
    } catch {}
  }
  function detectViewingProductId() {
    if (config.viewingProductId != null && /^[a-zA-Z0-9_-]{1,64}$/.test(String(config.viewingProductId)))
      return String(config.viewingProductId);
    try {
      const id = new URLSearchParams(location.search).get("id");
      if (id && /^[a-zA-Z0-9_-]{1,64}$/.test(id)) return id;
    } catch {}
    return null;
  }
  const norm = (s) => String(s || "").toLowerCase();
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const md = (s) =>
    esc(s)
      .replace(/^###\s+(.+)$/gm, "<div style='font-weight:700;color:#63452c;margin:6px 0 2px'>$1</div>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\*([^*\n]+)\*/g, "<i>$1</i>")
      .replace(/\n/g, "<br>");
  const getProducts = () =>
    Array.isArray(window.products)
      ? window.products
      : typeof products !== "undefined" && Array.isArray(products)
        ? products
        : [];
  function load(name, globalName) {
    if (window[globalName]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = new URL(name, dependencyBase).href;
      s.onload = () => (window[globalName] ? resolve() : reject(Error()));
      s.onerror = reject;
      document.head.append(s);
    });
  }
  const ready = Promise.all([load("core.js", "DiaCore"), load("cart.js", "DiaShopping")]);
  ready.catch(() => {});
  function confirmedProfile() {
    try {
      return window.DiaCore.cleanProfile(
        typeof config.getConfirmedProfile === "function" ? config.getConfirmedProfile() : null,
      );
    } catch {
      return window.DiaCore.cleanProfile(null);
    }
  }
  function injectStyles() {
    if (document.getElementById("dia-styles")) return;
    var css =
      "\n" +
      ".dia-fab{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom));z-index:99998;display:flex;align-items:center;gap:10px;padding:11px 16px 11px 11px;border:1px solid rgba(192,138,74,.4);border-radius:999px;cursor:pointer;color:#fdf7e6;font:600 15px/1 -apple-system,Segoe UI,Roboto,sans-serif;background:#38251f;box-shadow:0 10px 30px rgba(41,26,22,.28);transition:transform .18s ease,box-shadow .18s ease}\n" +
      ".dia-fab:hover{transform:translateY(-2px) scale(1.03);box-shadow:0 14px 38px rgba(41,26,22,.36)}\n" +
      ".dia-fab .dia-orb{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#f6e27a,#d4af37,#b8860b);color:#241d0c;display:flex;align-items:center;justify-content:center;font-size:17px}\n" +
      ".dia-fab .dia-fab-txt{white-space:nowrap}\n" +
      ".dia-fab .dia-fab-txt small{display:block;font-weight:500;font-size:11px;color:#E3BE86;margin-top:2px}\n" +
      "@media(max-width:520px){.dia-fab .dia-fab-txt{display:none}.dia-fab{padding:11px;right:14px;bottom:calc(14px + env(safe-area-inset-bottom))}.dia-panel{right:0!important;left:0!important;bottom:0!important;width:100vw!important;max-width:100vw!important;height:88dvh!important;max-height:88dvh!important;border-radius:20px 20px 0 0!important;border-left:0;border-right:0;border-bottom:0}}\n" +
      ".dia-panel{position:fixed;right:18px;bottom:18px;z-index:99999;width:392px;max-width:calc(100vw - 24px);height:610px;max-height:calc(100dvh - 24px);background:#fcf9f5;border:1px solid #dfd2c7;border-radius:22px;box-shadow:0 24px 70px rgba(43,36,28,.28);display:none;flex-direction:column;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,sans-serif;animation:diaIn .22s ease}\n" +
      "@keyframes diaIn{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}\n" +
      ".dia-panel.open{display:flex}\n" +
      ".dia-head{background:#f5f0ea;color:#38251f;padding:14px 18px;display:flex;align-items:center;gap:12px;border-bottom:1px solid #dfd2c7}\n" +
      ".dia-head .dia-orb{width:38px;height:38px;border-radius:50%;background:#38251f;color:#fcf9f5;display:flex;align-items:center;justify-content:center;font-size:18px;font-family:Georgia,serif}\n" +
      ".dia-head h4{margin:0;font-size:18px;font-weight:700;font-family:Georgia,serif;letter-spacing:.3px;color:#38251f}\n" +
      ".dia-head p{margin:2px 0 0;font-size:12px;color:#74665f;display:flex;align-items:center;gap:6px}\n" +
      ".dia-head .dot{width:7px;height:7px;border-radius:50%;background:#276442;box-shadow:0 0 0 3px rgba(39,100,66,.2)}\n" +
      ".dia-x{margin-left:auto;background:#fffdfa;border:1px solid #dfd2c7;color:#38251f;width:36px;height:36px;border-radius:50%;font-size:18px;cursor:pointer;line-height:1}\n" +
      ".dia-x:hover{background:#f0e8df;border-color:#C08A4A}\n" +
      ".dia-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:16px;background:#fcf9f5;scroll-behavior:smooth}\n" +
      ".dia-msg{max-width:86%;margin-bottom:12px;padding:11px 14px;border-radius:16px;font-size:14.5px;line-height:1.52;word-wrap:break-word;animation:diaMsg .2s ease}\n" +
      "@keyframes diaMsg{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}\n" +
      ".dia-bot{background:#f0e8df;color:#38251f;border:1px solid #dfd2c7;border-bottom-left-radius:4px}\n" +
      ".dia-user{background:#38251f;color:#fcf9f5;margin-left:auto;border-bottom-right-radius:4px}\n" +
      ".dia-chips{display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 14px}\n" +
      ".dia-chip{background:#fffdfa;border:1px solid #dfd2c7;color:#38251f;font-size:12.5px;padding:7px 12px;border-radius:999px;cursor:pointer;transition:.15s}\n" +
      ".dia-chip:hover{background:#f6ece1;border-color:#C08A4A}\n" +
      ".dia-cards{display:flex;flex-direction:column;gap:10px;margin:4px 0 14px}\n" +
      ".dia-card{display:flex;gap:11px;background:#fffdfa;border:1px solid #dfd2c7;border-radius:12px;padding:10px;align-items:center}\n" +
      ".dia-card img{width:54px;height:58px;object-fit:contain;border-radius:9px;background:#fbf5ee;flex:none}\n" +
      ".dia-card .info{flex:1;min-width:0}\n" +
      ".dia-card .nm{font-size:13.5px;font-weight:600;color:#38251f;line-height:1.35}\n" +
      ".dia-card .pr{font-size:13.5px;margin-top:3px;color:#7A5323;font-weight:700}\n" +
      ".dia-card .pr s{color:#9a8f83;font-weight:400;margin-left:5px;font-size:11.5px}\n" +
      ".dia-card .pr em{font-style:normal;color:#276442;font-size:11px;margin-left:6px}\n" +
      ".dia-card .sws{display:flex;gap:4px;margin-top:5px;align-items:center}\n" +
      ".dia-card .sw{width:12px;height:12px;border-radius:50%;border:1px solid rgba(0,0,0,.2);display:inline-block}\n" +
      ".dia-card .tags{font-size:11px;color:#74665f;margin-top:3px}\n" +
      ".dia-card .acts{display:flex;flex-direction:column;gap:6px;flex:none}\n" +
      ".dia-btn{border:none;border-radius:8px;font-size:12px;font-weight:600;padding:7px 10px;cursor:pointer;white-space:nowrap}\n" +
      ".dia-btn.buy{background:#38251f;color:#fcf9f5}\n" +
      ".dia-btn.view{background:#f6ece1;color:#38251f;border:1px solid #dfd2c7}\n" +
      ".dia-btn:hover{opacity:.92}\n" +
      ".dia-foot{padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid #dfd2c7;background:#fffdfa;display:flex;gap:8px;align-items:center}\n" +
      ".dia-foot input{flex:1;border:1px solid #dfd2c7;background:#fcf9f5;border-radius:10px;padding:11px 14px;font-size:16px;outline:none;color:#38251f}\n" +
      ".dia-foot input:focus{border-color:#C08A4A}\n" +
      ".dia-send{background:#38251f;border:none;color:#fcf9f5;width:44px;height:44px;border-radius:10px;font-size:18px;cursor:pointer;flex:none}\n" +
      ".dia-typing{display:flex;gap:4px;padding:12px 14px}\n" +
      ".dia-typing span{width:7px;height:7px;border-radius:50%;background:#C08A4A;animation:diaBounce 1s infinite}\n" +
      "@keyframes diaBounce{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-5px);opacity:1}}\n" +
      ".dia-note{font-size:11px;color:#74665f;text-align:center;padding:4px 12px 6px;background:#fffdfa}\n" +
      ".dia-clr{margin-left:auto;background:transparent;border:1px solid #dfd2c7;color:#38251f;border-radius:999px;padding:0 10px;height:36px;font-size:12px;font-weight:600;cursor:pointer}\n" +
      ".dia-clr:hover,.dia-spk:hover,.dia-mic:hover{background:#f0e8df;border-color:#C08A4A}\n" +
      ".dia-spk{margin-left:auto;background:#fffdfa;border:1px solid #dfd2c7;color:#38251f;width:36px;height:36px;border-radius:50%;font-size:15px;cursor:pointer;display:none;align-items:center;justify-content:center}\n" +
      ".dia-spk.on{background:#38251f;color:#fcf9f5;border-color:#38251f}\n" +
      ".dia-clr.has-spk{margin-left:6px}\n" +
      ".dia-mic{background:#f6ece1;border:1px solid #dfd2c7;color:#38251f;width:44px;height:44px;border-radius:10px;font-size:17px;cursor:pointer;flex:none;display:none;align-items:center;justify-content:center}\n" +
      ".dia-mic.listening{background:#c84b4b;color:#fff;border-color:#c84b4b}\n" +
      ".dia-x{margin-left:6px}\n" +
      ".dia-struct{background:#fffdfa;border:1px solid #dfd2c7;border-radius:12px;padding:10px;margin:8px 0 4px}\n" +
      ".dia-struct-hd{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px;color:#38251f;margin-bottom:6px}\n" +
      ".dia-rtabs{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}\n" +
      ".dia-rtab{border:1px solid #dfd2c7;background:#fcf9f5;color:#38251f;border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:600;cursor:pointer;min-height:30px!important}\n" +
      ".dia-rtab.active{background:#38251f;color:#fcf9f5;border-color:#38251f}\n" +
      ".dia-step{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid #f0e8df;font-size:12.5px}\n" +
      ".dia-step-n{width:20px;height:20px;border-radius:50%;background:#C08A4A;color:#fff;font:700 11px/20px sans-serif;text-align:center;flex:none}\n" +
      ".dia-cmp{overflow-x:auto;margin-top:6px}\n" +
      ".dia-cmp table{border-collapse:collapse;font-size:12px;min-width:340px;width:100%}\n" +
      ".dia-cmp th,.dia-cmp td{border:1px solid #dfd2c7;padding:6px 8px;text-align:left;vertical-align:top}\n" +
      ".dia-cmp th{background:#f5f0ea;color:#38251f}\n" +
      ".dia-fb{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 10px;font-size:12px;color:#74665f}\n" +
      ".dia-fb button{border:1px solid #dfd2c7;background:#fffdfa;color:#38251f;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;min-height:32px!important}\n" +
      ".dia-modal-bg{position:absolute;inset:0;background:rgba(41,26,22,.55);display:flex;align-items:flex-end;justify-content:center;z-index:20;padding:12px}\n" +
      ".dia-modal{background:#fffdfa;border:1px solid #dfd2c7;border-radius:16px;padding:16px;width:100%;max-height:85%;overflow:auto;color:#38251f}\n" +
      ".dia-modal h5{margin:0 0 8px;font-size:15px}\n" +
      ".dia-modal label{display:block;font-size:12.5px;margin:10px 0;font-weight:600}\n" +
      ".dia-modal select,.dia-modal input{width:100%;box-sizing:border-box;margin-top:4px;padding:8px 10px;border:1px solid #dfd2c7;border-radius:8px;font-size:14px;background:#fcf9f5;color:#38251f}\n" +
      ".dia-modal-err{color:#a12626;font-size:12.5px;margin:8px 0 0}\n" +
      ".dia-modal-acts{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}\n";
    var st = document.createElement("style");
    st.id = "dia-styles";
    st.textContent = css;
    document.head.appendChild(st);
  }

  function build() {
    injectStyles();
    var fab = document.createElement("button");
    fab.className = "dia-fab";
    fab.setAttribute("aria-label", "Chat with Dia");
    fab.innerHTML =
      '<span class="dia-orb">\u2728</span><span class="dia-fab-txt">Ask Dia<small>Your beauty advisor</small></span>';
    document.body.appendChild(fab);

    var panel = document.createElement("div");
    panel.className = "dia-panel";
    panel.innerHTML =
      '<div class="dia-head">' +
      '<span class="dia-orb">\u2728</span>' +
      '<div><h4>Dia</h4><p><span class="dot"></span>ZULI Beauty Advisor</p></div>' +
      '<button class="dia-spk" id="diaSpeak" type="button" aria-label="Toggle voice replies" aria-pressed="false">\uD83D\uDD07</button>' +
      '<button class="dia-clr" type="button" aria-label="New chat">New</button>' +
      '<button class="dia-x" aria-label="Close">\u00D7</button>' +
      "</div>" +
      '<div class="dia-body" id="diaBody" role="log" aria-live="polite" aria-label="Conversation with Dia"></div>' +
      '<div class="dia-note">Dia gives friendly product suggestions \u00B7 not medical advice</div>' +
      '<div class="dia-foot">' +
      '<input id="diaInput" type="text" aria-label="Message Dia" maxlength="3000" placeholder="Ask e.g. best facewash for oily skin" autocomplete="off">' +
      '<button class="dia-mic" id="diaMic" type="button" aria-label="Voice input" aria-pressed="false">\uD83C\uDFA4</button>' +
      '<button class="dia-send" id="diaSend" aria-label="Send">\u2191</button>' +
      "</div>";
    document.body.appendChild(panel);

    els.fab = fab;
    els.panel = panel;
    els.body = panel.querySelector("#diaBody");
    els.input = panel.querySelector("#diaInput");

    fab.addEventListener("click", open);
    panel.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
    panel.querySelector(".dia-x").addEventListener("click", close);
    const spkBtn = panel.querySelector("#diaSpeak");
    const clrBtn = panel.querySelector(".dia-clr");
    if (synth && spkBtn) {
      spkBtn.style.display = "flex";
      clrBtn.classList.add("has-spk");
      spkBtn.addEventListener("click", function () {
        autoSpeak = !autoSpeak;
        spkBtn.classList.toggle("on", autoSpeak);
        spkBtn.setAttribute("aria-pressed", String(autoSpeak));
        spkBtn.textContent = autoSpeak ? "\uD83D\uDD0A" : "\uD83D\uDD07";
        if (!autoSpeak) {
          try {
            synth.cancel();
          } catch {}
        }
      });
    }
    const micBtn = panel.querySelector("#diaMic");
    const hasRecorder = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
    let hasStt = false;
    if (serverURL && hasRecorder && micBtn) {
      fetch(serverURL + "/health", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((h) => {
          hasStt = h?.hasStt === true;
          if (hasStt) micBtn.style.display = "flex";
        })
        .catch(() => {});
    }
    if (micBtn && (SR || (serverURL && hasRecorder))) {
      if (SR) micBtn.style.display = "flex";
      let wRec = null,
        wMedia = null,
        wStream = null,
        wChunks = [],
        wTimer = null,
        wListening = false;
      function resetWidgetMic() {
        clearTimeout(wTimer);
        wListening = false;
        micBtn.disabled = false;
        micBtn.classList.remove("listening");
        micBtn.setAttribute("aria-pressed", "false");
        micBtn.textContent = "\uD83C\uDFA4";
        if (wStream) {
          try {
            wStream.getTracks().forEach((t) => t.stop());
          } catch {}
          wStream = null;
        }
      }
      micBtn.addEventListener("click", async function () {
        if (wListening) {
          try {
            if (wMedia && wMedia.state === "recording") wMedia.stop();
            wRec && wRec.stop();
          } catch {}
          return;
        }
        if (hasStt && hasRecorder && serverURL) {
          try {
            wStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch (err) {
            resetWidgetMic();
            addMsg(
              err?.name === "NotAllowedError"
                ? "Microphone permission was denied. You can type instead."
                : "Microphone is unavailable. You can type instead.",
              "bot",
              true,
            );
            return;
          }
          try {
            const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
            const mime = types.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || "";
            wChunks = [];
            wMedia = mime ? new MediaRecorder(wStream, { mimeType: mime }) : new MediaRecorder(wStream);
            wListening = true;
            micBtn.classList.add("listening");
            micBtn.setAttribute("aria-pressed", "true");
            micBtn.textContent = "\u23F9";
            wMedia.ondataavailable = (ev) => {
              if (ev.data?.size) wChunks.push(ev.data);
            };
            wMedia.onstop = async () => {
              const usedType = wMedia.mimeType || mime || "audio/webm";
              const blob = new Blob(wChunks, { type: usedType });
              wChunks = [];
              resetWidgetMic();
              if (blob.size < 400) return;
              micBtn.disabled = true;
              try {
                const resp = await fetch(serverURL + "/transcribe", {
                  method: "POST",
                  headers: { "Content-Type": usedType },
                  body: blob,
                });
                const data = await resp.json().catch(() => ({}));
                if (resp.ok && data.text) {
                  els.input.value = data.text;
                  submit();
                } else {
                  addMsg(data.error || "Could not transcribe voice. Please try again.", "bot", true);
                }
              } catch {
                addMsg("Voice upload failed. Please type instead.", "bot", true);
              } finally {
                micBtn.disabled = false;
              }
            };
            wMedia.start();
            wTimer = setTimeout(() => {
              if (wMedia && wMedia.state === "recording") wMedia.stop();
            }, 12000);
            return;
          } catch {
            resetWidgetMic();
          }
        }
        if (!SR) return;
        try {
          wRec = new SR();
          wRec.lang = "en-IN";
          wRec.interimResults = true;
          wRec.maxAlternatives = 1;
          wRec.onstart = function () {
            wListening = true;
            micBtn.classList.add("listening");
            micBtn.setAttribute("aria-pressed", "true");
          };
          wRec.onend = resetWidgetMic;
          wRec.onerror = function (ev) {
            resetWidgetMic();
            if (ev.error === "not-allowed") addMsg("Microphone permission was denied. You can type instead.", "bot", true);
          };
          wRec.onresult = function (ev) {
            let fin = "",
              intm = "";
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const r = ev.results[i];
              if (r.isFinal) fin += r[0].transcript;
              else intm += r[0].transcript;
            }
            if (fin || intm) els.input.value = (fin || intm).trim();
            if (fin.trim()) {
              try {
                wRec.stop();
              } catch {}
              submit();
            }
          };
          wRec.start();
        } catch {}
      });
    }
    clrBtn.addEventListener("click", function () {
      history = [];
      transcript = [];
      lastCat = null;
      lastIds = [];
      lastProducts = [];
      try {
        synth?.cancel();
        sessionStorage.removeItem(SESSION_KEY);
      } catch {}
      els.body.innerHTML = "";
      greet();
    });
    panel.querySelector("#diaSend").addEventListener("click", submit);
    els.body.addEventListener("click", function (e) {
      var tab = e.target.closest("[data-rtab]");
      if (!tab) return;
      var box = tab.closest(".dia-struct");
      if (!box) return;
      var mode = tab.dataset.rtab;
      box.querySelectorAll("[data-rtab]").forEach((x) => x.classList.toggle("active", x === tab));
      box.querySelectorAll(".dia-step").forEach((st) => {
        var tm = st.dataset.timing || "";
        st.style.display = mode === "all" || tm.includes(mode) ? "flex" : "none";
      });
    });
    els.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") submit();
    });
  }

  function open() {
    els.panel.classList.add("open");
    els.fab.style.display = "none";
    if (!greeted) {
      greeted = true;
      if (!restoreSession()) greet();
    }
    setTimeout(function () {
      els.input.focus();
    }, 200);
  }
  function close() {
    try {
      synth?.cancel();
    } catch {}
    els.panel.classList.remove("open");
    els.fab.style.display = "flex";
    els.fab.focus();
  }

  function scrollDown() {
    els.body.scrollTop = els.body.scrollHeight;
  }

  function addMsg(html, who, skipRecord) {
    var d = document.createElement("div");
    d.className = "dia-msg " + (who === "user" ? "dia-user" : "dia-bot");
    d.innerHTML = html;
    els.body.appendChild(d);
    scrollDown();
    if (!skipRecord) {
      transcript.push({ who: who === "user" ? "user" : "bot", html });
      saveSession();
      if (who !== "user") speakReply(html);
    }
    return d;
  }
  function renderStructuredHtml(st) {
    if (!st || !st.type || !st.data) return "";
    if (st.type === "routine" && st.data.complete && Array.isArray(st.data.steps)) {
      const steps = st.data.steps
        .map((s, i) => {
          const prod = (st.data.products || []).find((p) => String(p.id) === String(s.productId));
          return `<div class="dia-step" data-timing="${esc(s.timing)}"><span class="dia-step-n">${i + 1}</span><div><b>${esc(s.label)}</b> <small>(${esc(s.timing)})</small><br>${prod ? `${esc(prod.name)} · <b>${RUPEE}${esc(prod.price)}</b>` : esc(s.purpose)}</div></div>`;
        })
        .join("");
      return `<div class="dia-struct"><div class="dia-struct-hd"><span>Curated Routine</span><span>Total ${RUPEE}${esc(st.data.total)}</span></div><div class="dia-rtabs"><button type="button" class="dia-rtab active" data-rtab="all">All</button><button type="button" class="dia-rtab" data-rtab="AM">AM</button><button type="button" class="dia-rtab" data-rtab="PM">PM</button></div>${steps}</div>`;
    }
    if (st.type === "occasion" && Array.isArray(st.data.products) && st.data.products.length) {
      return `<div class="dia-struct"><div class="dia-struct-hd"><span>${esc(st.data.occasion)}</span><span>Bundle ${RUPEE}${esc(st.data.total)}</span></div></div>`;
    }
    if (st.type === "shades" && Array.isArray(st.data.products) && st.data.products.length) {
      return `<div class="dia-struct"><div class="dia-struct-hd"><span>Shade Match · ${esc(st.data.undertone)}</span><span>${esc(st.data.depth || "")}</span></div></div>`;
    }
    if (st.type === "comparison" && Array.isArray(st.data) && st.data.length >= 2) {
      const rows = st.data;
      const fields = [
        ["brand", "Brand"],
        ["price", "Price (₹)"],
        ["finish", "Finish"],
        ["ingredients", "Ingredients"],
        ["skinType", "Skin tags"],
      ];
      return (
        '<div class="dia-cmp"><table><thead><tr><th>Attribute</th>' +
        rows.map((p) => `<th>${esc(p.name)}</th>`).join("") +
        "</tr></thead><tbody>" +
        fields
          .map(
            ([k, l]) =>
              `<tr><th>${l}</th>` +
              rows
                .map(
                  (p) =>
                    `<td>${esc(Array.isArray(p[k]) ? p[k].join(", ") || "Unavailable" : (p[k] ?? "Unavailable"))}</td>`,
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>"
      );
    }
    return "";
  }
  function openVariantModal(p) {
    els.panel.querySelector(".dia-modal-bg")?.remove();
    const bg = document.createElement("div");
    bg.className = "dia-modal-bg";
    const fields = Object.entries({ shade: p.shades || [], size: p.sizes || [] })
      .filter(([, arr]) => arr.length)
      .map(
        ([k, arr]) =>
          `<label>Select ${esc(k)}<select name="${esc(k)}" required><option value="">Choose ${esc(k)}</option>${arr
            .map((v) => {
              const nm = typeof v === "string" ? v : v.name || v.size || v.id;
              return `<option value="${esc(nm)}">${esc(nm)}</option>`;
            })
            .join("")}</select></label>`,
      )
      .join("");
    bg.innerHTML =
      `<form class="dia-modal"><h5>Add through Zuli store</h5><div style="font-size:13px">${esc(p.name)} · <b>${RUPEE}${esc(p.price)}</b></div>${fields}` +
      `<label>Quantity<input type="number" name="quantity" min="1" max="10" value="1" required></label>` +
      `<p class="dia-modal-err" role="alert"></p>` +
      `<div class="dia-modal-acts"><button type="button" class="dia-btn view" data-cancel="1">Cancel</button><button type="submit" class="dia-btn buy">Confirm &amp; add</button></div></form>`;
    bg.querySelector("[data-cancel]").onclick = () => bg.remove();
    bg.addEventListener("click", (e) => {
      if (e.target === bg) bg.remove();
    });
    bg.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const btn = bg.querySelector('[type="submit"]');
      const err = bg.querySelector(".dia-modal-err");
      err.textContent = "";
      btn.disabled = true;
      try {
        await window.DiaShopping.add(
          window.DIA_CART_ADAPTER,
          p,
          {
            ...(f.get("shade") ? { shade: f.get("shade") } : {}),
            ...(f.get("size") ? { size: f.get("size") } : {}),
          },
          Number(f.get("quantity")),
        );
        bg.remove();
        addMsg("Store confirmed the cart update.", "bot");
        track("add_to_cart", [p.id]);
      } catch (ex) {
        err.textContent = ex?.message || "Cart update was not confirmed. Open the product to continue.";
      } finally {
        btn.disabled = false;
      }
    };
    els.panel.appendChild(bg);
  }
  function addFeedbackAndFollowups(list) {
    if (!list.length) return;
    const fb = document.createElement("div");
    fb.className = "dia-fb";
    fb.innerHTML = '<span>Helpful?</span><button type="button">Yes</button><button type="button">Not quite</button>';
    fb.querySelectorAll("button").forEach((b, i) => {
      b.onclick = () => {
        track("recommendation_feedback", list.map((p) => p.id).slice(0, 8), i ? "not_helpful" : "helpful");
        fb.textContent = i ? "Got it — tell me your budget or preference to refine." : "✓ Noted!";
      };
    });
    els.body.appendChild(fb);
    const chips = ["Show cheaper"];
    if (list.length >= 2) chips.push("Compare top 2");
    addChips(chips);
  }
  function restoreSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (!saved || !Array.isArray(saved.transcript) || !saved.transcript.length) return false;
      history = Array.isArray(saved.history) ? saved.history.slice(-10) : [];
      lastCat = saved.lastCat || null;
      lastIds = Array.isArray(saved.lastIds) ? saved.lastIds : [];
      transcript = saved.transcript.slice(-16);
      const catalog = getProducts();
      for (const item of transcript) {
        if (item.cards && Array.isArray(item.cards) && catalog.length) {
          const ps = item.cards.map((id) => catalog.find((p) => String(p.id) === String(id))).filter(Boolean);
          if (ps.length) renderCards(ps, true);
        } else if (item.html) {
          addMsg(item.html, item.who, true);
        }
      }
      return true;
    } catch {
      return false;
    }
  }
  function addChips(list) {
    var wrap = document.createElement("div");
    wrap.className = "dia-chips";
    list.forEach(function (c) {
      var b = document.createElement("button");
      b.className = "dia-chip";
      b.textContent = c;
      b.addEventListener("click", function () {
        handle(c);
      });
      wrap.appendChild(b);
    });
    els.body.appendChild(wrap);
    scrollDown();
  }
  function typing() {
    var d = document.createElement("div");
    d.className = "dia-msg dia-bot dia-typing";
    d.innerHTML = "<span></span><span></span><span></span>";
    els.body.appendChild(d);
    scrollDown();
    return d;
  }

  function greet() {
    addMsg(
      "Hi! Main <b>Dia</b> hoon, your ZULI Beauty Guide. Products, routines, ya beauty concern — kaise help karun?",
      "bot",
    );
    addChips([
      "Facewash for oily skin under ₹200",
      "Bridal & festive edit under ₹1500",
      "Lipstick under ₹300",
      "Build a routine",
    ]);
  }
  function renderCards(list, skipRecord) {
    if (list.length) {
      lastProducts = list;
      lastIds = list.map((p) => String(p.id)).slice(0, 5);
      if (list[0]?.subcategory) lastCat = list[0].subcategory;
      if (!skipRecord) {
        track("recommendation_shown", list.map((p) => p.id).slice(0, 8));
        transcript.push({ cards: list.map((p) => p.id).slice(0, 8) });
        saveSession();
      }
    }
    const wrap = document.createElement("div");
    wrap.className = "dia-cards";
    for (const p of list) {
      const card = document.createElement("div");
      card.className = "dia-card";
      const image = document.createElement("img");
      try {
        const base = new URL(config.imageBaseUrl || location.origin);
        const u = new URL(p.image || "", base);
        if (["http:", "https:"].includes(u.protocol) && u.origin === base.origin && p.image)
          image.src = u.href;
      } catch {}
      image.alt = "";
      image.loading = "lazy";
      image.onerror = () => image.remove();
      card.append(image);
      const info = document.createElement("div");
      info.className = "info";
      const n = document.createElement("div");
      n.className = "nm";
      n.textContent = p.name;
      info.append(n);
      const cost = document.createElement("div");
      cost.className = "pr";
      cost.textContent = RUPEE + p.price;
      if (typeof p.mrp === "number" && p.mrp > p.price) {
        const s = document.createElement("s");
        s.textContent = RUPEE + p.mrp;
        cost.append(s);
        const off = Math.round(((p.mrp - p.price) / p.mrp) * 100);
        if (off >= 5) {
          const em = document.createElement("em");
          em.textContent = off + "% off";
          cost.append(em);
        }
      }
      info.append(cost);
      if (Array.isArray(p.shades) && p.shades.length) {
        const sws = document.createElement("div");
        sws.className = "sws";
        p.shades.slice(0, 5).forEach((sh) => {
          if (/^#[0-9a-f]{6}$/i.test(sh?.color || "")) {
            const dot = document.createElement("span");
            dot.className = "sw";
            dot.style.background = sh.color;
            dot.title = sh.name || "";
            sws.append(dot);
          }
        });
        if (sws.children.length) info.append(sws);
      }
      const reason = document.createElement("div");
      reason.className = "tags";
      reason.textContent = p.matchReasons?.[0] || "Catalog price · confirm store variants";
      info.append(reason);
      card.append(info);
      const acts = document.createElement("div");
      acts.className = "acts";
      const view = document.createElement("button");
      view.className = "dia-btn view";
      view.textContent = "View product";
      view.onclick = () => {
        track("product_clicked", [p.id]);
        try {
          location.href = window.DiaShopping.productUrl(p, {
            productBaseUrl: config.productBaseUrl || location.origin + "/",
            productUrlBuilder: config.productUrlBuilder,
          });
        } catch {
          addMsg("Product link unavailable. Please contact the store.", "bot");
        }
      };
      acts.append(view);
      // Do not call legacy addToCart blindly. Host should resolve variants and provide authoritative quote/cart adapter.
      if (window.DIA_CART_ADAPTER) {
        const add = document.createElement("button");
        add.className = "dia-btn buy";
        add.textContent = "Add";
        add.onclick = async () => {
          if ((p.shades || []).length || (p.sizes || []).length) {
            openVariantModal(p);
            return;
          }
          add.disabled = true;
          try {
            await window.DiaShopping.add(window.DIA_CART_ADAPTER, p, {}, 1);
            addMsg("Store confirmed the cart update.", "bot");
            track("add_to_cart", [p.id]);
          } catch {
            addMsg("Cart update was not confirmed. Open the product to continue.", "bot");
          } finally {
            add.disabled = false;
          }
        };
        acts.append(add);
      }
      card.append(acts);
      wrap.append(card);
    }
    els.body.append(wrap);
    if (!skipRecord && list.length) addFeedbackAndFollowups(list);
    scrollDown();
  }
  function submit() {
    const text = els.input.value.trim();
    if (!text || busy) return;
    els.input.value = "";
    handle(text);
  }
  async function local(text) {
    const engine = window.DiaCore.createEngine(getProducts()),
      profile = confirmedProfile();
    if (/wedding|bridal|shaadi|haldi|festive|gift set|gifting/i.test(text)) {
      const intent = engine.parse({ query: text }),
        occ = engine.curateOccasion({
          occasion: text,
          totalBudget: intent.max ?? profile.budgetPreference,
          profile,
        });
      addMsg(md(`**${occ.occasion}** · Bundle ₹${occ.total}\n${occ.reason}`), "bot");
      renderCards(occ.products);
      return;
    }
    if (/routine|regimen/i.test(text)) {
      const intent = engine.parse({ query: text }),
        r = engine.buildRoutine({
          totalBudget: intent.max ?? profile.budgetPreference,
          profile,
          type: /makeup/i.test(text) ? "makeup" : "skincare",
        });
      addMsg(md((r.complete ? "Catalog routine total ₹" + r.total + "\n" : "") + r.reason), "bot");
      renderCards(r.products);
      return;
    }
    if (/^(hi|hey|hello|namaste)\b/i.test(text)) {
      addMsg("Hi! Tell me a category, concern or budget.", "bot");
      return;
    }
    if (/^(?:thanks|thank you|thx|ok|okay|theek hai|thik hai|धन्यवाद|शुक्रिया|ठीक है)[\s!?.।]*$/i.test(text.trim())) {
      addMsg("Happy to help! Ask anytime for products, shades, or routines.", "bot");
      return;
    }
    if (/^(?:yes|haan|haa|yeah|yup|sure|ji|हाँ|हां|जी|यस)(?:\s+(?:yes|haan|haa|ji|हाँ|हां|जी|यस))*[\s!?.।]*$/i.test(text.trim())) {
      addMsg(
        lastCat
          ? `Sure! Tell me your budget for ${lastCat}, or tap "Show cheaper" below.`
          : "Tell me a category, skin concern, or budget—e.g. 'facewash under ₹200'.",
        "bot",
      );
      return;
    }
    if (/(cod|cash on delivery|shipping|delivery|return|exchange|refund|track)/i.test(text)) {
      if (serverURL) {
        try {
          const pr = await fetch(serverURL + "/policy");
          if (pr.ok) {
            const pol = await pr.json();
            if (pol.configured) {
              const lines = [];
              if (pol.codAvailable !== null) lines.push(`• **COD:** ${pol.codAvailable ? "Available" : "Unavailable"}`);
              if (pol.shippingFee != null) lines.push(`• **Shipping:** ${pol.shippingFee}${pol.freeShippingAbove ? ` (Free above ₹${pol.freeShippingAbove})` : ""}`);
              if (pol.deliveryEta) lines.push(`• **Delivery:** ${pol.deliveryEta}`);
              if (pol.returnPolicy) lines.push(`• **Returns:** ${pol.returnPolicy}`);
              if (pol.whatsappSupport) lines.push(`• **WhatsApp:** ${pol.whatsappSupport}`);
              if (pol.orderTrackingUrl) lines.push(`• **Track order:** ${pol.orderTrackingUrl}`);
              addMsg(md(lines.join("\n")), "bot");
              return;
            }
          }
        } catch {}
      }
      addMsg("Please confirm COD, shipping charges, delivery time, and return rules on the Zuli checkout or support page.", "bot");
      return;
    }
    if (/compare top 2/i.test(text) && lastProducts.length >= 2) {
      const rows = engine.compare(lastProducts.slice(0, 2).map((p) => p.id), profile);
      addMsg(renderStructuredHtml({ type: "comparison", data: rows }), "bot");
      return;
    }
    if (/^(cheaper|sasta|isse sasta|show cheaper)/i.test(text) && lastCat) {
      const result = engine.searchDetailed({ query: "cheapest " + lastCat, category: lastCat, profile, limit: 4 });
      addMsg(md(result.reason), "bot");
      renderCards(result.products);
      return;
    }
    const intent = engine.parse({ query: text, profile });
    if (intent.category) lastCat = intent.category;
    if (
      intent.undertone ||
      /shade match|undertone|which.*shade|konsi shade|kaunsi shade|wheatish|dusky/i.test(text)
    ) {
      const sh = engine.matchShades({
        undertone: intent.undertone || (profile.confirmed && profile.undertone) || "warm",
        depth: intent.depth || (profile.confirmed && profile.skinDepth) || "medium",
        category: intent.category || undefined,
        maxPrice: intent.max ?? (profile.confirmed ? profile.budgetPreference : undefined),
        limit: 4,
      });
      if (sh.products.length) {
        addMsg(md(`**${sh.undertone} undertone (${sh.depth})**\n${sh.reason}`), "bot");
        renderCards(sh.products);
        return;
      }
    }
    if (
      !intent.category &&
      (intent.skinType || intent.concerns.length) &&
      !/(show|best|recommend|suggest|under|below|chahiye|dikhao)/i.test(text)
    ) {
      addMsg(
        md(
          "Keep skin care simple in 3 steps:\n• **Cleanse:** Gentle facewash\n• **Hydrate:** Light moisturizer\n• **Protect:** Morning SPF 30+\nCleanser, moisturizer, ya sunscreen dikhau?",
        ),
        "bot",
      );
      return;
    }
    const result = engine.searchDetailed({ query: text, profile, limit: 4 });
    addMsg(md(result.reason), "bot");
    if (!result.products.length) track("failed_search");
    renderCards(result.products);
  }
  async function handle(text) {
    if (busy || typeof text !== "string" || !text.trim()) return;
    if (text.length > 3000) {
      addMsg("Please shorten your message.", "bot");
      return;
    }
    busy = true;
    if (!started) {
      track("chat_started");
      started = true;
    }
    addMsg(esc(text), "user");
    const t = typing();
    els.input.disabled = true;
    let controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 35000);
    try {
      await ready;
      if (!serverURL) {
        await local(text);
        return;
      }
      history.push({ role: "user", content: text });
      history = history.slice(-10);
      while (history.reduce((n, m) => n + m.content.length, 0) > 14000) history.shift();
      const profile = window.DiaCore.createEngine(getProducts()).profileForQuery(
        text,
        confirmedProfile(),
      );
      const viewingId = detectViewingProductId();
      const ctx = {
        ...(viewingId ? { viewingProductId: viewingId } : {}),
        ...(lastIds.length ? { lastProductIds: lastIds } : {}),
      };
      const r = await fetch(serverURL + "/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          ...(profile.confirmed ? { profile } : {}),
          ...(Object.keys(ctx).length ? { context: ctx } : {}),
        }),
      });
      if (!r.ok) throw Error();
      const ctype = (r.headers.get("content-type") || "").toLowerCase();
      let j;
      if (ctype.includes("text/event-stream") && r.body) {
        t.remove();
        const streamBubble = addMsg("<small style='color:#74665f'>Dia is thinking…</small>", "bot", true);
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = "",
          accText = "",
          donePayload = null;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const frames = buf.split("\n\n");
          buf = frames.pop() || "";
          for (const frame of frames) {
            const evMatch = frame.match(/^event:\s*(.+)$/m);
            const dataMatch = frame.match(/^data:\s*(.+)$/m);
            if (!dataMatch) continue;
            const ev = evMatch ? evMatch[1].trim() : "message";
            const data = JSON.parse(dataMatch[1]);
            if (ev === "status" && !accText) {
              streamBubble.innerHTML = `<small style='color:#74665f'>${esc(data.text || "Thinking…")}</small>`;
            } else if (ev === "delta") {
              accText += data.text || "";
              streamBubble.innerHTML = md(accText);
              scrollDown();
            } else if (ev === "done") donePayload = data;
            else if (ev === "error") throw Error(data.error || "Stream error");
          }
        }
        j = donePayload || { reply: accText, products: [] };
        streamBubble.remove();
      } else {
        j = await r.json();
      }
      if (typeof j.reply !== "string") throw Error();
      const structHtml = renderStructuredHtml(j.structured);
      addMsg(md(j.reply) + structHtml, "bot");
      history.push({ role: "assistant", content: j.reply.slice(0, 3000) });
      saveSession();
      if (Array.isArray(j.products)) renderCards(j.products.slice(0, 8));
    } catch {
      if (history.at(-1)?.role === "user") history.pop();
      if (window.DiaCore) {
        addMsg("Live conversation is unavailable. Using the catalog guide.", "bot");
        await local(text);
      } else
        addMsg(
          "Product guidance is unavailable on this page. Please visit the store product pages.",
          "bot",
        );
    } finally {
      clearTimeout(timer);
      t.remove();
      busy = false;
      els.input.disabled = false;
      els.input.focus();
    }
  }
  function boot() {
    build();
    const s = document.createElement("style");
    s.textContent =
      ".dia-panel button{min-height:44px}.dia-panel button:focus-visible,.dia-panel input:focus-visible{outline:3px solid #ab793c;outline-offset:2px}.dia-card .tags,.dia-note{font-size:12px}.dia-card .acts{max-width:110px}.dia-foot input{min-width:0}.dia-body{overflow-wrap:anywhere}.dia-note{line-height:1.5}@media(prefers-reduced-motion:reduce){.dia-panel *,.dia-fab{animation:none!important;transition:none!important}}";
    document.head.append(s);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
/* Keep host page styles isolated: all rules are scoped to DIA selectors. */
(function () {
  const s = document.createElement("style");
  s.textContent =
    ".dia-panel{right:12px;max-width:calc(100vw - 24px)}.dia-panel .dia-card .nm{font-size:14px;display:block;overflow:visible}.dia-panel .dia-card .tags{font-size:14px;color:#67513c}.dia-panel .dia-note,.dia-panel .dia-chip,.dia-panel .dia-head p{font-size:14px}.dia-panel .dia-btn{font-size:14px;white-space:normal}.dia-panel .dia-card img{width:44px;height:52px}.dia-panel .dia-card{align-items:flex-start}.dia-panel .dia-card .acts{max-width:106px}.dia-panel .dia-fab-txt small{font-size:14px}";
  document.head.append(s);
})();
