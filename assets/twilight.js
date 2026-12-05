/* Калькулятор сумерек: часовой угол при высоте Солнца h,
   склонение и уравнение времени по Ж. Миусу (низкая точность, около 1 минуты). */
(function (root) {
  "use strict";

  var MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  var LEVELS = [
    { h: -18, name: "Астрономические", hint: "рабочая темнота" },
    { h: -12, name: "Навигационные", hint: "звёзды есть, пыль Млечного Пути слабая" },
    { h: -6, name: "Гражданские", hint: "фон ещё светлый" }
  ];

  function mod(a, n) {
    return ((a % n) + n) % n;
  }

  function wrap180(x) {
    return mod(x + 180, 360) - 180;
  }

  function julian(y, m, day, hour) {
    var Y = y;
    var M = m;
    if (M <= 2) {
      Y -= 1;
      M += 12;
    }
    var A = Math.floor(Y / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + day + hour / 24 + B - 1524.5;
  }

  function solar(jd) {
    var T = (jd - 2451545.0) / 36525.0;
    var L0 = mod(280.46646 + 36000.76983 * T + 0.0003032 * T * T, 360);
    var M = mod(357.52911 + 35999.05029 * T - 0.0001537 * T * T, 360);
    var Mr = M * Math.PI / 180;
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr)
      + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
      + 0.000289 * Math.sin(3 * Mr);
    var omega = 125.04 - 1934.136 * T;
    var lam = mod(L0 + C - 0.00569 - 0.00478 * Math.sin(omega * Math.PI / 180), 360);
    var eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    var eps = eps0 + 0.00256 * Math.cos(omega * Math.PI / 180);
    var lamR = lam * Math.PI / 180;
    var epsR = eps * Math.PI / 180;
    var ra = Math.atan2(Math.cos(epsR) * Math.sin(lamR), Math.cos(lamR)) * 180 / Math.PI;
    if (ra < 0) ra += 360;
    return {
      dec: Math.asin(Math.sin(epsR) * Math.sin(lamR)) * 180 / Math.PI,
      eot: 4 * wrap180(L0 - ra)
    };
  }

  /* side +1 — вечер (после полудня), −1 — утро. Часы UT от начала календарных суток y-m-d. */
  function crossingUT(y, m, d, phi, lam, h, side) {
    var ut = 12 - lam / 15;
    var i;
    for (i = 0; i < 6; i++) {
      var sun = solar(julian(y, m, d, ut));
      var pr = phi * Math.PI / 180;
      var dr = sun.dec * Math.PI / 180;
      var denom = Math.cos(pr) * Math.cos(dr);
      if (Math.abs(denom) < 1e-8) return null;
      var cosH = (Math.sin(h * Math.PI / 180) - Math.sin(pr) * Math.sin(dr)) / denom;
      if (cosH > 1 || cosH < -1) return null;
      var Hhrs = Math.acos(cosH) * 180 / Math.PI / 15;
      var noon = 12 - lam / 15 - sun.eot / 60;
      ut = noon + side * Hhrs;
    }
    return ut;
  }

  function addDays(y, m, d, n) {
    var dt = new Date(Date.UTC(y, m - 1, d + n));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }

  function eventMs(y, m, d, phi, lam, tz, h, side) {
    var ut = crossingUT(y, m, d, phi, lam, h, side);
    if (ut == null || !isFinite(ut)) return null;
    return Date.UTC(y, m - 1, d) + (ut + tz) * 3600000;
  }

  function localNoonMs(y, m, d, lam, tz) {
    var ut = 12 - lam / 15;
    var i;
    for (i = 0; i < 4; i++) {
      var sun = solar(julian(y, m, d, ut));
      ut = 12 - lam / 15 - sun.eot / 60;
    }
    return Date.UTC(y, m - 1, d) + (ut + tz) * 3600000;
  }

  function extremumAlt(y, m, d, phi, lam, hourAngle) {
    var ut = 12 - lam / 15;
    var sun;
    var i;
    for (i = 0; i < 4; i++) {
      sun = solar(julian(y, m, d, ut));
      ut = 12 - lam / 15 - sun.eot / 60;
    }
    if (hourAngle === 180) sun = solar(julian(y, m, d, ut + 12));
    var pr = phi * Math.PI / 180;
    var dr = sun.dec * Math.PI / 180;
    var cH = hourAngle === 180 ? -1 : 1;
    return Math.asin(Math.sin(pr) * Math.sin(dr) + Math.cos(pr) * Math.cos(dr) * cH) * 180 / Math.PI;
  }

  /* Ночь, которая начинается после полудня выбранной даты. */
  function nightSpan(y, m, d, phi, lam, tz, h) {
    var noon = localNoonMs(y, m, d, lam, tz);
    var next = addDays(y, m, d, 1);
    var nextNoon = localNoonMs(next.y, next.m, next.d, lam, tz);
    var start = null;
    var k;
    for (k = -1; k <= 1; k++) {
      var p = addDays(y, m, d, k);
      var ms = eventMs(p.y, p.m, p.d, phi, lam, tz, h, 1);
      if (ms != null && ms >= noon && ms < nextNoon) start = ms;
    }
    if (start == null) {
      return {
        start: null,
        end: null,
        midnight: extremumAlt(y, m, d, phi, lam, 180),
        noon: extremumAlt(y, m, d, phi, lam, 0)
      };
    }
    var end = null;
    for (k = 0; k <= 2; k++) {
      var q = addDays(y, m, d, k);
      var morning = eventMs(q.y, q.m, q.d, phi, lam, tz, h, -1);
      if (morning != null && morning > start && (end == null || morning < end)) end = morning;
    }
    return { start: start, end: end, midnight: null };
  }

  function euOffset(y, m, d) {
    function lastSunday(year, month) {
      var last = new Date(Date.UTC(year, month, 0));
      return last.getUTCDate() - last.getUTCDay();
    }
    var cur = Date.UTC(y, m - 1, d);
    var start = Date.UTC(y, 2, lastSunday(y, 3));
    var end = Date.UTC(y, 9, lastSunday(y, 10));
    return cur >= start && cur <= end ? 2 : 1;
  }

  function roundMin(ms) {
    return Math.round(ms / 60000) * 60000;
  }

  function fmtHM(ms) {
    var d = new Date(roundMin(ms));
    var hh = d.getUTCHours();
    var mm = d.getUTCMinutes();
    return (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
  }

  function fmtDay(ms) {
    var d = new Date(roundMin(ms));
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()];
  }

  function fmtDur(ms) {
    var m = Math.round(Math.abs(ms) / 60000);
    var h = Math.floor(m / 60);
    var min = m % 60;
    if (h <= 0) return min + " мин";
    if (min === 0) return h + " ч";
    return h + " ч " + min + " мин";
  }

  function fmtDeg(x) {
    var v = Math.round(x * 10) / 10;
    return (v > 0 ? "+" : "") + String(v).replace("-", "−").replace(".", ",") + "°";
  }

  function mount() {
    var form = document.getElementById("twilight-calc");
    if (!form || form.getAttribute("data-ready")) return;
    form.setAttribute("data-ready", "1");
    var dateEl = document.getElementById("twDate");
    var latEl = document.getElementById("twLat");
    var lonEl = document.getElementById("twLon");
    var tzEl = document.getElementById("twTz");
    var out = document.getElementById("twOut");
    if (!dateEl || !latEl || !lonEl || !tzEl || !out) return;

    var now = new Date();
    var today = now.getFullYear() + "-"
      + (now.getMonth() + 1 < 10 ? "0" : "") + (now.getMonth() + 1) + "-"
      + (now.getDate() < 10 ? "0" : "") + now.getDate();
    if (!dateEl.value) dateEl.value = today;

    function read() {
      var parts = (dateEl.value || "").split("-");
      if (parts.length !== 3) return null;
      var y = parseInt(parts[0], 10);
      var m = parseInt(parts[1], 10);
      var d = parseInt(parts[2], 10);
      var phi = parseFloat(String(latEl.value).replace(",", "."));
      var lam = parseFloat(String(lonEl.value).replace(",", "."));
      var tz = parseFloat(String(tzEl.value).replace(",", "."));
      if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return { error: "Укажите дату." };
      if (!isFinite(phi) || phi <= -90 || phi >= 90) return { error: "Широта от −89,9° до 89,9°. Север — плюс." };
      if (!isFinite(lam) || lam < -180 || lam > 180) return { error: "Долгота от −180° до 180°. Восток — плюс." };
      if (!isFinite(tz) || tz < -12 || tz > 14) return { error: "Пояс — часы от UTC, обычно от −12 до +14." };
      return { y: y, m: m, d: d, phi: phi, lam: lam, tz: tz };
    }

    function render() {
      var data = read();
      out.textContent = "";
      if (!data) return;
      if (data.error) {
        var err = document.createElement("p");
        err.className = "twcalc-msg";
        err.textContent = data.error;
        out.appendChild(err);
        return;
      }
      LEVELS.forEach(function (level, idx) {
        var span = nightSpan(data.y, data.m, data.d, data.phi, data.lam, data.tz, level.h);
        var row = document.createElement("div");
        row.className = "tw-row" + (idx === 0 ? " tw-main" : "");
        var name = document.createElement("div");
        name.className = "tw-name";
        name.textContent = level.name + "  " + level.h + "°";
        var value = document.createElement("div");
        value.className = "tw-value";
        if (span.start != null && span.end != null) {
          var when = fmtHM(span.start) + " → " + fmtHM(span.end);
          var days = fmtDay(span.start) === fmtDay(span.end)
            ? fmtDay(span.start)
            : fmtDay(span.start) + " — " + fmtDay(span.end);
          value.textContent = when + "  ·  " + fmtDur(span.end - span.start);
          var sub = document.createElement("div");
          sub.className = "tw-sub";
          sub.textContent = days + " · " + level.hint;
          value.appendChild(sub);
        } else if (span.noon != null && span.noon < level.h) {
          value.textContent = "Солнце не поднимается до " + level.h + "°";
          var subDark = document.createElement("div");
          subDark.className = "tw-sub";
          subDark.textContent = "темно все эти сутки";
          value.appendChild(subDark);
        } else {
          value.textContent = "Солнце не опускается до " + level.h + "°";
          if (span.midnight != null && isFinite(span.midnight)) {
            var sub2 = document.createElement("div");
            sub2.className = "tw-sub";
            sub2.textContent = "в полночь высота около " + fmtDeg(span.midnight);
            value.appendChild(sub2);
          }
        }
        row.appendChild(name);
        row.appendChild(value);
        out.appendChild(row);
      });
    }

    function applyPreset(preset) {
      form.setAttribute("data-preset", preset);
      if (preset === "60") {
        latEl.value = "60";
        lonEl.value = "30.3";
        tzEl.value = "3";
      } else {
        latEl.value = "52.4";
        lonEl.value = "4.9";
        var parts = (dateEl.value || "").split("-");
        if (parts.length === 3) {
          tzEl.value = String(euOffset(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10)));
        }
      }
      render();
    }

    Array.prototype.forEach.call(form.querySelectorAll("[data-preset]"), function (btn) {
      btn.addEventListener("click", function () {
        applyPreset(btn.getAttribute("data-preset"));
      });
    });
    ["input", "change"].forEach(function (ev) {
      latEl.addEventListener(ev, function () { form.setAttribute("data-preset", ""); render(); });
      lonEl.addEventListener(ev, function () { form.setAttribute("data-preset", ""); render(); });
      tzEl.addEventListener(ev, function () { form.setAttribute("data-preset", ""); render(); });
    });
    dateEl.addEventListener("change", function () {
      if (form.getAttribute("data-preset") === "52") applyPreset("52");
      else render();
    });
    render();
  }

  var api = {
    mount: mount,
    nightSpan: nightSpan,
    crossingUT: crossingUT,
    euOffset: euOffset,
    fmtHM: fmtHM,
    fmtDay: fmtDay
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AstroTwilight = api;
})(typeof window !== "undefined" ? window : this);
