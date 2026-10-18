/* DIA-INIT-ENH */
(function () {
  try {
    if (localStorage.getItem("diaTheme") === "light") document.body.classList.add("light");
  } catch (e) {}
  var tb = document.getElementById("themeBtn");
  function syncIcon() {
    if (tb) tb.textContent = document.body.classList.contains("light") ? "☀️" : "🌙";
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
    var inp = document.getElementById("input");
    if (inp)
      setTimeout(function () {
        try {
          inp.focus();
        } catch (e) {}
      }, 300);
  }
  if (ss) ss.addEventListener("click", hideSplash);
  if (sp) setTimeout(hideSplash, 6000);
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
        ["✨ Oily skin routine", "oily skin routine"],
        ["💄 Wedding makeup", "matte lipstick for wedding"],
        ["💍 Necklace under ₹500", "necklace under 500"],
        ["🧴 Acne facewash", "acne facewash"],
        ["🔥 Bestsellers", "show me your bestsellers"],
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
