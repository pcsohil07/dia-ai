/* DIA-SHADE-JS */
(function () {
  if (typeof PRODUCTS === "undefined") return;
  var st = document.createElement("style");
  st.textContent =
    ".shade-row{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;align-items:center;}.shade-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);background:var(--surface-2);border:1px solid var(--line);border-radius:20px;padding:4px 11px 4px 4px;}.shade-sw{width:20px;height:20px;border-radius:50%;display:inline-block;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28);flex:0 0 auto;}.shade-nm{white-space:nowrap;}.shade-hd{font-weight:700;color:var(--text);margin-top:12px;font-size:13px;}.shade-note{font-size:11px;color:var(--faint);margin-top:5px;line-height:1.4;}";
  document.head.appendChild(st);
  function lang() {
    try {
      return typeof SESSION !== "undefined" && SESSION.lang === "hi" ? "hi" : "en";
    } catch (e) {
      return "en";
    }
  }
  function hx(h) {
    h = String(h || "").replace("#", "");
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    var n = parseInt(h, 16);
    if (isNaN(n)) return null;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function dist(a, b) {
    var dr = a.r - b.r,
      dg = a.g - b.g,
      db = a.b - b.b;
    return dr * dr + dg * dg + db * db;
  }
  function toHex(v) {
    var s = v.toString(16);
    return s.length < 2 ? "0" + s : s;
  }
  var baseSubs = { Foundation: 1, Concealer: 1, "Compact Powder": 1 };
  var basePool = [],
    lipPool = [];
  PRODUCTS.forEach(function (p) {
    var sh = p.shades;
    if (!sh || !sh.length) return;
    var isLip =
      /lip/i.test((p.subcategory || "") + " " + (p.name || "")) ||
      /Lip & Cheek|Cream N Tint|Lip & Cheek Tint/i.test(p.name || "");
    var isBase = baseSubs[p.subcategory];
    sh.forEach(function (s) {
      if (!s || !/^#[0-9a-fA-F]{6}$/.test(s.color || "")) return;
      var rgb = hx(s.color);
      if (!rgb) return;
      var item = { hex: s.color, rgb: rgb, name: s.name || "", product: p };
      if (isLip) lipPool.push(item);
      else if (isBase) basePool.push(item);
    });
  });
  function undertoneOf(rgb) {
    var warmth = rgb.r - rgb.b;
    if (warmth >= 22) return "warm";
    if (warmth <= 9) return "cool";
    return "neutral";
  }
  function depthOf(rgb) {
    var l = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
    return l > 168 ? "fair" : l > 120 ? "medium" : "deep";
  }
  var LIPKW = {
    warm: [
      "coral",
      "peach",
      "orange",
      "brick",
      "terracotta",
      "brown",
      "caramel",
      "copper",
      "bronze",
      "spice",
      "choco",
      "coffee",
      "nude",
      "brownie",
      "ash red",
      "artist",
    ],
    cool: [
      "berry",
      "plum",
      "mauve",
      "wine",
      "magenta",
      "fuchsia",
      "pink",
      "rose",
      "burgundy",
      "mulberry",
      "cupid",
      "blossom",
      "loud",
      "mellow",
      "villain",
      "purple",
    ],
    neutral: [
      "rose",
      "mauve",
      "nude",
      "red letter",
      "red flag",
      "dusty",
      "bare",
      "ruby",
      "pink rose",
      "spice nude",
      "reseote",
    ],
  };
  function scoreLip(item, ut) {
    var nm = (item.name || "").toLowerCase();
    var kws = LIPKW[ut] || [];
    var s = 0;
    kws.forEach(function (k) {
      if (nm.indexOf(k) >= 0) s += 10;
    });
    return s;
  }
  function pickLips(ut) {
    var scored = lipPool
      .map(function (it) {
        return { it: it, s: scoreLip(it, ut) };
      })
      .filter(function (o) {
        return o.s > 0;
      });
    scored.sort(function (a, b) {
      return b.s - a.s;
    });
    var seen = {},
      out = [];
    for (var i = 0; i < scored.length; i++) {
      var it = scored[i].it;
      var k = it.hex.toLowerCase();
      if (seen[k]) continue;
      seen[k] = 1;
      out.push(it);
      if (out.length >= 6) break;
    }
    for (var j = 0; j < lipPool.length && out.length < 6; j++) {
      var k2 = lipPool[j].hex.toLowerCase();
      if (!seen[k2]) {
        seen[k2] = 1;
        out.push(lipPool[j]);
      }
    }
    return out;
  }
  function nearestBase(rgb) {
    var best = null,
      bd = 1e9;
    basePool.forEach(function (it) {
      var d = dist(rgb, it.rgb);
      if (d < bd) {
        bd = d;
        best = it;
      }
    });
    return best;
  }
  function sw(hex) {
    return '<span class="shade-sw" style="background:' + hex + '"></span>';
  }
  function chipRow(items) {
    var h = '<div class="shade-row">';
    items.forEach(function (it) {
      h +=
        '<span class="shade-chip">' +
        sw(it.hex) +
        '<span class="shade-nm">' +
        window.DiaApp.escape(it.name || "") +
        "</span></span>";
    });
    return h + "</div>";
  }
  function render(skinHex, ut, depth) {
    window.DiaApp?.notice(
      "Approximate shade exploration, not a skin measurement or guaranteed match. Confirm with store swatches.",
    );
    var hi = lang() === "hi";
    var utMap = hi
      ? { warm: "warm (golden/yellow)", cool: "cool (pink/blue)", neutral: "neutral" }
      : { warm: "warm (golden)", cool: "cool (pink)", neutral: "neutral" };
    var lips = pickLips(ut);
    var lipProducts = [],
      seenP = {};
    for (var i = 0; i < lips.length; i++) {
      var p = lips[i].product;
      if (!seenP[p.id]) {
        seenP[p.id] = 1;
        lipProducts.push(p);
      }
      if (lipProducts.length >= 3) break;
    }
    var html = "<b>" + (hi ? "🎨 Aapke liye shade match" : "🎨 Your personal shade match") + "</b>";
    if (skinHex) {
      html +=
        '<div class="shade-row"><span class="shade-chip">' +
        sw(skinHex) +
        '<span class="shade-nm">' +
        (hi ? "Photo ka sampled colour" : "Sampled photo colour") +
        '</span></span><span class="shade-chip" style="border:none;background:transparent">Undertone: <b>' +
        utMap[ut] +
        "</b></span></div>";
    } else {
      html +=
        '<div class="shade-row"><span class="shade-chip" style="border:none;background:transparent">Undertone: <b>' +
        utMap[ut] +
        "</b></span></div>";
    }
    if (basePool.length && skinHex) {
      var bm = nearestBase(hx(skinHex));
      if (bm) {
        html +=
          '<div class="shade-hd">' +
          (hi ? "💛 Approximate base colour" : "💛 Approximate base colour") +
          '</div><div class="shade-row"><span class="shade-chip">' +
          sw(bm.hex) +
          '<span class="shade-nm">' +
          window.DiaApp.escape(bm.name) +
          " — " +
          window.DiaApp.escape(bm.product.name || "") +
          "</span></span></div>";
      }
    }
    html +=
      '<div class="shade-note">' +
      (hi
        ? "Primer colourless hota hai — sabko suit karta hai 😊 Shade match ka matlab aapka foundation/compact shade."
        : "Primer is colourless — it suits everyone 😊 A shade match means your foundation/compact.") +
      "</div>";
    html +=
      '<div class="shade-hd">' +
      (hi ? "💄 Lip colours jo aap par khilenge" : "💄 Lip colours that will pop on you") +
      "</div>" +
      chipRow(lips);
    var go = function () {
      if (typeof addDia === "function") {
        var opts = [
          {
            label: hi
              ? "✦ Save undertone (" + ut + ") to Dia"
              : "✦ Save " + ut + " undertone to profile",
            action: function () {
              window.DiaApp?.setShadeProfile?.(ut, depth || "medium");
              window.DiaApp?.notice?.(
                hi
                  ? "Undertone profile mein save ho gaya!"
                  : "Saved " + ut + " undertone to your beauty profile.",
              );
            },
          },
        ];
        addDia(html, lipProducts, { options: opts });
      }
    };
    if (typeof diaRespond === "function") diaRespond(go);
    else go();
  }
  window.diaShadeRender = render;
  var fileInp = null;
  function ensureInput() {
    if (fileInp) return fileInp;
    fileInp = document.createElement("input");
    fileInp.type = "file";
    fileInp.accept = "image/*";
    fileInp.setAttribute("capture", "user");
    fileInp.style.display = "none";
    document.body.appendChild(fileInp);
    fileInp.addEventListener("change", function () {
      var f = fileInp.files && fileInp.files[0];
      if (!f) return;
      if (f.size > 8 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(f.type)) {
        window.DiaApp.notice("Choose a JPG, PNG or WebP under 8 MB.");
        fileInp.value = "";
        return;
      }
      var img = new Image();
      img.onload = function () {
        try {
          if (img.width * img.height > 24000000) throw Error();
          analyzeShade(img);
        } catch (e) {
          manualAsk();
        }
        try {
          URL.revokeObjectURL(img.src);
          fileInp.value = "";
        } catch (e) {}
      };
      img.onerror = function () {
        manualAsk();
      };
      img.src = URL.createObjectURL(f);
    });
    return fileInp;
  }
  function analyzeShade(img) {
    var W = 160,
      H = Math.max(1, Math.round((W * img.height) / img.width));
    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var cx = cv.getContext("2d");
    cx.drawImage(img, 0, 0, W, H);
    var x0 = Math.round(W * 0.28),
      y0 = Math.round(H * 0.28),
      ww = Math.round(W * 0.44),
      hh = Math.round(H * 0.42);
    var d;
    try {
      d = cx.getImageData(x0, y0, ww, hh).data;
    } catch (e) {
      return manualAsk();
    }
    var n = 0,
      R = 0,
      G = 0,
      B = 0;
    for (var i = 0; i < d.length; i += 16) {
      var r = d[i],
        g = d[i + 1],
        b = d[i + 2];
      var mx = Math.max(r, g, b),
        mn = Math.min(r, g, b);
      var sat = mx ? (mx - mn) / mx : 0;
      var lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 60 && lum < 235 && sat < 0.6) {
        R += r;
        G += g;
        B += b;
        n++;
      }
    }
    if (!n) return manualAsk();
    R = Math.round(R / n);
    G = Math.round(G / n);
    B = Math.round(B / n);
    var rgb = { r: R, g: G, b: B };
    var hex = "#" + toHex(R) + toHex(G) + toHex(B);
    var ut = undertoneOf(rgb),
      depth = depthOf(rgb);
    var hi = lang() === "hi";
    if (typeof addUser === "function")
      addUser(hi ? "🎨 Mujhe suit karne wali shade batao" : "🎨 Find shades that suit me");
    render(hex, ut, depth);
  }
  function manualAsk() {
    var hi = lang() === "hi";
    var opts = [
      {
        label: "📸 " + (hi ? "Optional photo estimate" : "Optional photo estimate"),
        action: function () {
          var el = ensureInput();
          el.value = "";
          el.click();
        },
      },
      {
        label: "Warm undertone",
        action: function () {
          if (typeof addUser === "function")
            addUser(hi ? "Meri undertone warm hai" : "My undertone is warm");
          render(null, "warm", "medium");
        },
      },
      {
        label: "Cool undertone",
        action: function () {
          if (typeof addUser === "function")
            addUser(hi ? "Meri undertone cool hai" : "My undertone is cool");
          render(null, "cool", "medium");
        },
      },
      {
        label: "Neutral undertone",
        action: function () {
          if (typeof addUser === "function")
            addUser(hi ? "Meri undertone neutral hai" : "My undertone is neutral");
          render(null, "neutral", "medium");
        },
      },
    ];
    var intro = hi
      ? "Approximate makeup shades explore karein. Photo isi device par process hoti hai; save ya AI ko upload nahi hoti. Lighting, camera aur screen se result badal sakta hai. Ye skin analysis nahi hai. Photo optional hai, ya undertone choose karein:"
      : "Explore approximate makeup shades. Photos are processed on this device, not saved or sent to the AI. Lighting, camera and display affect results. This is not skin analysis. Photo is optional; you can select an undertone instead:";
    if (typeof addDia === "function") {
      if (typeof diaRespond === "function")
        diaRespond(function () {
          addDia(intro, null, { options: opts });
        });
      else addDia(intro, null, { options: opts });
    }
  }
  function start() {
    var hi = lang() === "hi";
    if (typeof addUser === "function")
      addUser(hi ? "🎨 Konsi shade mujhe suit karegi?" : "🎨 Which shade suits me?");
    manualAsk();
  }
  window.diaShadeStart = start;
})();
