/* DIA-INIT-ENH */
(function () {
  try {
    if (localStorage.getItem("diaTheme") !== "dark") document.body.classList.add("light");
  } catch (e) {}
  var tb = document.getElementById("themeBtn");
  function syncIcon() {
    var light = document.body.classList.contains("light");
    if (tb) {
      tb.textContent = light ? "Dark" : "Light";
      tb.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", light ? "#f5f0ea" : "#17110a");
  }
  syncIcon();
  if (tb)
    tb.addEventListener("click", function () {
      document.body.classList.toggle("light");
      try {
        localStorage.setItem(
          "diaTheme",
          document.body.classList.contains("light") ? "light" : "dark",
        );
      } catch (e) {}
      syncIcon();
    });
  var sp = document.getElementById("splash"),
    ss = document.getElementById("sStart");
  function hideSplash() {
    if (sp) sp.classList.add("hide");

  }
  if (ss) ss.addEventListener("click", hideSplash);

  var chatEl = document.getElementById("chat");
  if (chatEl)
    chatEl.addEventListener("click", function (e) {
      var a = e.target.closest(".add");
      if (a) {
        a.classList.remove("popped");
        void a.offsetWidth;
        a.classList.add("popped");
      }
    });
  var chips = document.getElementById("chips");
  setTimeout(function () {
    if (chips && !chips.children.length) {
      var starters = [
        ["✨ 30s Skin Quiz", "skin quiz"],
        ["🧴 Oily skin routine", "oily skin routine under 800"],
        ["💍 Bridal & festive edit", "wedding bridal look under 1500"],
        ["🎨 Match my shade", "which lipstick shade suits warm skin"],
        ["🧴 Acne facewash", "acne facewash under 250"],
        ["🎁 Beauty gift sets", "gifting perfume or facial kit"],
      ];
      starters.forEach(function (s) {
        var b = document.createElement("div");
        b.className = "qchip";
        b.textContent = s[0];
        b.addEventListener("click", function () {
          if (typeof send === "function") send(s[1]);
        });
        chips.appendChild(b);
      });
    }
  }, 250);
})();
