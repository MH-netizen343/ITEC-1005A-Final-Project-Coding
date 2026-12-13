/* GitHub Pages is static: a scheduled GitHub Action writes public/events.json (see .github/workflows/pages.yml). */
const EVENTS_URL = "events.json";
const categories = [
  {
    name: "Nightlife",
    image: "https://cdn.pixabay.com/photo/2016/11/29/06/17/audience-1867754_1280.jpg",
    source: "https://pixabay.com/photos/audience-band-celebration-concert-1867754/",
  },
  {
    name: "Seasonal",
    image: "https://cdn.pixabay.com/photo/2015/12/07/20/07/the-christmas-tree-1081321_1280.jpg",
    source: "https://pixabay.com/photos/christmas-tree-bell-1081321/",
  },
  {
    name: "Food & Drink",
    image: "https://cdn.pixabay.com/photo/2017/12/10/14/47/pizza-3010062_1280.jpg",
    source: "https://pixabay.com/photos/pizza-plate-food-cheese-lunch-3010062/",
  },
  {
    name: "Sporting Events",
    image: "https://cdn.pixabay.com/photo/2012/11/28/11/11/football-67701_1280.jpg",
    source: "https://pixabay.com/photos/football-quarterback-sport-player-67701/",
  },
  {
    name: "Business",
    image: "https://cdn.pixabay.com/photo/2020/02/18/08/35/finance-4858797_1280.jpg",
    source: "https://pixabay.com/photos/finance-bank-banking-business-4858797/",
  },
  {
    name: "Hobbies",
    image: "https://cdn.pixabay.com/photo/2016/06/02/03/47/knitting-1430153_1280.jpg",
    source: "https://pixabay.com/photos/knitting-knitting-needle-knit-1430153/",
  },
  {
    name: "Outdoors",
    image: "https://cdn.pixabay.com/photo/2019/05/18/14/42/jogging-4211946_1280.jpg",
    source: "https://pixabay.com/photos/jogging-fitness-jogger-movement-4211946/",
  },
  {
    name: "Free",
    image: "https://cdn.pixabay.com/photo/2016/10/09/19/19/coins-1726618_1280.jpg",
    source: "https://pixabay.com/photos/coins-banknotes-money-currency-1726618/",
  },
];
const $ = (id) => document.getElementById(id);
let events = [],
  selectedCategories = new Set(),
  expanded = false,
  query = "",
  draftQuery = "",
  locationChoice = "";
/* Slider maximums come from the largest price / distance among the loaded API events. */
const limits = { price: 100, distance: 50 };
const institutionCoords = {
  "Algonquin College": [45.349, -75.756],
  "Carleton University": [45.387, -75.696],
  "Collège La Cité": [45.458, -75.523],
  "University of Ottawa": [45.423, -75.683],
  "Saint Paul University": [45.413, -75.668],
  "Dominican University College": [45.427, -75.688],
};
/* Events.json is rebuilt daily, so drop anything that has finished since the last build. */
const todayOttawa = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
function isAttendableNow(e) {
  if (e.endsAt && Date.parse(e.endsAt) < Date.now()) return false;
  const last = e.endDate || e.date;
  return !!last && last >= todayOttawa();
}
const isMobile = () => window.matchMedia("(max-width:760px)").matches;

