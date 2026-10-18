/* Optional browser QA: install Playwright and a Chromium binary; see docs/TESTING.md. */
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { chromium } = require("playwright");
const BASE = process.env.DIA_TEST_URL || "http://127.0.0.1:8770";
const OUT = process.env.DIA_QA_OUTPUT || path.resolve(__dirname, "../docs/qa");
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/local/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  let count = 0;
  const passed = [];
  const check = (name) => {
    count++;
    passed.push(name);
    console.log("PASS " + name);
  };
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const requests = [];
    await page.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== new URL(BASE).origin) return r.abort();
      requests.push(url.pathname);
      return r.continue();
    });
    await page.goto(BASE);
    await page.locator("#sStart").click();
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.equal(await page.locator("#input").getAttribute("aria-label"), "Message Dia");
    check("390px layout and labelled input");
    assert.equal(await page.locator("#secondaryTools").isVisible(), false);
    assert.ok(
      (await page.locator("#input").evaluate((e) => e.getBoundingClientRect().width)) > 200,
    );
    check("secondary tools hidden; composer width preserved");
    await page.locator("#input").fill("facewash for oily skin under 200");
    await page.locator("#send").click();
    await page.waitForTimeout(150);
    assert.ok(await page.locator(".card").count());
    assert.equal(await page.locator(".add").count(), 0);
    assert.ok(!(await page.locator("#chat").innerText()).includes("Added to cart"));
    check("real catalog search renders honest view actions, not fake cart");
    await page.screenshot({ path: path.join(OUT, "mobile-search.png") });
    fs.writeFileSync(
      path.join(OUT, "mobile-snapshot.html"),
      (await page.content())
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace("<head>", '<head><base href="' + BASE + '/">'),
    );
    await page.locator("#toolsToggle").click();
    await page.locator("#profileButton").click();
    await page.screenshot({ path: path.join(OUT, "profile-dialog.png") });
    await page.selectOption("[name=skinType]", "sensitive");
    await page.selectOption("[name=language]", "en");
    await page.fill("[name=budget]", "500");
    await page.locator("dialog button[value=save]").click();
    const profile = await page.evaluate(() => JSON.parse(localStorage.getItem("diaProfileV2")));
    assert.equal(profile.skinType, "sensitive");
    assert.equal(profile.confirmed, true);
    check("profile saves only explicitly confirmed choices");
    await page.reload();
    await page.locator("#sStart").click();
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => DiaApp.profile().skinType), "sensitive");
    await page.locator("#toolsToggle").click();
    await page.locator("#profileButton").click();
    assert.equal(await page.inputValue("[name=skinType]"), "sensitive");
    await page.selectOption("[name=skinType]", "dry");
    await page.locator("dialog button[value=save]").click();
    assert.equal(await page.evaluate(() => DiaApp.profile().skinType), "dry");
    check("profile persists and can be edited");
    await page.locator("#profileButton").click();
    await page.locator("#forget").click();
    assert.equal(await page.evaluate(() => localStorage.getItem("diaProfileV2")), null);
    assert.equal(await page.evaluate(() => DiaApp.profile().confirmed), false);
    check("forget deletes saved preferences and confirmed state");
    await page.locator("#toolsToggle").click();
    await page.getByRole("button", { name: "Build a routine", exact: true }).first().click();
    await page.fill("dialog [name=budget]", "500");
    await page.getByRole("button", { name: "Build within budget" }).click();
    assert.match(await page.locator("#chat").innerText(), /total ₹\d/);
    check("routine dialog and accurate total display");
    const compareButtons = page.locator("[data-action=compare]");
    await compareButtons.nth(0).click();
    await compareButtons.nth(1).click();
    await page.locator("#toolsToggle").click();
    await page.locator("#compareSelected").click();
    assert.equal(await page.locator(".comparison table").count(), 1);
    assert.match(await page.locator(".comparison").innerText(), /Unavailable/);
    check("two-product comparison does not fabricate missing data");
    await page.locator("#toolsToggle").click();
    await page.locator("#toolsToggle").focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    assert.ok(await page.evaluate(() => document.activeElement.tagName === "BUTTON"));
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#toolsToggle").getAttribute("aria-expanded"), "false");
    check("tools keyboard access and Escape focus return");
    // Trigger the retained shade exploration and verify no image/skin scores are saved.
    await page.locator("#toolsToggle").click();
    await page.locator("#camBtn").click();
    await page.waitForTimeout(750);
    const shadeText = await page.locator("#chat").innerText();
    assert.match(shadeText, /processed on this device|isi device/);
    assert.ok(!/Oiliness\s*\d+%|Hydration\s*\d+%/.test(shadeText));
    assert.equal(await page.evaluate(() => localStorage.getItem("diaMemory")), null);
    check("photo assistance is optional, local and does not write skin scores");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => document.getElementById("toast").classList.remove("show"));
    await page.screenshot({ path: path.join(OUT, "desktop-features.png") });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
    assert.ok(
      await page.locator("#send").evaluate((e) => {
        const r = e.getBoundingClientRect();
        return r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      }),
    );
    check("desktop layout and composer remain within viewport");
    assert.ok(!requests.includes("/events"));
    check("analytics sends no events without opt-in");
    assert.deepEqual(errors, []);
    check("no uncaught application errors in tested flows");
    // Stub only the AI HTTP boundary: test profile serialization and XSS escaping, NOT real provider quality.
    const aiPage = await context.newPage();
    await aiPage.route("**/health", (r) => r.fulfill({ json: { hasKey: true } }));
    let posted;
    await aiPage.route("**/chat", async (r) => {
      posted = r.request().postDataJSON();
      await r.fulfill({ json: { reply: "<img src=x onerror=alert(1)> hello", products: [] } });
    });
    await aiPage.goto(BASE);
    await aiPage.locator("#sStart").click();
    await aiPage.waitForTimeout(500);
    await aiPage.locator("#toolsToggle").click();
    await aiPage.locator("#profileButton").click();
    await aiPage.selectOption("[name=skinType]", "oily");
    await aiPage.locator("dialog button[value=save]").click();
    await aiPage.locator("#input").fill("hello there");
    await aiPage.locator("#send").click();
    await aiPage.waitForTimeout(200);
    assert.equal(posted.profile.confirmed, true);
    assert.equal(posted.profile.skinType, "oily");
    assert.equal(await aiPage.locator("#chat img[src=x]").count(), 0);
    assert.match(await aiPage.locator("#chat").innerText(), /<img/);
    check("AI request includes confirmed profile; provider text HTML escaped (stubbed boundary)");
    // Verify rejection/fallback without exposing provider messages.
    await aiPage.unroute("**/chat");
    await aiPage.route("**/chat", (r) =>
      r.fulfill({ status: 503, json: { error: "SECRET PROVIDER DETAIL" } }),
    );
    await aiPage.locator("#input").fill("lipstick under 300");
    await aiPage.locator("#send").click();
    await aiPage.waitForTimeout(300);
    assert.ok(!(await aiPage.locator("#chat").innerText()).includes("SECRET PROVIDER"));
    assert.ok(await aiPage.locator(".card").count());
    check("AI error falls back safely to catalog");
    // Test actual widget script/dependency loading with host-owned product fixtures from the real catalog.
    const widget = await context.newPage();
    await widget.route(BASE + "/widget-fixture", (r) =>
      r.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Widget host test</title><h1>Store host fixture</h1><script src="/catalog.js"></script><script>window.products=PRODUCTS;window.DIA_AI={dependenciesBaseUrl:"' +
          BASE +
          '/",productBaseUrl:"' +
          BASE +
          '/"};</script><script src="/dia-widget.js"></script></html>',
      }),
    );
    await widget.goto(BASE + "/widget-fixture");
    await widget.getByRole("button", { name: "Chat with Dia" }).click();
    await widget.fill("#diaInput", "facewash for oily skin under 200");
    await widget.locator("#diaSend").click();
    await widget.waitForTimeout(300);
    assert.ok(await widget.locator(".dia-card").count());
    assert.equal(await widget.locator(".dia-btn.buy").count(), 0);
    check("website widget uses shared engine and honest view-only fallback");
    await widget.setViewportSize({ width: 390, height: 844 });
    await widget.screenshot({ path: path.join(OUT, "widget-mobile.png") });
    assert.equal(await widget.evaluate(() => document.documentElement.scrollWidth), 390);
    check("widget mobile bounds");
    await widget.keyboard.press("Escape");
    assert.equal(await widget.locator(".dia-panel").isVisible(), false);
    check("widget Escape closes panel");
    // Reference host adapter in a real browser. This verifies UI contracts, NOT a live store.
    const cartPage = await context.newPage();
    await cartPage.addInitScript(() => {
      window.__cart = { items: [], total: 0 };
      window.DIA_CART_ADAPTER = {
        quote: async (x) => ({
          ...x,
          authoritative: true,
          available: true,
          currency: "INR",
          unitPrice: 95,
          token: "browser-reference-quote",
        }),
        addItem: async (x) => {
          const old = window.__cart.items[0];
          window.__cart.items = [
            {
              productId: x.productId,
              selection: x.selection,
              quantity: (old?.quantity || 0) + x.quantity,
              unitPrice: 95,
            },
          ];
          window.__cart.total = window.__cart.items[0].quantity * 95;
          return { success: true, cart: window.__cart };
        },
      };
    });
    await cartPage.goto(BASE);
    await cartPage.locator("#sStart").click();
    await cartPage.waitForTimeout(400);
    await cartPage.fill("#input", "Clean & Clear Foaming Face Wash");
    await cartPage.click("#send");
    await cartPage.waitForTimeout(150);
    await cartPage.locator('[data-action=cart][data-id="193"]').click();
    assert.equal(await cartPage.locator("dialog [name=size]").count(), 1);
    await cartPage.selectOption("dialog [name=size]", "50ml");
    await cartPage.fill("dialog [name=quantity]", "2");
    await cartPage.getByRole("button", { name: "Confirm with store & add" }).click();
    await cartPage.waitForTimeout(100);
    assert.equal(await cartPage.evaluate(() => window.__cart.total), 190);
    assert.match(await cartPage.locator("#toast").innerText(), /Store confirmed/);
    check(
      "standalone variant/quantity dialog updates reference host adapter only after confirmation",
    );
    await cartPage.locator('[data-action=cart][data-id="193"]').click();
    await cartPage.selectOption("dialog [name=size]", "50ml");
    await cartPage.getByRole("button", { name: "Confirm with store & add" }).click();
    await cartPage.waitForTimeout(100);
    assert.equal(await cartPage.evaluate(() => window.__cart.items.length), 1);
    assert.equal(await cartPage.evaluate(() => window.__cart.items[0].quantity), 3);
    assert.equal(await cartPage.evaluate(() => window.__cart.total), 285);
    check("reference host merges quantities and confirms subtotal; no second cart is created");
    const voicePage = await context.newPage();
    await voicePage.addInitScript(() => {
      window.__starts = 0;
      class Recognition {
        start() {
          window.__starts++;
          setTimeout(() => this.onerror?.({ error: "not-allowed" }), 0);
        }
        stop() {}
        abort() {}
      }
      window.SpeechRecognition = Recognition;
    });
    await voicePage.goto(BASE);
    await voicePage.locator("#sStart").click();
    await voicePage.waitForTimeout(400);
    await voicePage.click("#toolsToggle");
    await voicePage.click("#mic");
    await voicePage.waitForTimeout(100);
    assert.match(await voicePage.locator("#toast").innerText(), /permission was denied/);
    assert.equal(await voicePage.isDisabled("#input"), false);
    const starts = await voicePage.evaluate(() => window.__starts);
    await voicePage.waitForTimeout(700);
    assert.equal(await voicePage.evaluate(() => window.__starts), starts);
    check("microphone permission error keeps text available without retry loop (recognition stub)");
    await context.close();
    // PWA network test, real service worker: online install then offline catalog read.
    const pwaContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pwa = await pwaContext.newPage();
    await pwa.route("**/*", (r) =>
      new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort(),
    );
    await pwa.goto(BASE);
    await pwa.evaluate(() => navigator.serviceWorker.ready);
    await pwa.waitForTimeout(800);
    await pwaContext.setOffline(true);
    await pwa.reload();
    await pwa.locator("#sStart").click();
    await pwa.waitForTimeout(400);
    await pwa.locator("#input").fill("lipstick under 300");
    await pwa.locator("#send").click();
    await pwa.waitForTimeout(200);
    assert.ok(await pwa.locator(".card").count());
    check("PWA cached shell supports offline catalog discovery");
    await pwaContext.close();
    console.log("Browser checks passed: " + count);
    fs.writeFileSync(
      path.join(OUT, "browser-results.json"),
      JSON.stringify(
        {
          passed,
          count,
          boundaries:
            "AI responses stubbed only for serialization/error tests; no live provider/cart/voice/device claims.",
        },
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
