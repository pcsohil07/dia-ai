/* Incremental orchestration over the original DIA renderer, theme, voice and shade components. */
(function () {
  "use strict";
  const config = window.DIA_CONFIG || {},
    engine = DiaCore.createEngine(PRODUCTS),
    KEY = "diaProfileV2";
  const escape = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const md = (v) => {
    const inline = (s) =>
      escape(s)
        .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
        .replace(/\*([^*\n]+)\*/g, "<i>$1</i>");
    const lines = String(v ?? "").split(/\r?\n/);
    const out = [];
    let listType = null;
    const closeList = () => {
      if (listType) {
        out.push(`</${listType}>`);
        listType = null;
      }
    };
    for (const raw of lines) {
      const line = raw.trimEnd();
      const h = line.match(/^#{1,3}\s+(.+)$/);
      const ul = line.match(/^\s*[-*•]\s+(.+)$/);
      const ol = line.match(/^\s*\d+\.\s+(.+)$/);
      if (h) {
        closeList();
        out.push(`<div class="dia-md-h">${inline(h[1])}</div>`);
      } else if (ul) {
        if (listType !== "ul") {
          closeList();
          listType = "ul";
          out.push('<ul class="dia-md-list">');
        }
        out.push(`<li>${inline(ul[1])}</li>`);
      } else if (ol) {
        if (listType !== "ol") {
          closeList();
          listType = "ol";
          out.push('<ol class="dia-md-list">');
        }
        out.push(`<li>${inline(ol[1])}</li>`);
      } else {
        closeList();
        if (line.trim()) out.push(inline(line) + "<br>");
        else if (out.length && !String(out.at(-1)).endsWith("<br>")) out.push("<br>");
      }
    }
    closeList();
    return out.join("").replace(/(<br>)+$/, "");
  };
  let profile = DiaCore.cleanProfile(null),
    history = [],
    busy = false,
    aiReady = false,
    sttReady = false,
    started = false,
    viewingProductId = null,
    compareIds = new Set(),
    wishlistIds = new Set(),
    storePolicy = null,
    sessionLog = [],
    restoringSession = false,
    feedbackState = { likedIds: [], dislikedIds: [] };
  const FB_KEY = "diaFeedbackV1";
  const WISH_KEY = "diaWishlistV1";
  const SESS_KEY = "diaSessionChatV1";
  try {
    const savedWish = JSON.parse(localStorage.getItem(WISH_KEY) || "null");
    if (Array.isArray(savedWish)) wishlistIds = new Set(savedWish.slice(0, 50).map(String));
  } catch {}
  function saveWishlist() {
    try {
      localStorage.setItem(WISH_KEY, JSON.stringify([...wishlistIds].slice(0, 50)));
    } catch {}
    const wb = document.getElementById("wishlistButton");
    if (wb) wb.textContent = `Saved (${wishlistIds.size})`;
    document.querySelectorAll('[data-action="wishlist"]').forEach((b) => {
      const has = wishlistIds.has(String(b.dataset.id));
      b.setAttribute("aria-pressed", String(has));
      b.setAttribute("aria-label", has ? "Remove from saved" : "Save item");
      b.textContent = has ? "♥" : "♡";
    });
  }
  function saveSessionChat() {
    if (restoringSession) return;
    try {
      sessionStorage.setItem(
        SESS_KEY,
        JSON.stringify({ history: history.slice(-10), log: sessionLog.slice(-18) }),
      );
    } catch {}
  }
  function clearSessionChat() {
    history = [];
    sessionLog = [];
    try {
      sessionStorage.removeItem(SESS_KEY);
    } catch {}
  }
  try {
    const savedFb = JSON.parse(localStorage.getItem(FB_KEY) || "null");
    if (savedFb && Array.isArray(savedFb.likedIds) && Array.isArray(savedFb.dislikedIds)) {
      feedbackState = {
        likedIds: savedFb.likedIds.slice(-30).map(String),
        dislikedIds: savedFb.dislikedIds.slice(-30).map(String),
      };
    }
  } catch {}
  function recordFeedback(ids, helpful) {
    const strIds = (ids || []).map(String);
    if (helpful) {
      feedbackState.likedIds = [...new Set([...feedbackState.likedIds, ...strIds])].slice(-30);
      feedbackState.dislikedIds = feedbackState.dislikedIds.filter((id) => !strIds.includes(id));
    } else {
      feedbackState.dislikedIds = [...new Set([...feedbackState.dislikedIds, ...strIds])].slice(-30);
      feedbackState.likedIds = feedbackState.likedIds.filter((id) => !strIds.includes(id));
    }
    if (profile.confirmed) {
      try {
        localStorage.setItem(FB_KEY, JSON.stringify(feedbackState));
      } catch {}
    }
  }
  try {
    profile = DiaCore.cleanProfile(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {}
  // Old substring/photo-derived memory was never confirmed. Do not migrate guesses into facts.
  try {
    if (localStorage.getItem("diaMemory")) {
      localStorage.removeItem("diaMemory");
      window.setTimeout(
        () =>
          notice(
            "Old inferred preferences were cleared. You can choose what to save in Beauty Profile.",
          ),
        700,
      );
    }
  } catch {}
  const sessionId = window.crypto?.randomUUID?.() || null;
  function analytics() {
    try {
      return localStorage.getItem("diaAnalyticsConsent") === "true";
    } catch {
      return false;
    }
  }
  function track(name, productIds = [], feedback) {
    if (!analytics()) return;
    fetch("/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        productIds,
        surface: "standalone",
        ...(feedback ? { feedback } : {}),
        ...(sessionId ? { sessionId } : {}),
      }),
      keepalive: true,
    }).catch(() => {});
  }
  function notice(text) {
    const t = document.getElementById("toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(notice.timer);
    notice.timer = setTimeout(() => t.classList.remove("show"), 4500);
  }
  function safeImage(p) {
    if (!p.image) return null;
    try {
      const base = new URL(config.imageBaseUrl || "https://zulicosmetics.com/");
      const u = new URL(p.image, base);
      const wwwHost = base.hostname.startsWith("www.") ? base.hostname.slice(4) : "www." + base.hostname;
      return ["http:", "https:"].includes(u.protocol) &&
        (u.origin === location.origin || u.origin === base.origin || u.hostname === wwwHost)
        ? u.href
        : null;
    } catch {
      return null;
    }
  }
  function syncHeaderProfile() {
    const pill = document.getElementById("headerProfilePill");
    if (!pill) return;
    if (!profile.confirmed) {
      pill.textContent = "✦ Profile";
      pill.title = "Set skin type, undertone & budget";
      return;
    }
    const parts = [];
    if (profile.skinType) parts.push(profile.skinType[0].toUpperCase() + profile.skinType.slice(1));
    if (profile.undertone) parts.push(profile.undertone);
    if (profile.budgetPreference) parts.push("₹" + profile.budgetPreference);
    pill.textContent = "✦ " + (parts.length ? parts.join(" · ") : "Saved");
  }
  function cardHTML(p) {
    const img = safeImage(p),
      id = escape(p.id),
      mrp = typeof p.mrp === "number" && p.mrp > p.price ? p.mrp : null,
      off = mrp ? Math.round(((mrp - p.price) / mrp) * 100) : 0,
      badge = p.badge || (p.bestseller ? "Bestseller" : ""),
      shades = Array.isArray(p.shades) ? p.shades.filter((s) => s && (s.name || s.color)) : [],
      sizes = Array.isArray(p.sizes) ? p.sizes : [];
    const swatchesHTML = shades.length
      ? `<div class="swatch-bar">${shades
          .slice(0, 6)
          .map((s, idx) => {
            const hex = /^#[0-9a-f]{6}$/i.test(s.color || "") ? s.color : "#d4a58a";
            const nm = escape(s.name || "Shade " + (idx + 1));
            return `<button type="button" class="swatch-dot" data-action="swatch" data-id="${id}" data-shade="${nm}" style="background:${hex}" title="${nm}" aria-label="Preview shade ${nm}" aria-pressed="${idx === 0}"></button>`;
          })
          .join("")}<span class="swatch-label">${escape(shades[0].name || "")}${shades.length > 6 ? ` (+${shades.length - 6})` : ""}</span></div>`
      : "";
    const sizesHTML = sizes.length
      ? `<div class="size-pills">${sizes
          .slice(0, 4)
          .map((sz) => `<span class="size-pill">${escape(typeof sz === "string" ? sz : sz.size || sz.name || "")}</span>`)
          .join("")}</div>`
      : "";
    const highlights = Array.isArray(p.highlights) ? p.highlights : [];
    const highlightsHTML = highlights.length
      ? `<div class="size-pills">${highlights.map((h) => `<span class="size-pill">${escape(h)}</span>`).join("")}</div>`
      : "";
    const inWish = wishlistIds.has(String(p.id));
    return `<div class="card" data-id="${id}"><div class="thumb c-trigger" data-action="inspect" data-id="${id}">${img ? `<img class="thumb-img" src="${escape(img)}" alt="" loading="lazy">` : escape(emojiFor(p))}</div><div class="c-body">${badge ? `<span class="card-badge">${escape(badge)}</span>` : ""}<div class="c-name c-trigger" data-action="inspect" data-id="${id}">${escape(p.name)}</div><div class="c-meta"><span class="price">₹${escape(p.price)}</span>${mrp ? `<span class="mrp">₹${escape(mrp)}</span>` : ""}${off >= 5 ? `<span class="off">${off}% off</span>` : ""}<span class="chip">${escape(p.subcategory)}</span></div>${highlightsHTML}${swatchesHTML}${sizesHTML}${p.matchReasons?.length ? `<div class="match-reason">${escape(p.matchReasons.slice(0, 2).join(" · "))}</div>` : ""}${p.purpose ? `<div class="match-reason">${escape(p.purpose)}</div>` : ""}<div class="card-actions"><button type="button" class="primary-act" data-action="view" data-id="${id}">View product</button>${window.DIA_CART_ADAPTER ? `<button type="button" class="primary-act" data-action="cart" data-id="${id}">Choose & add</button>` : ""}<button type="button" data-action="compare" data-id="${id}" aria-pressed="${compareIds.has(String(p.id))}">Compare</button><button type="button" class="icon-act" data-action="wishlist" data-id="${id}" aria-label="${inWish ? "Remove from saved" : "Save item"}" aria-pressed="${inWish}">${inWish ? "♥" : "♡"}</button></div></div></div>`;
  }
  function appendFollowups(row, ps, extra = {}) {
    if (!row) return;
    if (Array.isArray(ps) && ps.length) {
      SESSION.lastProducts = ps;
      if (ps[0]?.subcategory) SESSION.lastCategory = ps[0].subcategory;
    }
    const items = [];
    if (Array.isArray(ps) && ps.length >= 2) {
      items.push({
        label: L("⚖️ Compare top 2", "⚖️ Top 2 compare"),
        fn: () => {
          compareIds = new Set([String(ps[0].id), String(ps[1].id)]);
          updateCompare();
          showComparison();
        },
      });
    }
    if (Array.isArray(ps) && ps.length >= 1) {
      items.push({
        label: L("💸 Cheaper", "💸 Sasta"),
        fn: () => send("cheaper"),
      });
    } else if (extra.suggestedMinPrice && extra.categoryLabel) {
      items.push({
        label: `Show ${extra.categoryLabel} from ₹${extra.suggestedMinPrice}`,
        fn: () => send(`${extra.categoryLabel} under ${extra.suggestedMinPrice + 50}`),
      });
    }
    if (!items.length) return;
    const wrap = document.createElement("div");
    wrap.className = "followups";
    items.forEach((it) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "followup-chip";
      btn.textContent = it.label;
      btn.onclick = it.fn;
      wrap.appendChild(btn);
    });
    row.appendChild(wrap);
  }
  function maybeAppendConsent(row, text) {
    if (!row || !text) return;
    const parsed = engine.parse({ query: text, profile: {} });
    const cand = {};
    if (parsed.skinType && parsed.skinType !== profile.skinType) cand.skinType = parsed.skinType;
    if (parsed.concerns?.length && !parsed.concerns.some((c) => profile.skinConcerns.includes(c)))
      cand.concern = parsed.concerns[0];
    if (parsed.max && parsed.max !== profile.budgetPreference) cand.budget = parsed.max;
    const parts = [];
    if (cand.skinType) parts.push(cand.skinType + " skin");
    if (cand.concern) parts.push(cand.concern);
    if (cand.budget) parts.push("₹" + cand.budget + " budget");
    if (!parts.length) return;
    const bar = document.createElement("div");
    bar.className = "consent-bar";
    bar.innerHTML = `<span>${L("Remember", "Save karein")} <b>${escape(parts.join(" · "))}</b>?</span><div class="consent-acts"><button type="button" data-c="save">✓ ${L("Remember", "Haan, save karein")}</button><button type="button" data-c="skip">${L("Just for now", "Abhi ke liye")}</button></div>`;
    bar.querySelector('[data-c="save"]').onclick = () => {
      profile = DiaCore.cleanProfile({
        ...profile,
        skinType: cand.skinType || profile.skinType,
        skinConcerns: cand.concern ? [cand.concern] : profile.skinConcerns,
        budgetPreference: cand.budget || profile.budgetPreference,
        confirmed: true,
        updatedAt: new Date().toISOString(),
      });
      try {
        localStorage.setItem(KEY, JSON.stringify(profile));
      } catch {}
      syncHeaderProfile();
      bar.textContent = L("✓ Saved to your Beauty Profile.", "✓ Beauty Profile mein save ho gaya.");
    };
    bar.querySelector('[data-c="skip"]').onclick = () => bar.remove();
    row.appendChild(bar);
  }
  function appendFeedbackBar(row, ps) {
    if (!ps?.length || !row) return;
    const target = row.querySelector(".followups") || row;
    const f = document.createElement("div");
    f.className = "feedback inline-fb";
    f.innerHTML =
      '<button type="button" aria-label="Helpful">👍</button><button type="button" aria-label="Not helpful">👎</button>';
    f.querySelectorAll("button").forEach(
      (b, i) =>
        (b.onclick = () => {
          const ids = ps.map((p) => p.id);
          recordFeedback(ids, i === 0);
          track("recommendation_feedback", ids, i ? "not_helpful" : "helpful");
          if (i === 0) {
            f.innerHTML = '<span class="fb-done">✓</span>';
          } else {
            f.innerHTML = `<button type="button" data-ref="cheaper">${L("Too pricey", "Mehenga")}</button><button type="button" data-ref="other">${L("Other", "Aur kuch")}</button>`;
            f.querySelector('[data-ref="cheaper"]').onclick = () => send("cheaper");
            f.querySelector('[data-ref="other"]').onclick = () => send("find a product");
          }
        }),
    );
    target.appendChild(f);
  }
  function showProducts(result, lastQueryText = "") {
    const ps = result.products || [];
    const parsed = lastQueryText ? engine.parse({ query: lastQueryText }) : {};
    if (parsed.category) SESSION.lastCategory = parsed.category;
    if (parsed.max) SESSION.budget = parsed.max;
    addDia(
      md(
        ps.length
          ? L(
              "Here are the best matches — tap any card for details or confirm on Zuli:",
              "Ye best matches hain — details ke liye card tap karein:",
            )
          : result.reason || "No exact match. Try a simpler name, category, or higher budget.",
      ),
      ps,
    );
    track(
      ps.length ? "recommendation_shown" : "failed_search",
      ps.map((p) => p.id),
    );
    const row = document.querySelector("#chat .row:last-child .bubble");
    appendFollowups(row, ps, {
      suggestedMinPrice: result.suggestedMinPrice,
      categoryLabel: parsed.category || SESSION.lastCategory,
    });
    appendFeedbackBar(row, ps);
    maybeAppendConsent(row, lastQueryText);
    scrollDown();
  }
  function dialog(title, body) {
    document.querySelector("#diaDialog")?.remove();
    const d = document.createElement("dialog");
    d.id = "diaDialog";
    d.setAttribute("aria-labelledby", "dialogTitle");
    d.innerHTML = `<form method="dialog"><header><h2 id="dialogTitle">${escape(title)}</h2><button type="button" class="dialog-close" aria-label="Close dialog">×</button></header>${body}<p class="dialog-error" role="alert"></p></form>`;
    document.body.append(d);
    const close = () => {
      d.close();
      d.remove();
    };
    d.querySelector(".dialog-close").onclick = close;
    d.addEventListener("click", (e) => {
      if (e.target === d) close();
    });
    d.addEventListener("close", () => d.remove());
    d.showModal();
    return d;
  }
  function openProfile() {
    const p = profile;
    const d = dialog(
      "Your beauty profile",
      `<p>Optional preferences, saved only on this device. Confirmed choices help product matching and may be sent with live AI requests. No selfies or conversations are saved.</p><label>Skin type, if known<select name="skinType"><option value="">Skip / unsure</option>${["oily", "dry", "combination", "normal", "sensitive"].map((x) => `<option ${p.skinType === x ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>Main concern<select name="concern"><option value="">Skip</option>${["acne", "dark-spots", "tan", "dullness", "hydration", "oil-control", "redness", "anti-aging", "sun-protection"].map((x) => `<option ${p.skinConcerns.includes(x) ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>Undertone (optional, for makeup shades)<select name="undertone"><option value="">Skip</option>${["warm", "cool", "neutral"].map((x) => `<option ${p.undertone === x ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>Product sensitivity preference<select name="sensitivity"><option value="">Skip</option>${["yes", "no", "unsure"].map((x) => `<option ${p.sensitivityPreference === x ? "selected" : ""}>${x}</option>`).join("")}</select></label><p class="muted">Sensitivity filtering uses catalog tags, not verified allergy or ingredient safety.</p><label>Total shopping budget (₹, optional)<input name="budget" type="number" min="1" max="1000000" step="0.01" value="${p.budgetPreference || ""}"></label><label>Language<select name="language"><option value="">Match my message</option>${[
        ["en", "English"],
        ["hi", "हिन्दी"],
        ["hinglish", "Hinglish"],
      ]
        .map(
          ([v, l]) =>
            `<option value="${v}" ${p.languagePreference === v ? "selected" : ""}>${l}</option>`,
        )
        .join(
          "",
        )}</select></label><label class="check"><input name="analytics" type="checkbox" ${analytics() ? "checked" : ""}>Share anonymous usage events (no chat text, photos or profile)</label><footer><button value="save" type="submit" class="primary">Save confirmed preferences</button><button type="button" id="forget">Forget my preferences</button><button type="button" id="skip">Skip</button></footer>`,
    );
    d.querySelector("#skip").onclick = () => d.close();
    d.querySelector("#forget").onclick = () => {
      try {
        localStorage.removeItem(KEY);
        localStorage.removeItem("diaMemory");
        localStorage.removeItem("diaAnalyticsConsent");
        localStorage.removeItem(FB_KEY);
      } catch {}
      profile = DiaCore.cleanProfile(null);
      feedbackState = { likedIds: [], dislikedIds: [] };
      syncHeaderProfile();
      clearSessionChat();
      SESSION.skinType = null;
      SESSION.lastConcern = null;
      SESSION.budget = null;
      SESSION.awaiting = null;
      d.close();
      notice("Saved preferences cleared from this device. Live conversation context was reset.");
    };
    d.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target),
        budget = f.get("budget") ? Number(f.get("budget")) : null;
      profile = DiaCore.cleanProfile({
        skinType: f.get("skinType"),
        skinConcerns: f.get("concern") ? [f.get("concern")] : [],
        sensitivityPreference: f.get("sensitivity"),
        budgetPreference: budget,
        languagePreference: f.get("language"),
        undertone: f.get("undertone") || profile.undertone,
        skinDepth: profile.skinDepth,
        confirmed: true,
        updatedAt: new Date().toISOString(),
      });
      syncHeaderProfile();
      try {
        localStorage.setItem(KEY, JSON.stringify(profile));
        localStorage.setItem("diaAnalyticsConsent", String(f.get("analytics") === "on"));
        d.close();
        notice("Confirmed preferences saved on this device.");
      } catch {
        notice(
          "Storage is unavailable. These preferences will apply only until you close this page.",
        );
        d.close();
      }
    });
  }
  function showRoutine(args = {}) {
    const r = engine.buildRoutine({ ...args, profile });
    const title =
      args.type === "makeup"
        ? "Everyday makeup"
        : args.type === "glow"
          ? "Glow + Serum skincare"
          : "Simple skincare";
    let text = r.complete ? `<b>${title} · total ₹${r.total}</b>` : "";
    if (r.complete) text += renderStructured({ type: "routine", data: r });
    text += "<br>" + escape(r.reason);
    if (r.complete)
      text +=
        "<br>Already have a suitable item? Keep it—buy only what you need. For routine changes, introduce one new product at a time; follow the label.";
    addDia(text, r.products);
    track(
      r.products.length ? "recommendation_shown" : "failed_search",
      r.products.map((p) => p.id),
    );
    return r;
  }
  function routineDialog() {
    const d = dialog(
      "Build a routine",
      `<label>Routine<select name="type"><option value="skincare">Simple AM / PM skincare (3 steps)</option><option value="glow">Glow + Serum skincare (4 steps)</option><option value="makeup">Everyday makeup (optional steps)</option></select></label><label>Total budget (₹, optional)<input name="budget" type="number" min="1" max="1000000" step="0.01" value="${profile.budgetPreference || ""}"></label><p>Uses real catalog products. Prices refer to listed variants; store confirmation required.</p><button class="primary" type="submit">Build within budget</button>`,
    );
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      d.close();
      showRoutine({
        type: f.get("type"),
        totalBudget: f.get("budget") ? Number(f.get("budget")) : undefined,
      });
    };
  }
  function showComparison() {
    if (compareIds.size < 2) return notice("Choose two or three products to compare.");
    const rows = engine.compare([...compareIds], profile);
    const fields = [
      ["brand", "Brand"],
      ["price", "Price (₹)"],
      ["packSize", "Pack size"],
      ["finish", "Verified finish"],
      ["intendedUse", "Intended use"],
      ["ingredients", "Verified ingredients"],
      ["skinType", "Catalog skin tags"],
      ["concern", "Catalog concern tags"],
    ];
    let html =
      '<div class="comparison" tabindex="0" aria-label="Product comparison"><table><caption>Catalog comparison · missing information is not guessed</caption><thead><tr><th scope="col">Attribute</th>' +
      rows.map((p) => `<th scope="col">${escape(p.name)}</th>`).join("") +
      "</tr></thead><tbody>";
    for (const [key, label] of fields)
      html +=
        `<tr><th scope="row">${label}</th>` +
        rows
          .map(
            (p) =>
              `<td>${escape(Array.isArray(p[key]) ? p[key].join(", ") || "Unavailable" : (p[key] ?? "Unavailable"))}</td>`,
          )
          .join("") +
        "</tr>";
    html +=
      '<tr><th scope="row">Available catalog variants</th>' +
      rows
        .map(
          (p) =>
            `<td>${escape([...p.shades, ...p.sizes].map((v) => (typeof v === "string" ? v : v.name || v.size || "Unnamed")).join(", ") || "Unavailable")}</td>`,
        )
        .join("") +
      "</tr></tbody></table></div><p>No product is universally best. Use catalog preference tags as discovery hints; confirm ingredients, variants and suitability with the store.</p>";
    if (profile.confirmed) {
      for (const p of rows) {
        const matches = [];
        if (profile.skinType && p.skinType.includes(profile.skinType))
          matches.push("catalog skin-type tag");
        if (profile.skinConcerns.some((c) => p.concern.includes(c)))
          matches.push("catalog concern tag");
        if (profile.budgetPreference && p.price <= profile.budgetPreference)
          matches.push("within your saved budget");
        if (matches.length)
          html +=
            "<p><b>" +
            escape(p.name) +
            "</b>: " +
            escape(matches.join(", ")) +
            ". These are preference signals, not verified allergy or treatment claims.</p>";
      }
    }
    addDia(html);
    compareIds.clear();
    updateCompare();
  }
  function updateCompare() {
    document.getElementById("compareSelected").textContent =
      "Compare selected (" + compareIds.size + ")";
    document
      .querySelectorAll('[data-action="compare"]')
      .forEach((b) => b.setAttribute("aria-pressed", String(compareIds.has(b.dataset.id))));
    const bar = document.getElementById("compareBar"),
      txt = document.getElementById("compareBarText"),
      go = document.getElementById("compareGoBtn");
    if (bar && txt && go) {
      if (compareIds.size > 0) {
        bar.classList.add("show");
        txt.textContent =
          compareIds.size === 1
            ? "1 product selected · pick 1 more to compare"
            : `${compareIds.size} products selected for comparison`;
        go.disabled = compareIds.size < 2;
      } else {
        bar.classList.remove("show");
      }
    }
  }
  function renderStructured(st) {
    if (!st || !st.type || !st.data) return "";
    if (st.type === "routine" && st.data.complete && Array.isArray(st.data.steps)) {
      const shareLines = [`ZULI Routine (Total ₹${st.data.total})`];
      const stepsHtml = st.data.steps
        .map((s, i) => {
          const prod = (st.data.products || []).find((p) => String(p.id) === String(s.productId));
          shareLines.push(
            `${i + 1}. ${s.label} (${s.timing}): ${prod ? `${prod.name} - ₹${prod.price}` : s.purpose}`,
          );
          return `<div class="routine-step" data-timing="${escape(s.timing)}"><span class="step-num">${i + 1}</span><div class="step-body"><b>${escape(s.label)}</b><span class="step-timing">${escape(s.timing)}</span><br>${prod ? `${escape(prod.name)} · <b>₹${escape(prod.price)}</b>` : escape(s.purpose)}<div class="step-tip" hidden>${escape(s.purpose)}</div></div></div>`;
        })
        .join("");
      const copyPayload = escape(shareLines.join("\n"));
      return `<div class="structured-card"><div class="structured-hd"><span>Curated Routine</span><span>Total ₹${escape(st.data.total)}</span></div><div class="routine-controls"><button type="button" class="r-tab active" data-action="routine-tab" data-mode="all">All</button><button type="button" class="r-tab" data-action="routine-tab" data-mode="AM">AM</button><button type="button" class="r-tab" data-action="routine-tab" data-mode="PM">PM</button><button type="button" class="r-tab" data-action="layer-tips">💡 Tips</button><button type="button" class="r-tab" data-action="copy-routine" data-copy="${copyPayload}" aria-label="Copy routine">📋</button><button type="button" class="r-tab" data-action="wa-share" data-share="${copyPayload}" aria-label="Share on WhatsApp">📲</button></div>${stepsHtml}</div>`;
    }
    if (st.type === "occasion" && Array.isArray(st.data.products) && st.data.products.length) {
      const lines = [`ZULI ${st.data.occasion || "Occasion Edit"} (Bundle ₹${st.data.total})`].concat(
        st.data.products.map((p, i) => `${i + 1}. ${p.name} - ₹${p.price}`),
      );
      const copyPayload = escape(lines.join("\n"));
      return `<div class="structured-card"><div class="structured-hd"><span>${escape(st.data.occasion || "Occasion Edit")}</span><span>Bundle ₹${escape(st.data.total)}</span></div><div style="font-size:13px;margin-bottom:8px">${escape(st.data.reason || "")}</div><div class="routine-controls"><button type="button" class="r-tab" data-action="copy-routine" data-copy="${copyPayload}" aria-label="Copy edit">📋 Copy</button><button type="button" class="r-tab" data-action="wa-share" data-share="${copyPayload}" aria-label="Share on WhatsApp">📲 Share</button></div></div>`;
    }
    if (st.type === "look" && st.data.baseProduct && Array.isArray(st.data.products)) {
      return `<div class="structured-card"><div class="structured-hd"><span>Complete the Look</span><span>Total ₹${escape(st.data.total)}</span></div><div style="font-size:13px">Base: <b>${escape(st.data.baseProduct.name)}</b> (₹${escape(st.data.baseProduct.price)})</div></div>`;
    }
    if (st.type === "shades" && Array.isArray(st.data.products) && st.data.products.length) {
      return `<div class="structured-card"><div class="structured-hd"><span>Shade Match · ${escape(st.data.undertone || "")}</span><span>${escape(st.data.depth || "")}</span></div><div style="font-size:13px">${escape(st.data.reason || "")}</div></div>`;
    }
    if (st.type === "comparison" && Array.isArray(st.data) && st.data.length >= 2) {
      const rows = st.data;
      const fields = [
        ["brand", "Brand"],
        ["price", "Price (₹)"],
        ["packSize", "Pack size"],
        ["finish", "Verified finish"],
        ["intendedUse", "Intended use"],
        ["ingredients", "Verified ingredients"],
        ["skinType", "Catalog skin tags"],
        ["concern", "Catalog concern tags"],
      ];
      return (
        '<div class="comparison" tabindex="0"><table><thead><tr><th>Attribute</th>' +
        rows.map((p) => `<th>${escape(p.name)}</th>`).join("") +
        "</tr></thead><tbody>" +
        fields
          .map(
            ([k, l]) =>
              `<tr><th>${l}</th>` +
              rows
                .map(
                  (p) =>
                    `<td>${escape(Array.isArray(p[k]) ? p[k].join(", ") || "Unavailable" : (p[k] ?? "Unavailable"))}</td>`,
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "<tr><th>Variants</th>" +
        rows
          .map(
            (p) =>
              `<td>${escape([...(p.shades || []), ...(p.sizes || [])].map((v) => (typeof v === "string" ? v : v.name || v.size || "Unnamed")).join(", ") || "Unavailable")}</td>`,
          )
          .join("") +
        "</tr></tbody></table></div>"
      );
    }
    return "";
  }
  function productSheet(p) {
    viewingProductId = String(p.id);
    const shades = Array.isArray(p.shades) ? p.shades : [],
      sizes = Array.isArray(p.sizes) ? p.sizes : [],
      mrp = typeof p.mrp === "number" && p.mrp > p.price ? p.mrp : null;
    const d = dialog(
      p.name,
      `<p><b>₹${escape(p.price)}</b>${mrp ? ` <s class="mrp">₹${escape(mrp)}</s>` : ""} · ${escape(p.subcategory)}</p>${p.desc ? `<p>${escape(p.desc)}</p>` : ""}${shades.length ? `<div class="muted">Available shades (${shades.length})</div><div class="sheet-shades">${shades.slice(0, 16).map((s) => `<span class="sheet-shade"><i style="background:${escape(/^#[0-9a-f]{6}$/i.test(s.color || "") ? s.color : "#d4a58a")}"></i>${escape(s.name || "")}</span>`).join("")}</div>` : ""}${sizes.length ? `<p class="muted">Sizes: ${escape(sizes.map((s) => (typeof s === "string" ? s : s.size || s.name || "")).join(", "))}</p>` : ""}<p class="muted">Catalog snapshot; confirm final stock, ingredients &amp; price on store.</p><footer><button type="button" class="primary" id="sheetView">View on Zuli</button>${window.DIA_CART_ADAPTER ? '<button type="button" id="sheetCart">Choose &amp; add</button>' : ""}<button type="button" id="sheetSave">${wishlistIds.has(String(p.id)) ? "♥ Saved" : "♡ Save"}</button><button type="button" id="sheetLook">Complete look</button><button type="button" id="sheetAlt">Cheaper options</button><button type="button" id="sheetCompare">${compareIds.has(String(p.id)) ? "Remove compare" : "Add to compare"}</button></footer>`,
    );
    d.querySelector("#sheetAlt").onclick = () => {
      d.close();
      const altRes = engine.searchDetailed({
        query: "cheapest " + p.subcategory,
        category: p.subcategory,
        maxPrice: Math.max(0, p.price - 0.01),
        profile,
        limit: 3,
      });
      if (!altRes.products.length) {
        addDia(
          `<b>${escape(p.name)}</b> (₹${escape(p.price)}) is already the most affordable ${escape(p.subcategory)} in Zuli’s catalog.`,
        );
      } else {
        showProducts(altRes);
      }
    };
    d.querySelector("#sheetSave").onclick = () => {
      const id = String(p.id);
      if (wishlistIds.has(id)) wishlistIds.delete(id);
      else wishlistIds.add(id);
      saveWishlist();
      d.querySelector("#sheetSave").textContent = wishlistIds.has(id) ? "♥ Saved" : "♡ Save";
    };
    d.querySelector("#sheetView").onclick = () => {
      try {
        window.open(DiaShopping.productUrl(p, config), "_blank", "noopener,noreferrer");
        track("product_clicked", [p.id]);
      } catch {
        notice("The product link is not configured. Please visit the ZULI store.");
      }
    };
    const sc = d.querySelector("#sheetCart");
    if (sc) sc.onclick = () => { d.close(); cartDialog(p); };
    d.querySelector("#sheetLook").onclick = () => { d.close(); lookDialog(p); };
    d.querySelector("#sheetCompare").onclick = () => {
      const id = String(p.id);
      if (compareIds.has(id)) compareIds.delete(id);
      else if (compareIds.size < 3) compareIds.add(id);
      else return notice("Compare up to three products.");
      updateCompare();
      d.close();
    };
  }
  function lookDialog(p) {
    const preBudget =
      profile.budgetPreference && profile.budgetPreference >= p.price ? profile.budgetPreference : "";
    const d = dialog(
      "Complete the look",
      `<p>${escape(p.name)} · base catalog price ₹${escape(p.price)}</p><label>Total budget INCLUDING this item (₹, optional)<input name="budget" type="number" min="1" max="1000000" step="0.01" placeholder="e.g. ${escape(Math.round(p.price + 500))}" value="${preBudget}"></label><button class="primary" type="submit">Find complementary items</button>`,
    );
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target),
        r = engine.completeTheLook({
          productId: p.id,
          totalBudget: f.get("budget") ? Number(f.get("budget")) : undefined,
          profile,
        });
      d.close();
      addDia(`<b>Total including base: ₹${r.total}</b><br>${escape(r.reason)}`, r.products);
      track(
        r.products.length ? "recommendation_shown" : "failed_search",
        r.products.map((x) => x.id),
      );
    };
  }
  function cartDialog(p) {
    if (!window.DIA_CART_ADAPTER)
      return notice("Open the product on the store to select variants and add to its cart.");
    const fields = Object.entries({ shade: p.shades || [], size: p.sizes || [] })
      .filter(([, v]) => v.length)
      .map(
        ([key, vs]) =>
          `<label>Select ${key}<select name="${key}" required><option value="">Choose ${key}</option>${vs
            .map((v) => {
              const name = typeof v === "string" ? v : v.name || v.size || v.id;
              return `<option value="${escape(name)}">${escape(name)}${v.price ? " · catalog ₹" + escape(v.price) : ""}</option>`;
            })
            .join("")}</select></label>`,
      )
      .join("");
    const d = dialog(
      "Add through the store",
      `<p>${escape(p.name)}</p>${fields}<label>Quantity<input type="number" name="quantity" min="1" max="10" value="1" required></label><p>The connected store must confirm current price and availability. No payment is processed here.</p><button class="primary" type="submit">Confirm with store & add</button>`,
    );
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target),
        b = d.querySelector('[type="submit"]');
      b.disabled = true;
      try {
        await DiaShopping.add(
          window.DIA_CART_ADAPTER,
          p,
          {
            ...(f.get("shade") ? { shade: f.get("shade") } : {}),
            ...(f.get("size") ? { size: f.get("size") } : {}),
          },
          Number(f.get("quantity")),
        );
        d.close();
        notice("Store confirmed the cart update.");
        track("add_to_cart", [p.id]);
      } catch (err) {
        d.querySelector(".dialog-error").textContent = err.message;
      } finally {
        b.disabled = false;
      }
    };
  }
  function respondLocal(text) {
    const q = text.toLowerCase().trim();
    SESSION.lang =
      profile.confirmed && profile.languagePreference
        ? profile.languagePreference === "en"
          ? "en"
          : "hi"
        : detectLang(q);
    if (/breath|swelling|severe reaction|saans/.test(q)) {
      addDia(
        md(
          L(
            "For trouble breathing, facial swelling or a severe reaction, seek urgent medical care. Do not apply new products.",
            "Saans lene mein dikkat, chehre ki swelling ya severe reaction ho toh urgent medical help lein. Naye products na lagayein.",
          ),
        ),
      );
      return;
    }
    if (/(cod|cash on delivery|shipping|delivery|return|exchange|refund|track|whatsapp|support)/.test(q)) {
      if (storePolicy && storePolicy.configured) {
        const lines = [];
        if (storePolicy.codAvailable !== null)
          lines.push(`• **COD:** ${storePolicy.codAvailable ? "Available" : "Not available"}`);
        if (storePolicy.shippingFee != null)
          lines.push(
            `• **Shipping:** ${storePolicy.shippingFee}${storePolicy.freeShippingAbove ? ` (Free above ₹${storePolicy.freeShippingAbove})` : ""}`,
          );
        if (storePolicy.deliveryEta) lines.push(`• **Delivery:** ${storePolicy.deliveryEta}`);
        if (storePolicy.returnPolicy) lines.push(`• **Returns:** ${storePolicy.returnPolicy}`);
        if (storePolicy.whatsappSupport) lines.push(`• **WhatsApp:** ${storePolicy.whatsappSupport}`);
        if (storePolicy.supportEmail) lines.push(`• **Email:** ${storePolicy.supportEmail}`);
        if (storePolicy.orderTrackingUrl) lines.push(`• **Track order:** ${storePolicy.orderTrackingUrl}`);
        if (storePolicy.notes) lines.push(`• ${storePolicy.notes}`);
        addDia(md(lines.join("\n")));
      } else {
        addDia(
          L(
            "Store shipping, COD, return, and order-tracking rules are confirmed on Zuli's checkout or support page.",
            "COD, shipping charges, delivery time aur return rules aap Zuli ke checkout ya support page par confirm kar sakte hain.",
          ),
        );
      }
      return;
    }
    if (/^(find a product|products?)$/.test(q)) {
      addDia("Tell me a category, product name, or budget—for example, “lipstick under ₹300”.");
      return;
    }
    if (/^(help with a beauty concern)$/.test(q)) {
      addDia(
        "Tell me your concern in English, Hindi, or Hinglish. I can share general cosmetic guidance—not a diagnosis.",
      );
      return;
    }
    if (/^(skin quiz|quiz|help me choose)$/.test(q)) {
      startBeautyQuiz();
      return;
    }
    if (/skin type|analyse my skin|analyze my skin|selfie|skin scan/.test(q)) {
      openProfile();
      return;
    }
    if (/(compare|inme se best|which is best|kaunsa best)/.test(q) && SESSION.lastProducts?.length >= 2) {
      compareIds = new Set(SESSION.lastProducts.slice(0, 3).map((p) => String(p.id)));
      updateCompare();
      showComparison();
      return;
    }
    if (/^(cheaper|sasta|isse sasta|lower cost|low budget)/.test(q) && (SESSION.lastCategory || SESSION.lastConcern)) {
      const prevMin = SESSION.lastProducts?.length
        ? Math.min(...SESSION.lastProducts.map((p) => Number(p.price) || 999))
        : SESSION.budget || 400;
      const cap = Math.max(60, Math.round(prevMin - 1));
      const res = engine.searchDetailed({
        query: "cheapest " + (SESSION.lastCategory || SESSION.lastConcern),
        category: SESSION.lastCategory || undefined,
        concern: SESSION.lastConcern || undefined,
        maxPrice: cap,
        profile,
        limit: 3,
      });
      showProducts(res, text);
      return;
    }
    if (/wedding|bridal|shaadi|shadi|haldi|mehndi|festive|party glam|gift set|gifting/.test(q)) {
      const intent = engine.parse({ query: text });
      const occ = engine.curateOccasion({
        occasion: text,
        totalBudget: intent.max ?? (profile.confirmed ? profile.budgetPreference : undefined),
        profile,
      });
      addDia(
        `<b>${escape(occ.occasion)}</b> · ₹${escape(occ.total)}<br>${escape(occ.reason)}`,
        occ.products,
      );
      track(occ.products.length ? "recommendation_shown" : "failed_search", occ.products.map((p) => p.id));
      return;
    }
    if (/routine|regimen|regime/.test(q)) {
      if (q === "build a routine") return routineDialog();
      const intent = engine.parse({ query: text });
      return showRoutine({
        type: /makeup/.test(q) ? "makeup" : /serum|glow/.test(q) ? "glow" : "skincare",
        totalBudget: intent.max ?? profile.budgetPreference,
      });
    }
    if (/^(hi|hey|hello|namaste|yo)\b/.test(q)) {
      addDia(
        L(
          "Hi! I’m <b>Dia</b>. Tell me your skin concern, product, or budget — I’ll keep it simple.",
          "Hi! Main <b>Dia</b> hoon. Skin concern, product ya budget batao — simple & clear help dungi.",
        ),
        null,
        {
          options: [
            { label: L("Oily skin tips", "Oily skin tips"), action: () => send("oily skin") },
            { label: L("Build a skincare routine", "Skincare routine"), action: () => send("skincare routine under 800") },
            { label: L("Match my lipstick shade", "Lipstick shade match"), action: () => send("which lipstick shade suits warm skin") },
          ],
        },
      );
      return;
    }
    if (/how to use|how to apply|kaise lagau|kaise use/.test(q)) {
      const topic = q.includes("sunscreen") || q.includes("serum") ? q : (SESSION.lastCategory || q).toLowerCase();
      addDia(howTo(topic));
      return;
    }
    const concern = detectConcern(q),
      intent = engine.parse({ query: text });
    if (
      intent.undertone ||
      /shade match|undertone|which.*shade|konsi shade|kaunsi shade|wheatish|dusky/.test(q)
    ) {
      const sh = engine.matchShades({
        undertone: intent.undertone || (profile.confirmed && profile.undertone) || "warm",
        depth: intent.depth || (profile.confirmed && profile.skinDepth) || "medium",
        category: intent.category || undefined,
        maxPrice: intent.max ?? (profile.confirmed ? profile.budgetPreference : undefined),
        limit: 4,
      });
      if (sh.products.length) {
        if (intent.category) SESSION.lastCategory = intent.category;
        addDia(renderStructured({ type: "shades", data: sh }), sh.products);
        const row = document.querySelector("#chat .row:last-child .bubble");
        appendFeedbackBar(row, sh.products);
        appendFollowups(row, sh.products, { categoryLabel: intent.category || SESSION.lastCategory });
        track("recommendation_shown", sh.products.map((p) => p.id));
        return;
      }
    }
    if (!intent.category && intent.max && (SESSION.lastCategory || SESSION.lastConcern) && /^(under|below|within|\d+)/.test(q)) {
      const res = engine.searchDetailed({
        query: (SESSION.lastCategory || SESSION.lastConcern) + " under " + intent.max,
        category: SESSION.lastCategory || undefined,
        concern: SESSION.lastConcern || undefined,
        maxPrice: intent.max,
        profile,
        limit: 3,
      });
      showProducts(res, text);
      return;
    }
    if (SESSION.awaiting === "concern_detail") {
      const previous = SESSION.lastConcern;
      SESSION.awaiting = null;
      if (/^(yes|haan|haa|yeah|yup|जी|हाँ|हां|यस)/.test(q) && SESSION.pendingQ === "acne") {
        showProducts(
          engine.searchDetailed({
            query: "facewash",
            category: "Facewash",
            concern: "acne",
            profile,
            maxPrice: profile.budgetPreference,
          }),
          text,
        );
        return;
      }
      if (/^(no|nahi|nah|nope|नहीं|ना)/.test(q) && previous) {
        showProducts(
          engine.searchDetailed({
            query: "facewash",
            category: "Facewash",
            concern:
              {
                oily: "oil-control",
                dry: "hydration",
                pigment: "dark-spots",
                dull: "dullness",
                aging: "anti-aging",
              }[previous] || previous,
            profile,
            maxPrice: profile.budgetPreference,
          }),
          text,
        );
        return;
      }
    }
    if (/^(?:thanks|thank you|thx|ok|okay|theek hai|thik hai|धन्यवाद|शुक्रिया|ठीक है)[\s!?.।]*$/i.test(q)) {
      addDia(
        L(
          "Happy to help! Tell me anytime if you need another product, shade match, or routine.",
          "Khushi hui help karke! Jab bhi koi aur product, shade match ya routine chahiye ho, batao.",
        ),
      );
      return;
    }
    if (/^(?:yes|haan|haa|yeah|yup|sure|ji|हाँ|हां|जी|यस)(?:\s+(?:yes|haan|haa|ji|हाँ|हां|जी|यस))*[\s!?.।]*$/i.test(q)) {
      if (SESSION.lastCategory) {
        addDia(
          L(
            `Sure! How should we continue with <b>${escape(SESSION.lastCategory)}</b>?`,
            `Zaroor! <b>${escape(SESSION.lastCategory)}</b> mein aage kya dikhau?`,
          ),
          null,
          {
            options: [
              { label: L("More options", "Aur options dikhao"), action: () => send(SESSION.lastCategory) },
              { label: L("Cheaper options", "Isse sasta dikhao"), action: () => send("cheaper") },
              { label: L("Build a routine", "Routine banao"), action: () => send("build a routine") },
            ],
          },
        );
      } else {
        addDia(
          L(
            "Tell me what you're looking for—like a <b>facewash under ₹200</b>, <b>lipstick shade</b>, or <b>skincare routine</b>.",
            "Batao kya dekhna hai—jaise <b>facewash under ₹200</b>, <b>lipstick shade</b>, ya <b>skincare routine</b>.",
          ),
        );
      }
      return;
    }
    if (concern && !intent.category && !isDirectAsk(q, intent.max)) return helpFirst(concern);
    const result = engine.searchDetailed({
      query: text,
      profile,
      maxPrice: intent.max ?? (profile.confirmed ? profile.budgetPreference : null),
      boostIds: feedbackState.likedIds,
      excludeIds: feedbackState.dislikedIds,
      limit: 3,
    });
    showProducts(result, text);
  }
  function startBeautyQuiz() {
    const state = { skinType: null, concern: null, budget: null };
    const step3 = () => {
      addDia(
        L("<b>Step 3/3 · Budget?</b> Pick your total routine comfort zone:", "<b>Step 3/3 · Budget?</b> Routine ka budget choose karein:"),
        null,
        {
          options: [
            { label: "Under ₹500", action: () => finish(500) },
            { label: "Under ₹1000", action: () => finish(1000) },
            { label: "Under ₹1500", action: () => finish(1500) },
            { label: "Any budget", action: () => finish(null) },
          ],
        },
      );
    };
    const finish = (budget) => {
      state.budget = budget;
      addUser(budget ? `Under ₹${budget}` : "Any budget");
      const tempProfile = DiaCore.cleanProfile({
        ...profile,
        skinType: state.skinType,
        skinConcerns: state.concern ? [state.concern] : [],
        budgetPreference: budget,
        confirmed: true,
      });
      const r = engine.buildRoutine({
        type: budget && budget >= 1000 ? "glow" : "skincare",
        totalBudget: budget || undefined,
        profile: tempProfile,
      });
      let msg = r.complete
        ? `<b>Your ${escape(state.skinType)} skin routine · total ₹${r.total}</b>` +
          renderStructured({ type: "routine", data: r })
        : escape(r.reason);
      addDia(msg, r.products);
      const row = document.querySelector("#chat .row:last-child .bubble");
      if (row) {
        const bar = document.createElement("div");
        bar.className = "consent-bar";
        bar.innerHTML = `<span>${L("Save quiz choices to your profile?", "Quiz result profile mein save karein?")}</span><div class="consent-acts"><button type="button" data-q="save">✓ ${L("Save profile", "Save karein")}</button><button type="button" data-q="skip">${L("Skip", "Skip")}</button></div>`;
        bar.querySelector('[data-q="save"]').onclick = () => {
          profile = DiaCore.cleanProfile({
            ...profile,
            skinType: state.skinType,
            skinConcerns: state.concern ? [state.concern] : [],
            budgetPreference: budget,
            confirmed: true,
            updatedAt: new Date().toISOString(),
          });
          try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch {}
          syncHeaderProfile();
          bar.textContent = L("✓ Saved to your Beauty Profile.", "✓ Beauty Profile mein save ho gaya.");
        };
        bar.querySelector('[data-q="skip"]').onclick = () => bar.remove();
        row.appendChild(bar);
        appendFollowups(row, r.products);
      }
    };
    const step2 = () => {
      addDia(
        L("<b>Step 2/3 · Main skin goal?</b>", "<b>Step 2/3 · Main concern kya hai?</b>"),
        null,
        {
          options: [
            ["Acne & pores", "acne"],
            ["Dark spots & tan", "dark-spots"],
            ["Glow & dullness", "brightening"],
            ["Oil control", "oil-control"],
            ["Hydration", "hydration"],
          ].map(([label, val]) => ({
            label,
            action: () => {
              state.concern = val;
              addUser(label);
              step3();
            },
          })),
        },
      );
    };
    addDia(
      L("<b>Step 1/3 · What’s your skin type?</b> Tap one:", "<b>Step 1/3 · Aapki skin type kya hai?</b> Tap karein:"),
      null,
      {
        options: [
          ["✨ Oily", "oily"],
          ["💧 Dry", "dry"],
          ["⚖️ Combination", "combination"],
          ["🌸 Sensitive", "sensitive"],
          ["😊 Normal", "normal"],
        ].map(([label, val]) => ({
          label,
          action: () => {
            state.skinType = val;
            addUser(label);
            step2();
          },
        })),
      },
    );
  }
  async function respond(text) {
    const q = text.toLowerCase().trim();
    SESSION.lang =
      profile.confirmed && profile.languagePreference
        ? profile.languagePreference === "en"
          ? "en"
          : "hi"
        : detectLang(q);
    if (
      !aiReady ||
      /^(find a product|help with a beauty concern|build a routine|analyze my skin|analyse my skin)$/.test(
        q,
      )
    )
      return respondLocal(text);
    const t = typing(),
      controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    busy = true;
    input.disabled = true;
    sendBtn.disabled = true;
    document.getElementById("chat").setAttribute("aria-busy", "true");
    history.push({ role: "user", content: text });
    history = history.slice(-10);
    while (history.reduce((n, m) => n + m.content.length, 0) > 14000) history.shift();
    let streamRow = null;
    try {
      const ctx = {};
      if (viewingProductId) ctx.viewingProductId = viewingProductId;
      if (compareIds.size) ctx.comparedIds = [...compareIds].slice(0, 3);
      if (SESSION.lastProducts?.length)
        ctx.lastProductIds = SESSION.lastProducts.slice(0, 5).map((p) => String(p.id));
      const r = await fetch("/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          ...(profile.confirmed ? { profile: engine.profileForQuery(text, profile) } : {}),
          ...(Object.keys(ctx).length ? { context: ctx } : {}),
        }),
      });
      if (!r.ok) throw Error();
      const ctype = (r.headers.get("content-type") || "").toLowerCase();
      let body;
      if (ctype.includes("text/event-stream") && r.body) {
        t.remove();
        document.dispatchEvent(new CustomEvent("diaStreamStart"));
        streamRow = el(
          '<div class="row dia" data-streaming="1"><div class="mini" aria-hidden="true">D</div><div class="bubble"><div class="stream-status">Dia is thinking…</div><div class="stream-text"></div></div></div>',
        );
        chat.appendChild(streamRow);
        const statusEl = streamRow.querySelector(".stream-status");
        const textEl = streamRow.querySelector(".stream-text");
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
            if (ev === "status" && statusEl) statusEl.textContent = data.text || "Thinking…";
            else if (ev === "delta" && textEl) {
              if (statusEl) statusEl.style.display = "none";
              accText += data.text || "";
              textEl.innerHTML = md(accText);
              document.dispatchEvent(new CustomEvent("diaStreamDelta", { detail: { text: accText } }));
              scrollDown();
            } else if (ev === "done") donePayload = data;
            else if (ev === "error") throw Error(data.error || "Stream error");
          }
        }
        body = donePayload || { reply: accText, products: [] };
      } else {
        body = await r.json();
      }
      const reply = String(body.reply || "").slice(0, 16000);
      if (!reply.trim()) throw Error();
      if (t.parentNode) t.remove();
      history.push({ role: "assistant", content: reply.slice(0, 3000) });
      const ps = (Array.isArray(body.products) ? body.products : []).filter((p) =>
        PRODUCTS.some((x) => String(x.id) === String(p.id)),
      );
      const html = md(reply) + renderStructured(body.structured);
      if (streamRow) {
        delete streamRow.dataset.streaming;
        const bubble = streamRow.querySelector(".bubble");
        bubble.innerHTML = html;
        if (ps.length) {
          const wrap = el('<div class="cards"></div>');
          ps.forEach((p) => wrap.appendChild(el(cardHTML(p))));
          bubble.appendChild(wrap);
        }
        appendFollowups(bubble, ps);
        appendFeedbackBar(bubble, ps);
        maybeAppendConsent(bubble, text);
        sessionLog.push({ who: "dia", html, productIds: ps.map((p) => p.id) });
        saveSessionChat();
        scrollDown();
        document.dispatchEvent(
          new CustomEvent("diaReplyReady", {
            detail: { html: bubble.innerHTML, text: reply, streamed: true },
          }),
        );
      } else {
        addDia(html, ps);
        const bubble = document.querySelector("#chat .row:last-child .bubble");
        appendFollowups(bubble, ps);
        appendFeedbackBar(bubble, ps);
        maybeAppendConsent(bubble, text);
      }
      if (ps.length)
        track(
          "recommendation_shown",
          ps.slice(0, 8).map((p) => p.id),
        );
    } catch {
      if (t.parentNode) t.remove();
      if (streamRow) streamRow.remove();
      history.pop();
      addDia(
        "Live conversation is unavailable right now. I’ll use the catalog guide for this request.",
      );
      respondLocal(text);
    } finally {
      clearTimeout(timeout);
      busy = false;
      input.disabled = false;
      sendBtn.disabled = false;
      document.getElementById("chat").setAttribute("aria-busy", "false");
      input.focus();
    }
  }
  window.DiaApp = {
    engine,
    sttReady: () => sttReady,
    profile: () => ({
      ...profile,
      skinConcerns: [...profile.skinConcerns],
      preferredBrands: [...profile.preferredBrands],
    }),
    setShadeProfile: (undertone, skinDepth) => {
      profile = DiaCore.cleanProfile({
        ...profile,
        undertone,
        skinDepth,
        confirmed: true,
        updatedAt: new Date().toISOString(),
      });
      try {
        localStorage.setItem(KEY, JSON.stringify(profile));
      } catch {}
      syncHeaderProfile();
    },
    escape,
    md,
    cardHTML,
    notice,
    openProfile,
    showRoutine,
    respondLocal,
  };
  const origAddUser = addUser;
  addUser = function (text) {
    origAddUser(text);
    if (!restoringSession) {
      sessionLog.push({ who: "user", text: String(text || "") });
      saveSessionChat();
    }
  };
  const origAddDia = addDia;
  let restoredOnLoad = false;
  addDia = function (html, products, opts) {
    if (
      restoredOnLoad &&
      !restoringSession &&
      String(html || "").includes("Tell me what you’re looking for")
    ) {
      restoredOnLoad = false;
      return;
    }
    origAddDia(html, products, opts);
    if (!restoringSession && !opts?.options) {
      sessionLog.push({
        who: "dia",
        html: String(html || ""),
        productIds: Array.isArray(products) ? products.map((p) => p.id) : [],
      });
      saveSessionChat();
    }
  };
  function openWishlist() {
    const saved = [...wishlistIds]
      .map((id) => PRODUCTS.find((p) => String(p.id) === id))
      .filter(Boolean);
    const body = saved.length
      ? `<div class="wishlist-list">${saved
          .map(
            (p) =>
              `<div class="wish-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.1)"><div><b>${escape(p.name)}</b><div class="muted">₹${escape(p.price)} · ${escape(p.subcategory)}</div></div><div style="display:flex;gap:6px;flex:none"><button type="button" data-wview="${escape(p.id)}">View</button><button type="button" data-wdel="${escape(p.id)}">Remove</button></div></div>`,
          )
          .join("")}</div><footer><button type="button" id="wishClear">Clear saved</button><button type="button" class="primary" id="wishClose">Done</button></footer>`
      : `<p class="muted">No saved items yet. Tap <b>♡ Save</b> on any product card to bookmark it here.</p><footer><button type="button" class="primary" id="wishClose">Close</button></footer>`;
    const d = dialog(`Saved items (${saved.length})`, body);
    d.querySelector("#wishClose").onclick = () => d.close();
    const wc = d.querySelector("#wishClear");
    if (wc)
      wc.onclick = () => {
        wishlistIds.clear();
        saveWishlist();
        d.close();
        notice("Saved items cleared.");
      };
    d.querySelectorAll("[data-wview]").forEach((b) => {
      b.onclick = () => {
        const prod = PRODUCTS.find((p) => String(p.id) === b.dataset.wview);
        if (prod) {
          d.close();
          productSheet(prod);
        }
      };
    });
    d.querySelectorAll("[data-wdel]").forEach((b) => {
      b.onclick = () => {
        wishlistIds.delete(String(b.dataset.wdel));
        saveWishlist();
        d.close();
        openWishlist();
      };
    });
  }
  // Retain original send/voice integration, but prevent concurrent turns and oversized messages.
  send = function (text) {
    const v = String(text || input.value).trim();
    if (!v || busy) return;
    if (v.length > 3000) return notice("Please shorten your message to 3,000 characters.");
    if (!started) {
      track("chat_started");
      started = true;
    }
    addUser(v);
    input.value = "";
    respond(v);
  };
  RESPOND = respond;
  chat.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    if (b.dataset.action === "routine-tab") {
      const card = b.closest(".structured-card"),
        mode = b.dataset.mode;
      if (card) {
        card.querySelectorAll("[data-action='routine-tab']").forEach((x) => x.classList.toggle("active", x === b));
        card.querySelectorAll(".routine-step").forEach((st) => {
          const tm = st.dataset.timing || "";
          st.style.display = mode === "all" || tm.includes(mode) ? "flex" : "none";
        });
      }
      return;
    }
    if (b.dataset.action === "layer-tips") {
      const card = b.closest(".structured-card");
      if (card) {
        const tips = card.querySelectorAll(".step-tip");
        const show = tips[0]?.hidden;
        tips.forEach((t) => (t.hidden = !show));
        b.classList.toggle("active", !!show);
      }
      return;
    }
    if (b.dataset.action === "copy-routine") {
      const txt = b.dataset.copy || "";
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(txt).then(
          () => notice("Copied! Ready to paste & share."),
          () => notice("Copy unavailable on this browser."),
        );
      } else notice("Copy unavailable on this browser.");
      return;
    }
    if (b.dataset.action === "wa-share") {
      const txt = b.dataset.share || "";
      if (txt) {
        const url = "https://wa.me/?text=" + encodeURIComponent(txt);
        window.open(url, "_blank", "noopener,noreferrer");
      }
      return;
    }
    const p = PRODUCTS.find((x) => String(x.id) === b.dataset.id);
    if (!p) return;
    switch (b.dataset.action) {
      case "wishlist": {
        const id = String(p.id);
        if (wishlistIds.has(id)) wishlistIds.delete(id);
        else wishlistIds.add(id);
        saveWishlist();
        notice(wishlistIds.has(id) ? "Saved to wishlist on this device." : "Removed from saved items.");
        break;
      }
      case "view":
        try {
          window.open(DiaShopping.productUrl(p, config), "_blank", "noopener,noreferrer");
          track("product_clicked", [p.id]);
        } catch {
          notice("The product link is not configured. Please visit the ZULI store.");
        }
        break;
      case "compare": {
        const id = String(p.id);
        if (compareIds.has(id)) compareIds.delete(id);
        else if (compareIds.size < 3) compareIds.add(id);
        else return notice("Compare up to three products.");
        updateCompare();
        break;
      }
      case "look":
        lookDialog(p);
        break;
      case "alternatives": {
        const altRes = engine.searchDetailed({
          query: "cheapest " + p.subcategory,
          category: p.subcategory,
          maxPrice: Math.max(0, p.price - 0.01),
          profile,
          limit: 3,
        });
        if (!altRes.products.length) {
          addDia(
            `<b>${escape(p.name)}</b> (₹${escape(p.price)}) is already the most affordable ${escape(p.subcategory)} in Zuli’s catalog.`,
          );
        } else {
          showProducts(altRes);
        }
        break;
      }
      case "cart":
        cartDialog(p);
        break;
      case "inspect":
        productSheet(p);
        break;
      case "swatch": {
        const card = b.closest(".card");
        if (card) {
          card.querySelectorAll(".swatch-dot").forEach((d) => d.setAttribute("aria-pressed", String(d === b)));
          const lbl = card.querySelector(".swatch-label");
          if (lbl) lbl.textContent = b.dataset.shade || "";
          const matchedShade = (p.shades || []).find((s) => (s?.name || "") === b.dataset.shade);
          const nextImg = matchedShade ? safeImage({ image: matchedShade.image }) : null;
          const imgEl = card.querySelector(".thumb-img");
          if (nextImg && imgEl) imgEl.src = nextImg;
        }
        break;
      }
    }
  });
  document.getElementById("headerProfilePill")?.addEventListener("click", openProfile);
  document.getElementById("compareGoBtn")?.addEventListener("click", showComparison);
  document.getElementById("compareClearBtn")?.addEventListener("click", () => {
    compareIds.clear();
    updateCompare();
  });
  const scrollBtn = document.getElementById("scrollBottomBtn");
  if (scrollBtn && chat) {
    chat.addEventListener("scroll", () => {
      const far = chat.scrollHeight - chat.scrollTop - chat.clientHeight > 180;
      scrollBtn.classList.toggle("show", far);
    });
    scrollBtn.addEventListener("click", scrollDown);
  }
  syncHeaderProfile();
  // Fallback product image listener avoids inline JavaScript and unsafe URL interpolation.
  document.addEventListener(
    "error",
    (e) => {
      if (e.target instanceof HTMLImageElement && e.target.classList.contains("thumb-img")) {
        const parent = e.target.parentElement;
        e.target.remove();
        parent.textContent = "🧴";
      }
    },
    true,
  );
  const bar = document.querySelector(".inputbar"),
    tools = document.createElement("div");
  tools.id = "secondaryTools";
  tools.hidden = true;
  tools.setAttribute("aria-label", "Beauty and voice tools");
  const toggle = document.createElement("button");
  toggle.id = "toolsToggle";
  toggle.type = "button";
  toggle.textContent = "+";
  toggle.setAttribute("aria-label", "More beauty and voice tools");
  toggle.setAttribute("aria-controls", tools.id);
  toggle.setAttribute("aria-expanded", "false");
  bar.insertBefore(toggle, input);
  bar.parentElement.insertBefore(tools, bar);
  document.addEventListener("diaVoiceState", (e) => {
    const mic = document.getElementById("mic");
    if (mic) mic.disabled = !!e.detail?.live;
    const stopBtn = document.getElementById("stopSpeakBtn");
    const endBtn = document.getElementById("endVoiceBtn");
    const activeVoice = !!e.detail?.live || e.detail?.state === "speak";
    if (stopBtn) stopBtn.hidden = !activeVoice;
    if (endBtn) endBtn.hidden = !e.detail?.live;
  });
  function collectTools() {
    for (const id of ["callBtn", "mic", "shadeBtn"]) {
      const b = document.getElementById(id);
      if (b && b.parentElement !== tools) tools.append(b);
    }
  }
  collectTools();
  document.addEventListener("DOMContentLoaded", collectTools);
  function button(label, fn, id) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (id) b.id = id;
    b.onclick = fn;
    tools.append(b);
    return b;
  }
  if ("speechSynthesis" in window) {
    const speakLabel = () => (window.diaAutoSpeak?.() ? "🔊 Voice: On" : "🔇 Voice: Off");
    const sb = button(speakLabel(), () => {
      const next = !(window.diaAutoSpeak?.() === true);
      window.diaAutoSpeak?.(next);
      sb.textContent = speakLabel();
      sb.setAttribute("aria-pressed", String(next));
      notice(next ? "Dia will read replies aloud." : "Voice replies muted.");
    }, "speakToggleBtn");
    sb.setAttribute("aria-pressed", String(window.diaAutoSpeak?.() === true));
  }
  // The old camera skin-scoring feature was removed. Voice photo intent opens honest shade exploration.
  const cam = button("🎨 Shade match", () => window.diaShadeStart?.(), "camBtn");
  cam.setAttribute("aria-label", "Optional approximate shade exploration, not skin analysis");
  button("Beauty profile", openProfile, "profileButton");
  button(`Saved (${wishlistIds.size})`, openWishlist, "wishlistButton");
  button("30s Skin Quiz", startBeautyQuiz, "quizButton");
  button("Build a routine", routineDialog);
  button("Compare selected (0)", showComparison, "compareSelected");
  button("New chat", () => {
    clearSessionChat();
    document.querySelectorAll("#chat .row").forEach((r) => r.remove());
    origAddDia(
      "Started a fresh conversation. Tell me what you’re looking for, or pick a suggestion below.",
    );
    notice("Conversation reset.");
  }, "clearChatBtn");
  const stopBtn = button("Stop speaking", () => window.diaVoiceStop?.(), "stopSpeakBtn");
  stopBtn.hidden = true;
  const endBtn = button("End voice", () => window.diaVoiceEnd?.(), "endVoiceBtn");
  endBtn.hidden = true;
  const privacy = document.createElement("p");
  privacy.className = "tool-note";
  privacy.textContent =
    "Voice uses browser/server speech services; photos for shade matching stay on this device.";
  tools.append(privacy);
  toggle.onclick = (e) => {
    const open = tools.hidden;
    tools.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "×" : "+";
    if (open && e.detail === 0) tools.querySelector('button:not([hidden]):not([style*="none"])')?.focus();
  };
  tools.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      tools.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "+";
      toggle.focus();
    }
  });
  fetch("/health", { cache: "no-store" })
    .then((r) => r.json())
    .then((h) => {
      aiReady = h.hasKey === true;
      sttReady = h.hasStt === true;
      document.querySelector(".h-sub").textContent = aiReady
        ? "Personal Beauty Concierge"
        : "Personal Beauty Guide · Catalog";
      document.dispatchEvent(new CustomEvent("diaCapabilities", { detail: { aiReady, sttReady } }));
    })
    .catch(() => {
      document.querySelector(".h-sub").textContent = "Personal Beauty Guide · Offline";
    });
  fetch("/policy", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((p) => {
      if (p) storePolicy = p;
    })
    .catch(() => {});
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESS_KEY) || "null");
    if (saved && Array.isArray(saved.log) && saved.log.length) {
      restoringSession = true;
      restoredOnLoad = true;
      history = Array.isArray(saved.history) ? saved.history.slice(-10) : [];
      sessionLog = saved.log.slice(-18);
      for (const entry of sessionLog) {
        if (entry.who === "user") origAddUser(entry.text || "");
        else {
          const ps = Array.isArray(entry.productIds)
            ? entry.productIds.map((id) => PRODUCTS.find((p) => String(p.id) === String(id))).filter(Boolean)
            : [];
          origAddDia(entry.html || "", ps);
          const restoredRow = document.querySelector("#chat .row:last-child");
          if (restoredRow) restoredRow.dataset.voiceSkip = "1";
        }
      }
      restoringSession = false;
    }
  } catch {
    restoringSession = false;
  }
})();
