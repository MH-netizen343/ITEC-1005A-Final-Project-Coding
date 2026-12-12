const OTTAWA_BOUNDARY_QUERY = "https://maps.ottawa.ca/arcgis/rest/services/WatershedSubwatershed/MapServer/2/query?where=1%3D1&outFields=NAME&returnGeometry=true&outSR=4326&f=geojson";
let boundaryCache;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60, s-maxage=300" }
});
const first = (...values) => values.find(v => v !== undefined && v !== null && v !== "");
function classify(name = "", tags = []) {
  const s = `${name} ${tags.join(" ")}`.toLowerCase();
  if (/nightclub|dj|club|nightlife|bar|dance party/.test(s)) return "Nightlife";
  if (/food|drink|restaurant|culinary|tasting|coffee|pizza|market/.test(s)) return "Food & Drink";
  if (/sport|hockey|basketball|soccer|football|skate|run|marathon/.test(s)) return "Sporting Events";
  if (/business|network|career|conference|entrepreneur|professional/.test(s)) return "Business";
  if (/hobby|craft|workshop|game|puzzle|class|art|maker/.test(s)) return "Hobbies";
  if (/outdoor|hike|walk|park|nature|cycling|bike/.test(s)) return "Outdoors";
  if (/holiday|winter|summer|season|festival|christmas|seasonal/.test(s)) return "Seasonal";
  return "Free";
}
function pointInRing(point, ring) {
  const [x, y] = point; let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    const intersects = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || Number.EPSILON) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}
