// Collects events from OpenWeb Ninja Real-Time Events API (key: OPENWEBNINJA_API_KEY) and returns one normalized, Ottawa-only list:
// Events that have already ended are dropped, so only events that can still be attended remain.

const TIME_ZONE = "America/Toronto";
const OTTAWA_BOUNDARY_QUERY =
  "https://maps.ottawa.ca/arcgis/rest/services/WatershedSubwatershed/MapServer/2/query?where=1%3D1&outFields=NAME&returnGeometry=true&outSR=4326&f=geojson";

const first = (...values) =>
  values.find((v) => v !== undefined && v !== null && String(v).trim() !== "");
const toNumber = (v) =>
  v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);

/* ---------- Dates ---------- */
const todayInOttawa = () => new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

// Returns "YYYY-MM-DD" (the calendar day as written) or "" when the text is not a recognizable date.
function toDay(value) {
  if (!value) return "";
  const text = String(value).trim();
  let m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = text.match(/^(\d{4})(\d{2})(\d{2})(?!\d)/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const parsed = Date.parse(text);
  return Number.isNaN(parsed)
    ? ""
    : new Date(parsed).toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}
const toInstant = (value) => {
  const ms = Date.parse(String(value ?? ""));
  return Number.isNaN(ms) || !/[zZ]|[+-]\d{2}:?\d{2}$/.test(String(value))
    ? ""
    : new Date(ms).toISOString();
};

// An event is attendable when it has not finished yet. A multi-day event stays listed until its last day.
export function isAttendable(event, now = new Date(), today = todayInOttawa()) {
  const lastDay = event.endDate || event.date;
  if (!lastDay) return false;
  if (event.endsAt && Date.parse(event.endsAt) < now.getTime()) return false;
  return lastDay >= today;
}

/* ---------- Categories ---------- */
function classify(name = "", tags = []) {
  const s = `${name} ${tags.join(" ")}`.toLowerCase();
  if (/nightclub|dj|club|nightlife|bar|dance party/.test(s)) return "Nightlife";
  if (/food|drink|restaurant|culinary|tasting|coffee|pizza|market/.test(s)) return "Food & Drink";
  if (
    /sport|hockey|basketball|soccer|football|skate|run|marathon|outdoor/.test(s) &&
    !/hike|nature/.test(s)
  )
    return "Sporting Events";
  if (/business|network|career|conference|entrepreneur|professional/.test(s)) return "Business";
  if (
    /hobby|craft|workshop|game|puzzle|class|art|maker|theatre|film|literature|museum|dance/.test(s)
  )
    return "Hobbies";
  if (/hike|walk|park|nature|cycling|bike/.test(s)) return "Outdoors";
  if (/holiday|winter|summer|season|festival|fair|celebration|christmas|seasonal/.test(s))
    return "Seasonal";
  return "Free";
}

/* ---------- Ottawa-only check ---------- */
let boundaryCache;
function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || Number.EPSILON) + xi)
      inside = !inside;
  }
  return inside;
}
const pointInPolygon = (point, rings) =>
  rings?.length &&
  pointInRing(point, rings[0]) &&
  !rings.slice(1).some((r) => pointInRing(point, r));
const insideOttawa = (point, g) =>
  g.type === "Polygon"
    ? pointInPolygon(point, g.coordinates)
    : g.type === "MultiPolygon"
      ? g.coordinates.some((p) => pointInPolygon(point, p))
      : false;

async function getBoundary() {
  boundaryCache ??= (async () => {
    const response = await fetch(OTTAWA_BOUNDARY_QUERY);
    if (!response.ok) throw new Error(`Ottawa boundary service returned ${response.status}`);
    const geo = await response.json();
    const shapes = (geo.features || []).map((f) => f.geometry).filter(Boolean);
    if (!shapes.length) throw new Error("Ottawa boundary geometry was unavailable");
    return shapes;
  })();
  return boundaryCache;
}
function explicitlyOttawa(text = "") {
  const s = String(text).toLowerCase();
  if (/gatineau|qu[eé]bec|\bqc\b/.test(s)) return false;
  return /ottawa/.test(s);
}

