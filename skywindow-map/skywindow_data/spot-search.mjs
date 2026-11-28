// Data helpers for the four map filters. Works in modern browsers and Node.
const radians = degrees => degrees * Math.PI / 180;

function coordinate(value, limit) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;
}

function validPoint(point) {
  return Array.isArray(point) && point.length === 2 &&
    coordinate(point[0], 180) && coordinate(point[1], 90);
}

function distanceKm([lon1, lat1], [lon2, lat2]) {
  const h = Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) *
    Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 12742.0176 * Math.asin(Math.sqrt(Math.min(1, h)));
}

// Carrier predictions and measured test tiles are independent of campground operator reports.
export function matchesCell(props, {confirmedCell = false, carrier = "", testedCell = false} = {}) {
  if (confirmedCell && props.cell !== "reported_yes") return false;
  if (testedCell && !(props.mobileTestCount > 0)) return false;
  if (!carrier) return true;
  const carriers = props.carriers ?? [];
  return carrier === "*" ? carriers.length > 0 : carriers.includes(carrier);
}

// Pass coordinates as [longitude, latitude]. A radius and a selected origin go together.
export function nearbySpots(geojson, origin, radiusKm, {maxBortle = 9, overnight = false, confirmedCell = false, carrier = "", testedCell = false} = {}) {
  if (!validPoint(origin)) throw new RangeError("Supply valid [longitude, latitude].");
  if (!Number.isFinite(radiusKm) || radiusKm < 0) throw new RangeError("Radius must be non-negative.");
  if (!Number.isFinite(maxBortle) || maxBortle < 1 || maxBortle > 9) throw new RangeError("Bortle range is 1 through 9.");
  const matches = [];
  for (const feature of geojson.features) {
    const props = feature.properties;
    if (feature.geometry?.type !== "Point" || !validPoint(feature.geometry.coordinates)) continue;
    if (!Number.isFinite(props.bortleEstimate) || props.bortleEstimate > maxBortle) continue;
    if (overnight && props.observingParking !== true && props.overnightParking !== "operator_allowed_24h") continue;
    if (!matchesCell(props, {confirmedCell, carrier, testedCell})) continue;
    const km = distanceKm(origin, feature.geometry.coordinates);
    if (km <= radiusKm) matches.push({feature, distanceKm: km});
  }
  return matches.sort((a, b) => a.distanceKm - b.distanceKm || String(a.feature.id).localeCompare(String(b.feature.id)));
}

const stateNames = Object.fromEntries(
  "AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming|DC:District of Columbia".split("|").map(pair => pair.split(":"))
);

// Returning all candidates lets the caller display city + state for ambiguous names.
export async function searchUSCities(query, {signal} = {}) {
  if (typeof query !== "string" || query.trim().length < 2) return [];
  const [name, qualifier] = query.split(",").map(part => part.trim());
  const state = qualifier ? (stateNames[qualifier.toUpperCase()] ?? qualifier).toLowerCase() : "";
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({name, countryCode: "US", count: state ? "100" : "10", language: "en", format: "json"});
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error(`City lookup failed (HTTP ${response.status}).`);
  const body = await response.json();
  return (body.results ?? []).filter(p => p.country_code === "US" && validPoint([p.longitude, p.latitude]))
    .filter(p => !state || p.admin1?.toLowerCase() === state)
    .map(p => ({id: p.id, name: p.name, state: p.admin1 ?? "", coordinates: [p.longitude, p.latitude]}));
}

export function coordinatesFromGPS(position) {
  const coords = [position?.coords?.longitude, position?.coords?.latitude];
  if (!validPoint(coords)) throw new RangeError("The browser returned invalid coordinates.");
  return coords;
}