function pointInPolygon(point, rings) {
  if (!rings?.length || !pointInRing(point, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(point, rings[i])) return false;
  return true;
}
function insideOttawa(point, geometry) {
  if (!point || !geometry) return false;
  if (geometry.type === "Polygon") return pointInPolygon(point, geometry.coordinates);
  if (geometry.type === "MultiPolygon") return geometry.coordinates.some(poly => pointInPolygon(point, poly));
  return false;
}
async function getOttawaBoundary() {
  if (!boundaryCache) boundaryCache = (async () => {
    const response = await fetch(OTTAWA_BOUNDARY_QUERY);
    if (!response.ok) throw new Error(`Ottawa boundary service returned ${response.status}`);
    const geo = await response.json();
    const geometries = (geo.features || []).map(f => f.geometry).filter(Boolean);
    if (!geometries.length) throw new Error("Ottawa boundary geometry was unavailable");
    return geometries;
  })().catch(err => { boundaryCache = undefined; throw err; });
  return boundaryCache;
}
function explicitOttawaLocation(text = "") {
  const s = String(text).toLowerCase();
  if (/gatineau|qu[eé]bec|\bqc\b/.test(s)) return false;
  return /ottawa/.test(s) && (/(ontario|\bon\b|canada)/.test(s) || !/(qu[eé]bec|\bqc\b)/.test(s));
}
function normalizeEvent(raw, boundaryGeometries) {
  const lat = Number.isFinite(Number(raw.lat)) && raw.lat !== null ? Number(raw.lat) : null;
  const lon = Number.isFinite(Number(raw.lon)) && raw.lon !== null ? Number(raw.lon) : null;
  const placeText = [raw.venue, raw.city, raw.region, raw.province, raw.country, raw.address].filter(Boolean).join(", ");
  const verifiedByPoint = lat !== null && lon !== null && boundaryGeometries.some(g => insideOttawa([lon, lat], g));
  const verifiedByAddress = (lat === null || lon === null) && explicitOttawaLocation(placeText);
  if (!verifiedByPoint && !verifiedByAddress) return null;
  const priceValue = raw.price === null || raw.price === undefined || raw.price === "" ? null : Number(raw.price);
  const parsedPrice = Number.isFinite(priceValue) ? priceValue : null;
  const name = raw.name || "Untitled event";
  const date = raw.date ? String(raw.date).slice(0, 10) : "";
  if (!date) return null;
  return {
    id: String(raw.id || `${raw.source}-${name}-${date}`), name, date,
    location: raw.venue || "Ottawa, Ontario", host: raw.host || raw.source || "Event organizer",
    price: parsedPrice, image: raw.image || "", url: raw.url || "", source: raw.source || "Unknown",
    lat, lon, category: raw.category || classify(name, raw.tags || []), distance: null
  };
}
async function ticketmaster(env, q) {
  if (!env.TICKETMASTER_API_KEY) return [];
  const p = new URLSearchParams({ apikey: env.TICKETMASTER_API_KEY, city: "Ottawa", stateCode: "ON", countryCode: "CA", size: "100", sort: "date,asc", includeTBA: "no" });
  if (q.query) p.set("keyword", q.query);
  const r = await fetch(`https://app.ticketmaster.com/discovery/v2/events.json?${p}`);
  if (!r.ok) throw new Error(`Ticketmaster returned ${r.status}`);
  const d = await r.json();
  return (d._embedded?.events || []).map(e => {
    const v = e._embedded?.venues?.[0] || {};
    return { id:e.id, name:e.name, date:e.dates?.start?.dateTime || e.dates?.start?.localDate,
      venue:[v.name, v.city?.name, v.state?.stateCode || v.state?.name, v.country?.countryCode].filter(Boolean).join(", "),
      city:v.city?.name, region:v.state?.stateCode, country:v.country?.countryCode,
      host:e.promoter?.name || "Ticketmaster", price:e.priceRanges?.[0]?.min ?? null,
      image:e.images?.sort((a,b)=>(b.width||0)-(a.width||0))[0]?.url, url:e.url,
      source:"Ticketmaster", lat:v.location?.latitude == null ? null : Number(v.location.latitude), lon:v.location?.longitude == null ? null : Number(v.location.longitude),
      category:classify(e.name,[e.classifications?.[0]?.segment?.name || "",e.classifications?.[0]?.genre?.name || ""]) };
  });
}
async function openWebNinja(env, q) {
  if (!env.OPENWEBNINJA_API_KEY) return [];
  const p = new URLSearchParams({ query:[q.query,"events in Ottawa, Ontario, Canada"].filter(Boolean).join(" ") });
  const r = await fetch(`https://api.openwebninja.com/realtime-events-data/search-events?${p}`, { headers:{"x-api-key":env.OPENWEBNINJA_API_KEY} });
  if (!r.ok) throw new Error(`OpenWeb Ninja returned ${r.status}`);
  const d = await r.json();
  const rows = Array.isArray(d) ? d : (d.events || d.data || d.results || d.items || []);
  return rows.map(e => {
    const v=e.venue || {};
    return { id:e.event_id || e.id, name:e.name || e.title, date:e.start_time_utc || e.start_time || e.date,
      venue:v.full_address || v.address || v.name || e.location, city:v.city || e.city, region:v.state || v.region,
      country:v.country, host:e.publisher || e.organizer || "Event organizer", price:null,
      image:e.thumbnail || e.image, url:e.ticket_links?.[0]?.link || e.link || e.url, source:"OpenWeb Ninja",
      lat:first(v.latitude,e.latitude) == null ? null : Number(first(v.latitude,e.latitude)),
      lon:first(v.longitude,e.longitude) == null ? null : Number(first(v.longitude,e.longitude)), tags:e.tags || [] };
  });
}
async function eventbrite(env) {
  if (!env.EVENTBRITE_TOKEN || !env.EVENTBRITE_ORG_ID) return [];
  const url = `https://www.eventbriteapi.com/v3/organizations/${env.EVENTBRITE_ORG_ID}/events/?status=live&only_public=true&expand=venue,organizer`;
  const r = await fetch(url, { headers:{Authorization:`Bearer ${env.EVENTBRITE_TOKEN}`} });
  if (!r.ok) throw new Error(`Eventbrite returned ${r.status}`);
  const d = await r.json();
  return (d.events || []).map(e => {
    const v=e.venue || {}, a=v.address || {};
    return { id:e.id, name:e.name?.text, date:e.start?.utc || e.start?.local,
      venue:[v.name,a.address_1,a.city,a.region,a.country].filter(Boolean).join(", "), city:a.city, region:a.region,
      country:a.country, host:e.organizer?.name || "Eventbrite organizer", price:null, image:e.logo?.url,
      url:e.url, source:"Eventbrite", lat:v.latitude == null ? null : Number(v.latitude), lon:v.longitude == null ? null : Number(v.longitude) };
  });
}
async function ottawaOpenData(env) {
  if (!env.CITY_OF_OTTAWA_EVENTS_URL) return [];
  const u=new URL(env.CITY_OF_OTTAWA_EVENTS_URL);
  const r=await fetch(u);
  if (!r.ok) throw new Error(`City of Ottawa Open Data returned ${r.status}`);
  const d=await r.json(); const rows=d.features || d.results || d.data || [];
  return rows.map((f,i)=>{ const a=f.attributes || f.properties || f; const g=f.geometry || {};
    return { id:a.OBJECTID || a.id || i, name:a.title || a.name || a.EVENT_NAME,
      date:a.start_date || a.START_DATE || a.date, venue:a.location || a.address || a.VENUE || a.name,
      city:a.city || "Ottawa", region:a.province || "Ontario", country:"Canada", host:a.organizer || a.host || "City of Ottawa",
      price:a.price ?? a.cost ?? null, image:a.image || a.image_url, url:a.url || a.website || "", source:"City of Ottawa Open Data",
      lat:g.y ?? a.latitude ?? null, lon:g.x ?? a.longitude ?? null };
  });
}
export default async (request) => {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null,{status:204});
  if (url.searchParams.get("health") === "1") return json({ok:true, providers:{ticketmaster:!!process.env.TICKETMASTER_API_KEY,openWebNinja:!!process.env.OPENWEBNINJA_API_KEY,eventbrite:!!(process.env.EVENTBRITE_TOKEN&&process.env.EVENTBRITE_ORG_ID),ottawaOpenData:!!process.env.CITY_OF_OTTAWA_EVENTS_URL}, geographicScope:"City of Ottawa municipal boundary; Gatineau excluded"});
  const q={query:url.searchParams.get("q") || ""};
  const tasks=[["Ticketmaster",()=>ticketmaster(process.env,q)],["OpenWeb Ninja",()=>openWebNinja(process.env,q)],["Eventbrite",()=>eventbrite(process.env)],["City of Ottawa Open Data",()=>ottawaOpenData(process.env)]];
  const settled=await Promise.allSettled(tasks.map(([,fn])=>fn()));
  const errors=[],raw=[];
  settled.forEach((r,i)=>{ if(r.status==="fulfilled") raw.push(...r.value); else errors.push({source:tasks[i][0],message:r.reason?.message || "Request failed"}); });
  let boundary;
  try { boundary=await getOttawaBoundary(); }
  catch (e) { return json({events:[],errors:[...errors,{source:"Ottawa municipal boundary",message:e.message}],providers:tasks.map(([name],i)=>({name,ok:settled[i].status==="fulfilled",count:0})),geographicScope:"No events returned because the Ottawa-only boundary could not be verified."},503); }
  const seen=new Set();
  const events=raw.map(e=>normalizeEvent(e,boundary)).filter(Boolean).filter(e=>{const key=`${e.name}|${e.date}`.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>a.date.localeCompare(b.date));
  return json({events,errors,providers:tasks.map(([name],i)=>({name,ok:settled[i].status==="fulfilled",count:settled[i].status==="fulfilled"?settled[i].value.length:0})),geographicScope:"City of Ottawa municipal boundary; Gatineau and all locations outside Ottawa excluded."});
};