/* ---------- Shared normalizer ---------- */
function normalize(raw, boundary) {
  const lat = toNumber(raw.lat);
  const lon = toNumber(raw.lon);
  const place = [raw.venue, raw.city, raw.region, raw.country, raw.address]
    .filter(Boolean)
    .join(", ");
  const hasPoint = lat !== null && lon !== null;
  let ok;
  if (boundary && hasPoint) ok = boundary.some((g) => insideOttawa([lon, lat], g));
  else ok = explicitlyOttawa(place) || raw.assumeOttawa === true;
  if (/gatineau|qu[eé]bec|\bqc\b/i.test(place) && !(boundary && hasPoint)) ok = false;
  if (!ok) return null;

  const date = toDay(raw.date);
  if (!date) return null;
  const endDate = toDay(raw.endDate);
  const name = String(raw.name || "").trim();
  if (!name) return null;
  return {
    id: String(raw.id || `${raw.source}-${name}-${date}`),
    name,
    date,
    endDate: endDate && endDate > date ? endDate : "",
    endsAt: raw.endsAt || "",
    location: raw.venue || "Ottawa, Ontario",
    host: raw.host || raw.source || "Event organizer",
    price: toNumber(raw.price),
    image: raw.image || "",
    url: raw.url || "",
    source: raw.source,
    lat,
    lon,
    category: raw.category || classify(name, raw.tags || []),
    distance: null,
  };
}

/* ---------- Provider: OpenWeb Ninja ---------- */
async function openWebNinja(env) {
  if (!env.OPENWEBNINJA_API_KEY) return [];
  const params = new URLSearchParams({ query: "events in Ottawa, Ontario, Canada" });
  const response = await fetch(
    `https://api.openwebninja.com/realtime-events-data/search-events?${params}`,
    {
      headers: { "x-api-key": env.OPENWEBNINJA_API_KEY },
    },
  );
  if (!response.ok) throw new Error(`OpenWeb Ninja returned ${response.status}`);
  const data = await response.json();
  const list = Array.isArray(data)
    ? data
    : data.events || data.data || data.results || data.items || [];
  return list.map((e) => {
    const v = e.venue || {};
    return {
      id: e.event_id || e.id,
      name: e.name || e.title,
      date: first(e.start_time, e.start_time_utc, e.date), // start_time is local time; UTC could shift the day
      endDate: first(e.end_time, e.end_time_utc),
      endsAt: toInstant(e.end_time_utc),
      venue: v.full_address || v.address || v.name || e.location,
      city: v.city || e.city,
      region: v.state || v.region,
      country: v.country,
      host: e.publisher || e.organizer || "Event organizer",
      price: null,
      image: e.thumbnail || e.image,
      url: e.ticket_links?.[0]?.link || e.link || e.url,
      source: "OpenWeb Ninja",
      lat: toNumber(first(v.latitude, e.latitude)),
      lon: toNumber(first(v.longitude, e.longitude)),
      tags: e.tags || [],
    };
  });
}

/* ---------- Combine ---------- */
export async function collectEvents(env = process.env) {
  const tasks = [
    ["OpenWeb Ninja", () => openWebNinja(env)],
  ];
  const settled = await Promise.allSettled(tasks.map(([, run]) => run()));
  const errors = [];
  if (!env.OPENWEBNINJA_API_KEY)
    errors.push({
      source: "OpenWeb Ninja",
      message: "OPENWEBNINJA_API_KEY is not set, so OpenWeb Ninja was skipped.",
    });
  const raw = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") raw.push(...r.value);
    else errors.push({ source: tasks[i][0], message: r.reason?.message || "Request failed" });
  });

  let boundary = null;
  try {
    boundary = await getBoundary();
  } catch (e) {
    errors.push({
      source: "Ottawa municipal boundary",
      message: `${e.message}; using address text instead of map boundary`,
    });
  }

  const now = new Date();
  const today = todayInOttawa();
  const seen = new Set();
  const counts = new Map();
  const events = raw
    .map((e) => normalize(e, boundary))
    .filter(Boolean)
    .filter((e) => isAttendable(e, now, today))
    .filter((e) => {
      const key = `${e.name}|${e.date}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      counts.set(e.source, (counts.get(e.source) || 0) + 1);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  return {
    events,
    errors,
    providers: tasks.map(([name], i) => ({
      name,
      ok: settled[i].status === "fulfilled",
      count: counts.get(name) || 0,
    })),
    geographicScope:
      "City of Ottawa; Gatineau and other locations excluded. Finished events removed.",
  };
}
