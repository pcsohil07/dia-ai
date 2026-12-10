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
  const md = (v) =>
    escape(v)
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\n/g, "<br>");
  let profile = DiaCore.cleanProfile(null),
    history = [],
    busy = false,
    aiReady = false,
    started = false,
    compareIds = new Set();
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
      return ["http:", "https:"].includes(u.protocol) &&
        [location.origin, base.origin].includes(u.origin)
        ? u.href
        : null;
    } catch {
      return null;
    }
  }
  function cardHTML(p) {
    const img = safeImage(p),
      id = escape(p.id);
    return `<div class="card" data-id="${id}"><div class="thumb">${img ? `<img class="thumb-img" src="${escape(img)}" alt="" loading="lazy">` : escape(emojiFor(p))}</div><div class="c-body"><div class="c-name">${escape(p.name)}</div><div class="c-meta"><span class="price">₹${escape(p.price)}</span><span class="chip">${escape(p.subcategory)}</span></div>${p.matchReasons?.length ? `<div class="match-reason">${escape(p.matchReasons.slice(0, 2).join(" · "))}</div>` : ""}${p.purpose ? `<div class="match-reason">${escape(p.purpose)}</div>` : ""}<div class="card-note">Catalog price · confirm store price / variants</div><div class="card-actions"><button type="button" data-action="view" data-id="${id}">View product</button>${window.DIA_CART_ADAPTER ? `<button type="button" data-action="cart" data-id="${id}">Choose & add</button>` : ""}<button type="button" data-action="compare" data-id="${id}" aria-pressed="${compareIds.has(String(p.id))}">Compare</button><button type="button" data-action="look" data-id="${id}">Complete look</button><button type="button" data-action="alternatives" data-id="${id}">Lower-cost options</button></div></div></div>`;
  }
  function showProducts(result) {
    const ps = result.products || [];
    addDia(
      md(
        ps.length
          ? L(
              "Here are catalog matches. Store prices and availability need confirmation.",
              "Ye catalog matches hain. Final price, variants aur availability store se confirm karein.",
            )
          : result.reason || "No reliable match. Try a product category or name.",
      ),
      ps,
    );
    track(
      ps.length ? "recommendation_shown" : "failed_search",
      ps.map((p) => p.id),
    );
    if (ps.length) {
      const row = document.querySelector("#chat .row:last-child .bubble");
      const f = document.createElement("div");
      f.className = "feedback";
      f.innerHTML =
        '<span>Was this helpful?</span><button type="button">Yes</button><button type="button">Not quite</button>';
      f.querySelectorAll("button").forEach(
        (b, i) =>
          (b.onclick = () => {
            track(
              "recommendation_feedback",
              ps.map((p) => p.id),
              i ? "not_helpful" : "helpful",
            );
            f.textContent = "Thanks for the feedback.";
          }),
      );
      row.appendChild(f);
      scrollDown();
    }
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
      `<p>Optional preferences, saved only on this device. Confirmed choices help product matching and may be sent with live AI requests. No selfies or conversations are saved.</p><label>Skin type, if known<select name="skinType"><option value="">Skip / unsure</option>${["oily", "dry", "combination", "normal", "sensitive"].map((x) => `<option ${p.skinType === x ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>Main concern<select name="concern"><option value="">Skip</option>${["acne", "dark-spots", "tan", "dullness", "hydration", "oil-control", "redness", "anti-aging", "sun-protection"].map((x) => `<option ${p.skinConcerns.includes(x) ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>Product sensitivity preference<select name="sensitivity"><option value="">Skip</option>${["yes", "no", "unsure"].map((x) => `<option ${p.sensitivityPreference === x ? "selected" : ""}>${x}</option>`).join("")}</select></label><p class="muted">Sensitivity filtering uses catalog tags, not verified allergy or ingredient safety.</p><label>Total shopping budget (₹, optional)<input name="budget" type="number" min="1" max="1000000" step="0.01" value="${p.budgetPreference || ""}"></label><label>Language<select name="language"><option value="">Match my message</option>${[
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
      } catch {}
      profile = DiaCore.cleanProfile(null);
      history = [];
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
        confirmed: true,
        updatedAt: new Date().toISOString(),
      });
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
    let text = r.complete
      ? `<b>${args.type === "makeup" ? "Everyday makeup" : "Simple skincare"} · total ₹${r.total}</b><br>`
      : "";
    r.steps.forEach((s, i) => {
      text += `<br>${i + 1}. <b>${escape(s.label)}</b> · ${escape(s.timing)} · ${s.essential ? "Essential" : "Optional"}<br>${escape(s.purpose)}`;
    });
    text += "<br><br>" + escape(r.reason);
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
      `<label>Routine<select name="type"><option value="skincare">Simple AM / PM skincare</option><option value="makeup">Everyday makeup (optional steps)</option></select></label><label>Total budget (₹, optional)<input name="budget" type="number" min="1" max="1000000" step="0.01" value="${profile.budgetPreference || ""}"></label><p>Uses real catalog products. Prices refer to listed variants; store confirmation required.</p><button class="primary" type="submit">Build within budget</button>`,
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
  }
  function lookDialog(p) {
    const d = dialog(
      "Complete the look",
      `<p>${escape(p.name)} · base catalog price ₹${escape(p.price)}</p><label>Total budget INCLUDING this item (₹, optional)<input name="budget" type="number" min="1" max="1000000" step="0.01" value="${profile.budgetPreference || ""}"></label><button class="primary" type="submit">Find complementary items</button>`,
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
    if (/skin type|quiz|analyse my skin|analyze my skin|selfie|skin scan/.test(q)) {
      openProfile();
      return;
    }
    if (/routine|regimen|regime/.test(q)) {
      if (q === "build a routine") return routineDialog();
      const intent = engine.parse({ query: text });
      return showRoutine({
        type: /makeup/.test(q) ? "makeup" : "skincare",
        totalBudget: intent.max ?? profile.budgetPreference,
      });
    }
    if (/^(hi|hey|hello|namaste|yo)\b/.test(q)) {
      addDia(
        L(
          "Hi! I’m Dia, your ZULI Beauty Guide. What would you like help with?",
          "Hi! Main Dia hoon, ZULI Beauty Guide. Kis cheez mein help karun?",
        ),
      );
      return;
    }
    if (/how to use|how to apply|kaise lagau|kaise use/.test(q)) {
      addDia(howTo(q));
      return;
    }
    const concern = detectConcern(q),
      intent = engine.parse({ query: text });
    if (SESSION.awaiting === "concern_detail") {
      const previous = SESSION.lastConcern;
      SESSION.awaiting = null;
      if (/^(yes|haan|haa|yeah|yup)/.test(q) && SESSION.pendingQ === "acne") {
        showProducts(
          engine.searchDetailed({
            query: "facewash",
            category: "Facewash",
            concern: "acne",
            profile,
            maxPrice: profile.budgetPreference,
          }),
        );
        return;
      }
      if (/^(no|nahi|nah|nope)/.test(q) && previous) {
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
        );
        return;
      }
    }
    if (concern && !intent.category && !isDirectAsk(q, intent.max)) return helpFirst(concern);
    const result = engine.searchDetailed({
      query: text,
      profile,
      maxPrice: intent.max ?? (profile.confirmed ? profile.budgetPreference : null),
      limit: 3,
    });
    showProducts(result);
  }
  async function respond(text) {
    const q = text.toLowerCase();
    if (
      !aiReady ||
      /routine|regimen|skin type|quiz|selfie|skin scan|^find a product$|^help with a beauty concern$/.test(
        q,
      )
    )
      return respondLocal(text);
    const t = typing(),
      controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 22000);
    busy = true;
    input.disabled = true;
    sendBtn.disabled = true;
    document.getElementById("chat").setAttribute("aria-busy", "true");
    history.push({ role: "user", content: text });
    history = history.slice(-10);
    while (history.reduce((n, m) => n + m.content.length, 0) > 14000) history.shift();
    try {
      const r = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          ...(profile.confirmed ? { profile: engine.profileForQuery(text, profile) } : {}),
        }),
      });
      const body = await r.json();
      if (!r.ok) throw Error();
      const reply = String(body.reply || "").slice(0, 16000);
      if (!reply.trim()) throw Error();
      t.remove();
      history.push({ role: "assistant", content: reply.slice(0, 3000) });
      const ps = (Array.isArray(body.products) ? body.products : []).filter((p) =>
        PRODUCTS.some((x) => String(x.id) === String(p.id)),
      );
      addDia(md(reply), ps);
      if (ps.length)
        track(
          "recommendation_shown",
          ps.slice(0, 8).map((p) => p.id),
        );
    } catch {
      t.remove();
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
    profile: () => ({
      ...profile,
      skinConcerns: [...profile.skinConcerns],
      preferredBrands: [...profile.preferredBrands],
    }),
    escape,
    cardHTML,
    notice,
    openProfile,
    showRoutine,
    respondLocal,
  };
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
    const p = PRODUCTS.find((x) => String(x.id) === b.dataset.id);
    if (!p) return;
    switch (b.dataset.action) {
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
      case "alternatives":
        showProducts(
          engine.searchDetailed({
            query: "cheapest " + p.subcategory,
            category: p.subcategory,
            maxPrice: Math.max(0, p.price - 0.01),
            profile,
            limit: 3,
          }),
        );
        break;
      case "cart":
        cartDialog(p);
        break;
    }
  });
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
  button("Beauty profile", openProfile, "profileButton");
  button("Build a routine", routineDialog);
  button("Compare selected (0)", showComparison, "compareSelected");
  button("Stop speaking", () => window.diaVoiceStop?.());
  button("End voice", () => window.diaVoiceEnd?.());
  const privacy = document.createElement("p");
  privacy.className = "tool-note";
  privacy.textContent =
    "Optional voice uses your browser’s speech services; support and data handling vary. Photos for shade exploration stay on this device.";
  tools.append(privacy);
  toggle.onclick = (e) => {
    const open = tools.hidden;
    tools.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "×" : "+";
    if (open && e.detail === 0) tools.querySelector('button:not([style*="none"])')?.focus();
  };
  tools.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      tools.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "+";
      toggle.focus();
    }
  });
  // The old camera skin-scoring feature was removed. Voice photo intent opens honest shade exploration.
  const cam = button("Approximate shade / photo", () => window.diaShadeStart?.(), "camBtn");
  cam.setAttribute("aria-label", "Optional approximate shade exploration, not skin analysis");
  tools.insertBefore(cam, privacy);
  fetch("/health", { cache: "no-store" })
    .then((r) => r.json())
    .then((h) => {
      aiReady = h.hasKey === true;
      document.querySelector(".h-sub").textContent = aiReady
        ? "ZULI Beauty Guide · AI configured"
        : "ZULI Beauty Guide · Catalog mode";
    })
    .catch(() => {
      document.querySelector(".h-sub").textContent = "ZULI Beauty Guide · Offline catalog";
    });
})();
