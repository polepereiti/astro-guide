(function () {
  "use strict";

  var body = document.body;
  var side = document.getElementById("side");
  var toggle = document.getElementById("navToggle");
  var scrim = document.getElementById("scrim");
  var progress = document.getElementById("progress");
  var totop = document.getElementById("totop");
  var toc = document.getElementById("toc");
  var search = document.getElementById("navSearch");
  var crumbs = document.getElementById("crumbs");
  var printBtn = document.getElementById("printBtn");

  /* ---------- scroll progress + back to top ---------- */
  function onScroll() {
    var doc = document.documentElement;
    var max = doc.scrollHeight - doc.clientHeight;
    var pct = max > 0 ? (doc.scrollTop / max) * 100 : 0;
    if (progress) progress.style.width = pct.toFixed(2) + "%";
    if (totop) totop.classList.toggle("show", doc.scrollTop > 700);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (totop) {
    totop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ---------- collapsible sections ---------- */
  Array.prototype.forEach.call(document.querySelectorAll(".nav-sec"), function (li) {
    var caret = li.querySelector(".caret");
    if (!caret) return;
    caret.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      li.classList.toggle("open");
    });
  });

  /* ---------- scroll spy ---------- */
  var secLinks = Array.prototype.slice.call(document.querySelectorAll(".sec-link"));
  var blockLinks = Array.prototype.slice.call(document.querySelectorAll(".nav-blocks a"));
  var headings = Array.prototype.slice.call(document.querySelectorAll("h2, h3.block-h"));
  var lastNavId = "";

  function ensureInToc(el) {
    if (!toc || !el) return;
    var tocRect = toc.getBoundingClientRect();
    var elRect = el.getBoundingClientRect();
    var pad = 16;
    if (elRect.top < tocRect.top + pad) {
      toc.scrollTop -= tocRect.top + pad - elRect.top;
    } else if (elRect.bottom > tocRect.bottom - pad) {
      toc.scrollTop += elRect.bottom - (tocRect.bottom - pad);
    }
  }

  function setActive(id) {
    var target = "#" + id;
    var activeSec = null;
    var activeLink = null;
    var searching = search && search.value.trim();

    secLinks.forEach(function (a) {
      if (a.getAttribute("href") === target) {
        activeSec = a.closest(".nav-sec");
        activeLink = a;
      }
    });
    blockLinks.forEach(function (a) {
      var on = a.getAttribute("href") === target;
      a.classList.toggle("active", on);
      if (on) {
        activeSec = a.closest(".nav-sec");
        activeLink = a;
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll(".nav-sec"), function (li) {
      li.classList.toggle("active", li === activeSec);
      // вне поиска открыт только текущий раздел; уход со скролла схлопывает остальные
      if (!searching) li.classList.toggle("open", li === activeSec);
    });

    if (!searching && activeLink && id !== lastNavId) {
      lastNavId = id;
      // после раскрытия .nav-blocks дождаться пересчёта высоты
      requestAnimationFrame(function () {
        ensureInToc(activeLink);
      });
    }
  }

  var currentSection = "";
  function updateCrumb(title) {
    if (!crumbs) return;
    crumbs.innerHTML = title ? '<b>' + title + "</b>" : "";
  }

  function sync() {
    if (!headings.length) return;
    var active = headings[0];
    for (var i = 0; i < headings.length; i++) {
      if (headings[i].getBoundingClientRect().top <= 140) active = headings[i];
      else break;
    }
    if (!active || !active.id) return;
    setActive(active.id);
    if (active.tagName === "H2") currentSection = active.textContent.trim();
    updateCrumb(currentSection || active.textContent.trim());
  }

  var ticking = false;
  window.addEventListener(
    "scroll",
    function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        sync();
        ticking = false;
      });
    },
    { passive: true }
  );
  window.addEventListener("resize", sync);
  sync();

  /* ---------- mobile drawer ---------- */
  function closeNav() {
    body.classList.remove("nav-open");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }
  if (toggle) {
    toggle.addEventListener("click", function () {
      var open = body.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  if (scrim) scrim.addEventListener("click", closeNav);
  if (toc) {
    toc.addEventListener("click", function (e) {
      if (e.target.closest("a") && window.innerWidth <= 980) closeNav();
    });
  }

  /* ---------- search ---------- */
  var empty = document.createElement("div");
  empty.className = "search-empty";
  empty.textContent = "Ничего не найдено";

  if (search) {
    search.addEventListener("input", function () {
      var q = search.value.trim().toLowerCase();
      var secs = Array.prototype.slice.call(document.querySelectorAll(".nav-sec"));
      var found = 0;

      secs.forEach(function (sec) {
        var secText = sec.querySelector(".sec-name").textContent.toLowerCase();
        var blocks = Array.prototype.slice.call(sec.querySelectorAll(".nav-blocks li"));
        var blockHits = 0;

        blocks.forEach(function (li) {
          var hit = !q || li.textContent.toLowerCase().indexOf(q) !== -1;
          li.style.display = hit ? "" : "none";
          if (hit) blockHits++;
        });

        var secHit = !q || secText.indexOf(q) !== -1;
        if (q && secHit) {
          // раздел совпал — показываем все его блоки
          blocks.forEach(function (li) { li.style.display = ""; });
          blockHits = blocks.length;
        }

        var show = !q || secHit || blockHits > 0;
        sec.style.display = show ? "" : "none";
        if (show) found++;
        if (q) sec.classList.toggle("open", show && blockHits > 0);
      });

      if (empty.parentElement) empty.remove();
      if (q && found === 0 && toc) toc.appendChild(empty);
    });

    document.addEventListener("keydown", function (e) {
      var typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (e.key === "/" && document.activeElement !== search && !typing) {
        e.preventDefault();
        search.focus();
        search.select();
      }
      if (e.key === "Escape" && document.activeElement === search) {
        search.value = "";
        search.dispatchEvent(new Event("input"));
        search.blur();
      }
    });
  }

  /* ---------- печать ---------- */
  if (printBtn) {
    printBtn.addEventListener("click", function () {
      window.print();
    });
  }

  if (window.AstroTwilight) window.AstroTwilight.mount();

  /* ---------- копирование ссылки на блок ---------- */
  Array.prototype.forEach.call(document.querySelectorAll(".blk-code"), function (a) {
    a.addEventListener("click", function (e) {
      if (!navigator.clipboard) return;
      var url = location.origin + location.pathname + a.getAttribute("href");
      navigator.clipboard.writeText(url).catch(function () {});
    });
  });
})();