function dateLabel(d) {
  if (!d) return "Date to be announced";
  const v = String(d).slice(0, 10);
  return new Date(v + "T12:00:00").toLocaleDateString("en-CA", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
function escapeHtml(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
function safeUrl(u) {
  return /^https?:\/\//i.test(u || "") ? u : "";
}
function syncSearchControls() {
  document.querySelectorAll(".event-search").forEach((x) => (x.value = draftQuery));
  document.querySelectorAll(".institution-select").forEach((x) => (x.value = locationChoice));
}

/* ---------- Page switching ---------- */
document.querySelectorAll(".category-button").forEach(button => {
  button.addEventListener("click", () => {
    const selected = button.getAttribute("aria-pressed") === "true";

    button.setAttribute("aria-pressed", String(!selected));

    // Apply your category filter here.
  });
});

function openExplore() {
  if (!$("homePage").hidden) {
    $("homePage").hidden = true;
    $("explorePage").hidden = false;
    window.scrollTo(0, 0);
  }
  syncSearchControls();
  renderFilters();
  renderResults();
  updateProximityAvailability();
}
function openHome() {
  closePicker(false);
  setFiltersOpen(false);
  $("explorePage").hidden = true;
  $("homePage").hidden = false;
  window.scrollTo(0, 0);
  syncSearchControls();
}
function categoryButton(cat, home = false) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = home ? "category-card home-action" : "popular-category";
  if (home) b.innerHTML = `<img src="${cat.image}" alt=""><span>${cat.name}</span>`;
  else b.textContent = cat.name;
  b.addEventListener("click", () => {
    selectedCategories = new Set([cat.name]);
    openExplore();
    renderFilters();
    renderResults();
  });
  return b;
}

/* ---------- Distances and dynamic slider limits ---------- */
function haversineKm(a, b) {
  const r = 6371,
    rad = (x) => (x * Math.PI) / 180,
    dLat = rad(b[0] - a[0]),
    dLon = rad(b[1] - a[1]),
    x =
      Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}
function updateDistances() {
  const o = institutionCoords[locationChoice];
  events = events.map((e) => ({
    ...e,
    distance: o && e.lat != null && e.lon != null ? haversineKm(o, [e.lat, e.lon]) : null,
  }));
}
function setPrice(v) {
  $("priceRange").value = v;
  $("priceValue").value = Number(v).toFixed(2);
}
function setDistance(v) {
  $("distanceRange").value = v;
  $("distanceValue").textContent = Number($("distanceRange").value).toFixed(1) + " Km";
}
function updateLimits() {
  const prices = events.map((e) => e.price).filter((p) => typeof p === "number" && isFinite(p));
  limits.price = prices.length
    ? Number((Math.ceil(Math.max(...prices) * 100) / 100).toFixed(2))
    : 0;
  const pr = $("priceRange"),
    pv = $("priceValue");
  pr.min = 0;
  pr.max = limits.price;
  pr.step = 0.01;
  pv.min = 0;
  pv.max = limits.price;
  pv.step = 0.01;
  pr.disabled = limits.price === 0;
  if ($("anyPrice").checked) setPrice(limits.price);
  else setPrice(Math.min(Number(pr.value) || 0, limits.price));

  const dists = events.map((e) => e.distance).filter((d) => d != null && isFinite(d));
  limits.distance = dists.length
    ? Math.max(0.1, Number((Math.ceil(Math.max(...dists) * 10) / 10).toFixed(1)))
    : 1;
  const dr = $("distanceRange");
  dr.min = 0.1;
  dr.max = limits.distance;
  dr.step = 0.1;
  if ($("anyDistance").checked) setDistance(limits.distance);
  else setDistance(Math.min(Number(dr.value) || limits.distance, limits.distance));
}
function updateProximityAvailability() {
  const enabled = !!institutionCoords[locationChoice];
  document.querySelector(".proximity-filter").classList.toggle("is-disabled", !enabled);
  if (!enabled) {
    $("anyDistance").checked = true;
    $("withinOne").checked = false;
    $("closestFirst").checked = false;
    setDistance(limits.distance);
  }
  ["anyDistance", "distanceRange", "withinOne", "closestFirst"].forEach(
    (id) => ($(id).disabled = !enabled),
  );
  $("proximityHelp").textContent = enabled
    ? `Distances measured from ${locationChoice}.`
    : "Enter a location to filter results.";
}

/* ---------- Home ---------- */
function weekEvents() {
  const now = new Date(),
    monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const next = new Date(monday);
  next.setDate(monday.getDate() + 7);
  return events.filter((e) => {
    const d = new Date(`${e.date}T12:00:00`);
    return d >= monday && d < next;
  });
}
function imageHtml(e, blankClass) {
  return e.image
    ? `<img src="${escapeHtml(e.image)}" alt="" loading="lazy">`
    : `<div class="${blankClass}" aria-hidden="true"></div>`;
}
function linkOrBox(e, className) {
  const url = safeUrl(e.url),
    el = document.createElement(url ? "a" : "div");
  el.className = className;
  if (url) {
    el.href = url;
    el.target = "_blank";
    el.rel = "noopener noreferrer";
  }
  return el;
}
function renderHome() {
  const grid = $("homeCategories");
  grid.innerHTML = "";
  categories.forEach((c) => grid.append(categoryButton(c, true)));
  const pool = weekEvents().sort(() => Math.random() - 0.5),
    count = Math.min(6, pool.length - (pool.length % 2)),
    up = pool.slice(0, count),
    wrap = $("upcomingGrid");
  wrap.innerHTML = "";
  if (!up.length) {
    wrap.innerHTML = '<p class="no-upcoming">No upcoming events are available this week.</p>';
    return;
  }
  up.forEach((e) => {
    const c = linkOrBox(e, "upcoming-card home-action");
    c.innerHTML = `${e.image ? `<img src="${escapeHtml(e.image)}" alt="">` : ""}<span class="event-caption">${escapeHtml(e.name)}<small>${e.dateNote ? escapeHtml(e.dateNote) : dateLabel(e.date)}</small></span>`;
    wrap.append(c);
  });
}

/* ---------- Filters ---------- */
function renderFilters() {
  const wrap = $("categoryFilters");
  if (!wrap) return;
  wrap.innerHTML = "";
  categories.slice(0, expanded ? 8 : 4).forEach((c) => {
    const label = document.createElement("label");
    label.className = "check-row";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = selectedCategories.has(c.name);
    input.addEventListener("change", () => {
      input.checked ? selectedCategories.add(c.name) : selectedCategories.delete(c.name);
      renderResults();
    });
    label.append(input, document.createTextNode(c.name));
    wrap.append(label);
  });
  $("viewMore").textContent = expanded ? "View Less" : "View More Categories";
}
function activeFilters() {
  return (
    selectedCategories.size > 0 ||
    $("dateStart").value ||
    $("dateEnd").value ||
    !$("anyPrice").checked ||
    $("freeOnly").checked ||
    $("priceHigh").checked ||
    $("priceLow").checked ||
    !$("anyDistance").checked ||
    $("withinOne").checked ||
    $("closestFirst").checked
  );
}
function eventMatchesCategories(e) {
  if (!selectedCategories.size) return true;
  const list = Array.isArray(e.categories) ? e.categories : [e.category].filter(Boolean);
  return [...selectedCategories].every((c) => list.includes(c));
}
function renderResults() {
  if (!$("eventResults")) return;
  let list = [...events];
  if (query.trim())
    list = list.filter((e) =>
      (e.name + " " + e.location + " " + e.host + " " + e.category)
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
  list = list.filter(eventMatchesCategories);
  const s = $("dateStart").value,
    t = $("dateEnd").value;
  if (s) list = list.filter((e) => e.date >= s);
  if (t) list = list.filter((e) => e.date <= t);
  if ($("freeOnly").checked) list = list.filter((e) => e.price === 0);
  else if (!$("anyPrice").checked)
    list = list.filter((e) => e.price !== null && e.price <= Number($("priceValue").value || 0));
  if ($("withinOne").checked) list = list.filter((e) => e.distance !== null && e.distance <= 1);
  else if (!$("anyDistance").checked)
    list = list.filter(
      (e) => e.distance !== null && e.distance <= Number($("distanceRange").value),
    );
  if ($("priceHigh").checked) list.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
  if ($("priceLow").checked) list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if ($("closestFirst").checked)
    list.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  const msg = $("emptyMessage"),
    popular = $("popularCategories"),
    results = $("eventResults");
  results.innerHTML = "";
  popular.innerHTML = "";
  if (!list.length) {
    msg.hidden = false;
    if (query.trim() && !activeFilters()) {
      msg.textContent = `No results for ${query}. Try different keywords, or explore popular categories below.`;
      popular.hidden = false;
      categories.forEach((c) => popular.append(categoryButton(c, false)));
    } else {
      msg.textContent =
        "We couldn’t find any events with your current filters. Adjust or reset your filters to find events.";
      popular.hidden = true;
    }
  } else {
    msg.hidden = true;
    popular.hidden = true;
    list.forEach((e) => results.append(makeEventCard(e)));
  }
}
function makeEventCard(e) {
  const a = linkOrBox(e, "event-card");
  a.innerHTML = `${imageHtml(e, "event-img-blank")}<div class="event-main"><h3>${escapeHtml(e.name)}</h3><p>${e.dateNote ? escapeHtml(e.dateNote) : dateLabel(e.date)}</p><p>At: ${escapeHtml(e.location)}</p><p>By: ${escapeHtml(e.host)}</p></div><div class="event-price">Price:<br>${e.price === 0 ? "Free" : e.price == null ? "Price unavailable" : "CA$" + Number(e.price).toFixed(2)}</div>`;
  return a;
}

/* ---------- Left / Right arrows: swap between filters and event list ---------- */
const ARROW_SWAP_SKIP =
  'textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])';

function focusFilters() {
  const panel = $("filtersPanel");
  if (isMobile()) setFiltersOpen(true);
  const target = [
    ...panel.querySelectorAll(
      "input:not([type=hidden]):not(:disabled), button:not(:disabled), select:not(:disabled)",
    ),
  ].find((el) => !el.classList.contains("filters-close") && el.getClientRects().length);
  (target || panel).focus();
}

function focusEventList() {
  if (isMobile()) setFiltersOpen(false);
  const target = document.querySelector("#eventResults a.event-card") || $("resultsColumn");
  target.focus();
  target.scrollIntoView({ block: "nearest" });
}

function handleArrowSwap(e) {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if ($("explorePage").hidden || !picker.el.hidden) return;
  // Leave arrows alone where they edit or move a value (text boxes, dropdowns, sliders).
  const t = e.target;
  if (t instanceof Element && t.closest(ARROW_SWAP_SKIP)) return;
  e.preventDefault();
  if (e.key === "ArrowLeft") focusFilters();
  else focusEventList();
}

/* ---------- Mobile filter drawer ---------- */
function setFiltersOpen(open) {
  const panel = $("filtersPanel");
  if (!panel) return;
  const was = panel.classList.contains("open");
  panel.classList.toggle("open", open);
  $("filtersBackdrop").hidden = !open;
  $("filtersToggle").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("no-scroll", open && isMobile());
  if (open && !was) $("filtersClose").focus();
  if (!open && was && isMobile()) $("filtersToggle").focus();
}

/* ---------- Date range picker ---------- */
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const pad = (n) => String(n).padStart(2, "0");
const isoDate = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parseISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return isoDate(d.getFullYear(), d.getMonth(), d.getDate());
};
const fmtShort = (s) =>
  parseISO(s).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
const monthIndex = (v) => v.y * 12 + v.m;
const picker = {
  el: null,
  start: "",
  end: "",
  tmpStart: "",
  tmpEnd: "",
  hover: "",
  view: { y: 0, m: 0 },
  min: "",
  max: "",
};
const chevron = (dir) =>
  `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="${dir === "l" ? "M23 11l-9 9 9 9" : "M17 11l9 9-9 9"}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function initPickerBounds() {
  const t = new Date();
  picker.min = isoDate(t.getFullYear(), t.getMonth(), t.getDate());
  const m = new Date(t);
  m.setFullYear(m.getFullYear() + 1);
  picker.max = isoDate(m.getFullYear(), m.getMonth(), m.getDate());
}
function pickerPresets() {
  const t = picker.min,
    d = parseISO(t),
    dow = d.getDay(),
    monthEnd = (y, m) => isoDate(y, m, new Date(y, m + 1, 0).getDate());
  const wkStart = dow === 0 ? t : addDays(t, 6 - dow),
    wkEnd = dow === 0 ? t : addDays(wkStart, 1);
  const nm = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const list = [
    { label: "Today", s: t, e: t },
    { label: "Tomorrow", s: addDays(t, 1), e: addDays(t, 1) },
    { label: "This Weekend", s: wkStart, e: wkEnd },
    { label: "Next 7 Days", s: t, e: addDays(t, 6) },
    { label: "Next 30 Days", s: t, e: addDays(t, 29) },
    { label: "This Month", s: t, e: monthEnd(d.getFullYear(), d.getMonth()) },
    {
      label: "Next Month",
      s: isoDate(nm.getFullYear(), nm.getMonth(), 1),
      e: monthEnd(nm.getFullYear(), nm.getMonth()),
    },
  ];
  return list
    .filter((p) => p.s <= picker.max)
    .map((p) => ({ ...p, e: p.e > picker.max ? picker.max : p.e }));
}
function dayDisabled(s) {
  return s < picker.min || s > picker.max;
}
function dayClass(s) {
  const cls = [],
    a = picker.tmpStart,
    b = picker.tmpEnd || (a ? picker.hover : "");
  if (s === picker.min) cls.push("today");
  if (a && b) {
    const lo = a < b ? a : b,
      hi = a < b ? b : a;
    if (s === lo) cls.push("start");
    if (s === hi) cls.push("end");
    if (s > lo && s < hi) cls.push("in-range");
  } else if (a && s === a) cls.push("start", "end");
  return cls.join(" ");
}
function paintDays() {
  picker.el.querySelectorAll(".drp-day").forEach((b) => {
    b.className = "drp-day " + dayClass(b.dataset.date);
  });
}
function calHtml(v, side) {
  const first = new Date(v.y, v.m, 1),
    days = new Date(v.y, v.m + 1, 0).getDate(),
    lead = first.getDay();
  const title = first.toLocaleDateString("en-CA", { month: "long", year: "numeric" });
  const minV = { y: parseISO(picker.min).getFullYear(), m: parseISO(picker.min).getMonth() },
    maxV = { y: parseISO(picker.max).getFullYear(), m: parseISO(picker.max).getMonth() };
  const prev = `<button type="button" class="drp-nav drp-prev" aria-label="Previous month" ${monthIndex(v) <= monthIndex(minV) ? "disabled" : ""}>${chevron("l")}</button>`;
  const next = `<button type="button" class="drp-nav drp-next ${side}" aria-label="Next month" ${monthIndex(v) >= monthIndex(maxV) ? "disabled" : ""}>${chevron("r")}</button>`;
  let cells = WEEKDAYS.map((w) => `<span class="drp-dow">${w}</span>`).join("");
  for (let i = 0; i < lead; i++) cells += "<span></span>";
  for (let d = 1; d <= days; d++) {
    const s = isoDate(v.y, v.m, d),
      label = parseISO(s).toLocaleDateString("en-CA", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    cells += `<button type="button" class="drp-day ${dayClass(s)}" data-date="${s}" aria-label="${label}" ${dayDisabled(s) ? "disabled" : ""}>${d}</button>`;
  }
  const head =
    side === "left"
      ? `${prev}<div class="drp-title">${title}</div>${next}`
      : `<span class="drp-nav-spacer"></span><div class="drp-title">${title}</div>${next}`;
  return `<div class="drp-cal ${side}"><div class="drp-cal-head">${head}</div><div class="drp-grid">${cells}</div></div>`;
}
function renderPicker(focusSel) {
  const left = picker.view,
    rightDate = new Date(left.y, left.m + 1, 1),
    right = { y: rightDate.getFullYear(), m: rightDate.getMonth() };
  const a = picker.tmpStart,
    b = picker.tmpEnd;
  const summary = a
    ? b && b !== a
      ? `${fmtShort(a)} – ${fmtShort(b)}`
      : b
        ? fmtShort(a)
        : `${fmtShort(a)} – select end date`
    : "Select a start date";
  picker.el.innerHTML =
    `<div class="drp-ranges">${pickerPresets()
      .map(
        (p) =>
          `<button type="button" class="drp-range${p.s === a && p.e === (b || a) && a ? " active" : ""}" data-s="${p.s}" data-e="${p.e}">${p.label}</button>`,
      )
      .join("")}</div>` +
    `<div class="drp-main"><div class="drp-cals">${calHtml(left, "left")}${calHtml(right, "right")}</div><div class="drp-foot"><span class="drp-summary">${summary}</span><div class="drp-actions"><button type="button" class="special-button drp-cancel">Cancel</button><button type="button" class="special-button drp-apply" ${a ? "" : "disabled"}>Apply</button></div></div></div>`;
  if (focusSel) picker.el.querySelector(focusSel)?.focus();
}
function positionPicker() {
  const el = picker.el;
  if (isMobile()) {
    el.style.left = "";
    el.style.top = "";
    return;
  }
  const r = $("chooseDates").getBoundingClientRect(),
    w = el.offsetWidth,
    h = el.offsetHeight;
  let left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12)),
    top = r.bottom + 8;
  if (top + h > window.innerHeight - 12) top = Math.max(12, window.innerHeight - h - 12);
  el.style.left = left + "px";
  el.style.top = top + "px";
}
function openPicker() {
  picker.tmpStart = picker.start;
  picker.tmpEnd = picker.end;
  picker.hover = "";
  const base = parseISO(picker.start || picker.min);
  picker.view = { y: base.getFullYear(), m: base.getMonth() };
  $("drpBackdrop").hidden = false;
  picker.el.hidden = false;
  renderPicker();
  positionPicker();
  $("chooseDates").setAttribute("aria-expanded", "true");
  (
    picker.el.querySelector(".drp-day.start:not(:disabled)") ||
    picker.el.querySelector(".drp-day.today:not(:disabled)") ||
    picker.el.querySelector(".drp-day:not(:disabled)")
  )?.focus();
}
function closePicker(restoreFocus = true) {
  if (picker.el.hidden) return;
  picker.el.hidden = true;
  $("drpBackdrop").hidden = true;
  $("chooseDates").setAttribute("aria-expanded", "false");
  if (restoreFocus) $("chooseDates").focus();
}
function updateDateDisplay() {
  const t = $("dateDisplay");
  t.textContent = !picker.start
    ? "Any date"
    : picker.end && picker.end !== picker.start
      ? `${fmtShort(picker.start)} – ${fmtShort(picker.end)}`
      : fmtShort(picker.start);
}
function applyDates(start, end) {
  picker.start = start;
  picker.end = end;
  $("dateStart").value = start;
  $("dateEnd").value = end;
  updateDateDisplay();
  renderResults();
}
function onPickerClick(ev) {
  const t = ev.target,
    day = t.closest(".drp-day"),
    range = t.closest(".drp-range"),
    nav = t.closest(".drp-nav");
  if (day && !day.disabled) {
    const s = day.dataset.date;
    if (!picker.tmpStart || picker.tmpEnd) {
      picker.tmpStart = s;
      picker.tmpEnd = "";
    } else if (s < picker.tmpStart) {
      picker.tmpEnd = picker.tmpStart;
      picker.tmpStart = s;
    } else picker.tmpEnd = s;
    picker.hover = "";
    renderPicker(`[data-date="${s}"]`);
    return;
  }
  if (range) {
    picker.tmpStart = range.dataset.s;
    picker.tmpEnd = range.dataset.e;
    picker.hover = "";
    const d = parseISO(picker.tmpStart);
    picker.view = { y: d.getFullYear(), m: d.getMonth() };
    renderPicker(`.drp-range[data-s="${range.dataset.s}"][data-e="${range.dataset.e}"]`);
    return;
  }
  if (nav && !nav.disabled) {
    const dir = nav.classList.contains("drp-prev") ? -1 : 1,
      d = new Date(picker.view.y, picker.view.m + dir, 1);
    picker.view = { y: d.getFullYear(), m: d.getMonth() };
    renderPicker(dir < 0 ? ".drp-prev" : isMobile() ? ".drp-next.left" : ".drp-next.right");
    if (picker.el.querySelector(dir < 0 ? ".drp-prev" : ".drp-next.right")?.disabled)
      picker.el.querySelector(".drp-day:not(:disabled)")?.focus();
    return;
  }
  if (t.closest(".drp-cancel")) {
    closePicker();
    return;
  }
  if (t.closest(".drp-apply") && picker.tmpStart) {
    applyDates(picker.tmpStart, picker.tmpEnd || picker.tmpStart);
    closePicker();
  }
}
function onPickerHover(ev) {
  const day = ev.target.closest(".drp-day");
  if (!day || day.disabled || !picker.tmpStart || picker.tmpEnd) return;
  if (picker.hover !== day.dataset.date) {
    picker.hover = day.dataset.date;
    paintDays();
  }
}
function initPicker() {
  picker.el = $("drp");
  initPickerBounds();
  picker.el.addEventListener("click", onPickerClick);
  picker.el.addEventListener("mouseover", onPickerHover);
  $("drpBackdrop").addEventListener("click", () => closePicker());
  $("chooseDates").addEventListener("click", () =>
    picker.el.hidden ? openPicker() : closePicker(),
  );
  window.addEventListener("resize", () => {
    if (!picker.el.hidden) positionPicker();
  });
  updateDateDisplay();
}

/* ---------- Data loading ---------- */
async function loadLiveEvents() {
  const status = $("attributionStatus");
  if (status) status.textContent = "Loading Ottawa events…";
  try {
    const r = await fetch(new URL(EVENTS_URL, document.baseURI), { cache: "no-cache" });
    if (!r.ok) throw new Error(`events.json returned ${r.status}`);
    const d = await r.json();
    events = (Array.isArray(d.events) ? d.events : []).filter(isAttendableNow);
    updateDistances();
    updateLimits();
    renderHome();
    renderResults();
    const when = d.generatedAt
      ? new Date(d.generatedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })
      : "";
    if (status)
      status.textContent = `Ottawa-only listings · ${events.length} verified events · ${(d.providers || []).filter((p) => p.ok && p.count > 0).length} sources${when ? " · updated " + when : ""}`;
  } catch (e) {
    events = [];
    updateLimits();
    renderHome();
    renderResults();
    if (status) status.textContent = `Could not load events: ${e.message}`;
  }
}
function submitSearch(form) {
  const input = form.querySelector(".event-search"),
    select = form.querySelector(".institution-select");
  draftQuery = input.value.trim();
  query = draftQuery;
  locationChoice = select.value;
  syncSearchControls();
  updateDistances();
  updateLimits();
  openExplore();
}

/* ---------- Init ---------- */
function init() {
  initPicker();
  renderHome();
  loadLiveEvents();
  document.querySelectorAll("[data-search-form]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submitSearch(form);
    });
    const input = form.querySelector(".event-search"),
      select = form.querySelector(".institution-select");

    input.addEventListener("input", () => {
      draftQuery = input.value;
      document.querySelectorAll(".event-search").forEach((x) => {
        if (x !== input) x.value = draftQuery;
      });
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitSearch(form);
      }
    });
    select.addEventListener("change", () => {
      locationChoice = select.value;
      syncSearchControls();
      if (!$("explorePage").hidden) {
        updateDistances();
        updateLimits();
        updateProximityAvailability();
        renderResults();
      } else openExplore();
    });
  });
  document.querySelectorAll("[data-home]").forEach((x) =>
    x.addEventListener("click", (e) => {
      e.preventDefault();
      openHome();
    }),
  );
  $("viewMore").addEventListener("click", () => {
    expanded = !expanded;
    renderFilters();
  });

  $("anyPrice").addEventListener("change", () => {
    if ($("anyPrice").checked) {
      $("freeOnly").checked = false;
      setPrice(limits.price);
    }
    renderResults();
  });
  $("freeOnly").addEventListener("change", () => {
    if ($("freeOnly").checked) {
      $("anyPrice").checked = false;
      setPrice(0);
    }
    renderResults();
  });
  $("priceRange").addEventListener("input", () => {
    $("anyPrice").checked = false;
    $("freeOnly").checked = false;
    $("priceValue").value = Number($("priceRange").value).toFixed(2);
    renderResults();
  });
  const commitPrice = () => {
    const v = Math.min(Math.max(0, Number($("priceValue").value) || 0), limits.price);
    setPrice(v);
    $("anyPrice").checked = false;
    $("freeOnly").checked = false;
    renderResults();
  };
  $("priceValue").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitPrice();
    }
  });
  $("priceValue").addEventListener("change", commitPrice);
  $("priceHigh").addEventListener("change", () => {
    if ($("priceHigh").checked) $("priceLow").checked = false;
    renderResults();
  });
  $("priceLow").addEventListener("change", () => {
    if ($("priceLow").checked) $("priceHigh").checked = false;
    renderResults();
  });

  $("anyDistance").addEventListener("change", () => {
    if ($("anyDistance").checked) {
      $("withinOne").checked = false;
      setDistance(limits.distance);
    }
    renderResults();
  });
  $("distanceRange").addEventListener("input", () => {
    $("anyDistance").checked = false;
    $("withinOne").checked = false;
    setDistance($("distanceRange").value);
    renderResults();
  });
  $("withinOne").addEventListener("change", () => {
    if ($("withinOne").checked) {
      $("anyDistance").checked = false;
      setDistance(Math.min(1, limits.distance));
    }
    renderResults();
  });
  $("closestFirst").addEventListener("change", renderResults);

  $("clearFilters").addEventListener("click", () => {
    selectedCategories.clear();
    expanded = false;
    applyDates("", "");
    $("anyPrice").checked = true;
    $("freeOnly").checked = false;
    setPrice(limits.price);
    $("priceHigh").checked = false;
    $("priceLow").checked = false;
    $("anyDistance").checked = true;
    setDistance(limits.distance);
    $("withinOne").checked = false;
    $("closestFirst").checked = false;
    renderFilters();
    renderResults();
  });

  $("filtersToggle").addEventListener("click", () => setFiltersOpen(true));
  $("filtersClose").addEventListener("click", () => setFiltersOpen(false));
  $("filtersBackdrop").addEventListener("click", () => setFiltersOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!picker.el.hidden) closePicker();
    else setFiltersOpen(false);
  });
  document.addEventListener("keydown", handleArrowSwap);
  window.matchMedia("(max-width:760px)").addEventListener("change", (e) => {
    if (!e.matches) setFiltersOpen(false);
    if (!picker.el.hidden) positionPicker();
  });
}
init();
