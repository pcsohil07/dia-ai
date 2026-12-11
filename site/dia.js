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
    lastCat = null,
    lastIds = [];
  const els = {};
  let history = [];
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
      ".dia-note{font-size:11px;color:#74665f;text-align:center;padding:4px 12px 6px;background:#fffdfa}\n";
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
      '<button class="dia-x" aria-label="Close">\u00D7</button>' +
      "</div>" +
      '<div class="dia-body" id="diaBody" role="log" aria-live="polite" aria-label="Conversation with Dia"></div>' +
      '<div class="dia-note">Dia gives friendly product suggestions \u00B7 not medical advice</div>' +
      '<div class="dia-foot">' +
      '<input id="diaInput" type="text" aria-label="Message Dia" maxlength="3000" placeholder="Ask e.g. best facewash for oily skin" autocomplete="off">' +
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
    panel.querySelector("#diaSend").addEventListener("click", submit);
    els.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") submit();
    });
  }

  function open() {
    els.panel.classList.add("open");
    els.fab.style.display = "none";
    if (!greeted) {
      greeted = true;
      greet();
    }
    setTimeout(function () {
      els.input.focus();
    }, 200);
  }
  function close() {
    els.panel.classList.remove("open");
    els.fab.style.display = "flex";
    els.fab.focus();
  }

  function scrollDown() {
    els.body.scrollTop = els.body.scrollHeight;
  }

  function addMsg(html, who) {
    var d = document.createElement("div");
    d.className = "dia-msg " + (who === "user" ? "dia-user" : "dia-bot");
    d.innerHTML = html;
    els.body.appendChild(d);
    scrollDown();
    return d;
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
  function renderCards(list) {
    if (list.length) {
      lastIds = list.map((p) => String(p.id)).slice(0, 5);
      if (list[0]?.subcategory) lastCat = list[0].subcategory;
      track("recommendation_shown", list.map((p) => p.id).slice(0, 8));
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
            view.click();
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
    if (/^(cheaper|sasta|isse sasta)/i.test(text) && lastCat) {
      const result = engine.searchDetailed({ query: "cheapest " + lastCat, category: lastCat, profile, limit: 4 });
      addMsg(md(result.reason), "bot");
      renderCards(result.products);
      return;
    }
    const intent = engine.parse({ query: text, profile });
    if (intent.category) lastCat = intent.category;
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
      timer = setTimeout(() => controller.abort(), 22000);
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
      const r = await fetch(serverURL + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          ...(profile.confirmed ? { profile } : {}),
          ...(lastIds.length ? { context: { lastProductIds: lastIds } } : {}),
        }),
      });
      if (!r.ok) throw Error();
      const j = await r.json();
      if (typeof j.reply !== "string") throw Error();
      let extra = "";
      if (j.structured?.type === "routine" && j.structured.data?.complete)
        extra = `\n**Routine total: ₹${j.structured.data.total}**`;
      else if (j.structured?.type === "occasion" && j.structured.data?.total)
        extra = `\n**${j.structured.data.occasion}: ₹${j.structured.data.total}**`;
      addMsg(md(j.reply + extra), "bot");
      history.push({ role: "assistant", content: j.reply.slice(0, 3000) });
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
