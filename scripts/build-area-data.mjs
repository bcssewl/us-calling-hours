// Generates src/data/area-codes.ts and data/area-codes.csv from the three fact files in data/:
//   npa_report.csv    NANPA's public NPA database (codes, states, overlay strings, in-service dates, zone letters)
//   cities.csv        major cities per code, before overlay inheritance
//   coordinates.csv   approximate coordinates per code, used only for nearby-code ordering
// The output is facts only; provenance of every file is documented in data/README.md.
// Run: node scripts/build-area-data.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const nanpaFile = path.join(root, "data/npa_report.csv");
const citiesFile = path.join(root, "data/cities.csv");
const coordsFile = path.join(root, "data/coordinates.csv");
const outDir = root;
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const header = rows[0];
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}
const clean = (s) => (s || "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
const isoDate = (s) => {
  const m = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(s || "");
  if (!m) return null;
  const months = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
  return `${m[3]}-${months[m[2]]}-${m[1]}`;
};

const nanpaText = fs.readFileSync(nanpaFile, "utf8").replace(/^\uFEFF/, "");
const lines = nanpaText.split(/\r?\n/);
const fileDate = (lines[0].split(",")[1] || "").trim();
const rows = parseCsv(lines.slice(1).join("\n"));
const us = rows.filter((r) => r.COUNTRY === "US" && r.type_of_code === "General Purpose Code" && r.IN_SERVICE === "Y" && r.USE === "G" && /^\d{3}$/.test(r.NPA_ID));

// The fact files are flat code,value CSVs. cities.csv is pre-inheritance: a code with no row of its own
// takes the cities of its overlay complex below. coordinates.csv is the reference dataset's approximate
// latitude/longitude, with Puerto Rico filled in by hand (18.4655, -66.1057).
function parseFlat(file) {
  const text = fs.readFileSync(file, "utf8");
  return parseCsv(text);
}
const major = {};
for (const r of parseFlat(citiesFile)) {
  const m = (major[r.code] ??= { cities: [], fallback: [] });
  (r.source === "fallback" ? m.fallback : m.cities).push(r.city);
}
const coords = {};
for (const r of parseFlat(coordsFile)) {
  coords[r.code] = [Number(r.latitude), Number(r.longitude)];
}
const old = {};

const stateNames = {
  AL: "Alabama", AK: "Alaska", AS: "American Samoa", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", GU: "Guam", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", MP: "Northern Mariana Islands", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", PR: "Puerto Rico", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VI: "US Virgin Islands", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};
const normalizeState = (x) => (x === "CNMI" ? "MP" : x);

// Overlay complexes are not written identically on every row (one row can omit a newer member), so join the overlapping
// sets rather than trusting any one string.
const parent = new Map();
const find = (x) => { let y = parent.get(x) ?? x; if (y !== x) { y = find(y); parent.set(x, y); } return y; };
const union = (a, b) => parent.set(find(a), find(b));
for (const r of us) parent.set(r.NPA_ID, r.NPA_ID);
for (const r of us) {
  const parts = (r.OVERLAY_COMPLEX || "").split("/").map((x) => x.trim()).filter((x) => /^\d{3}$/.test(x));
  for (const x of parts) { if (!parent.has(x)) parent.set(x, x); union(r.NPA_ID, x); }
}
const groups = new Map();
for (const r of us) {
  const key = find(r.NPA_ID);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(r.NPA_ID);
}
const overlayOf = (code) => {
  const g = (groups.get(find(code)) || []).filter((x) => us.some((r) => r.NPA_ID === x)).sort();
  return g.length > 1 ? g : [];
};
// 734 split off 313 in 1997; it is not part of the 313/679 overlay complex (NANPA PL-618), whatever the complex strings say.
const overlayOverrides = { "313": ["313", "679"], "679": ["313", "679"], "734": [] };
const overlayOfFixed = (code) => overlayOverrides[code] ?? overlayOf(code);

const zoneLetters = (raw) => {
  const z = (raw || "").trim();
  if (z === "EC") return ["E", "C"];
  if (z === "CM") return ["C", "M"];
  if (z === "MP") return ["M", "P"];
  if (/^PT\/MT/.test(z)) return ["M", "P"];
  if (z === "E" || z === "C" || z === "M" || z === "P") return [z];
  if (z === "AK") return ["AK"];
  if (z === "A") return ["A"];
  if (z === "(UTC-10)") return ["H"];
  if (z === "(UTC+10)") return ["CH"];
  if (z === "UTC-11") return ["S"];
  return [];
};
const zoneIana = { E: "America/New_York", C: "America/Chicago", M: "America/Denver", P: "America/Los_Angeles", AK: "America/Anchorage", A: "America/Puerto_Rico", H: "Pacific/Honolulu", CH: "Pacific/Guam", S: "Pacific/Pago_Pago" };
const zoneName = { E: "Eastern", C: "Central", M: "Mountain", P: "Pacific", AK: "Alaska", A: "Atlantic", H: "Hawaii", CH: "Chamorro", S: "Samoa" };

const title = (s) => (s || "").toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bUs\b/, "US");
const citiesFor = (r) => {
  const codes = [r.NPA_ID, ...overlayOfFixed(r.NPA_ID).filter((x) => x !== r.NPA_ID)];
  const cities = [];
  for (const code of codes) {
    for (const city of major[code]?.cities?.filter((x) => x && !/number|non-geographic/i.test(x)) || []) {
      if (!cities.includes(city)) cities.push(city);
    }
  }
  if (cities.length) return cities.slice(0, 6);
  const fallback = major[r.NPA_ID]?.fallback?.[0];
  return fallback ? [fallback] : [];
};
const coordFor = (code) => {
  if (coords[code]) return coords[code];
  for (const other of overlayOfFixed(code)) {
    if (coords[other]) return coords[other];
  }
  return [null, null];
};

const zoneOrder = ["A", "E", "C", "M", "P", "AK", "H", "CH", "S"];
const lettersFor = (r) => {
  const overlay = overlayOfFixed(r.NPA_ID);
  const rows = overlay.length ? us.filter((x) => overlay.includes(x.NPA_ID)) : [r];
  const letters = [...new Set(rows.flatMap((x) => zoneLetters(x.TIME_ZONE)))];
  return letters.sort((a, b) => zoneOrder.indexOf(a) - zoneOrder.indexOf(b));
};

const fallbackCoords = { "787": [18.4655, -66.1057], "939": [18.4655, -66.1057] };

const records = us.map((r) => {
  const state = normalizeState(r.LOCATION);
  const letters = lettersFor(r);
  if (!letters.length) throw new Error(`No time-zone mapping for ${r.NPA_ID}: ${r.TIME_ZONE}`);
  const zones = letters.map((z) => state === "AZ" && z === "M" ? "America/Phoenix" : state === "MP" && z === "CH" ? "Pacific/Saipan" : zoneIana[z]);
  const names = letters.map((z) => state === "AZ" && z === "M" ? "Arizona" : zoneName[z]);
  let [lat, lon] = coordFor(r.NPA_ID);
  if ((lat == null || lon == null) && fallbackCoords[r.NPA_ID]) [lat, lon] = fallbackCoords[r.NPA_ID];
  return {
    code: r.NPA_ID,
    state,
    stateName: stateNames[state],
    cities: citiesFor(r),
    timeZones: zones,
    timeZoneNames: names,
    splitTimeZone: letters.length > 1,
    overlayComplex: overlayOfFixed(r.NPA_ID),
    inServiceDate: isoDate(r.IN_SERVICE_DT),
    latitude: lat,
    longitude: lon,
  };
}).sort((a, b) => a.code.localeCompare(b.code));

const missingCities = records.filter((r) => !r.cities.length).map((r) => r.code);
const missingCoords = records.filter((r) => r.latitude == null).map((r) => r.code);
if (missingCities.length) console.warn(`missing cities: ${missingCities.join(" ")}`);
if (missingCoords.length) console.warn(`missing coordinates: ${missingCoords.join(" ")}`);

const dataTs = `// Generated by scripts/build-area-data.mjs from NANPA's public NPA database (file date ${fileDate}).\n// Do not edit by hand; city facts are facts, not creative text. Sources are documented in data/README.md.\nimport type { AreaCodeInfo } from "../types.js";\n\nexport const AREA_CODES: AreaCodeInfo[] = ${JSON.stringify(records, null, 2)};\n`;
fs.writeFileSync(path.join(outDir, "src/data/area-codes.ts"), dataTs);

const csv = ["code,state,state_name,cities,time_zones,overlay_complex,in_service_date", ...records.map((r) => [
  r.code, r.state, r.stateName, r.cities.join("; "), r.timeZoneNames.join("; "), r.overlayComplex.join("/"), r.inServiceDate || "",
].map((x) => /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x).join(","))].join("\n");
fs.mkdirSync(path.join(outDir, "data"), { recursive: true });
fs.writeFileSync(path.join(outDir, "data/area-codes.csv"), `${csv}\n`);
fs.copyFileSync(nanpaFile, path.join(outDir, "data/npa_report.csv"));
console.log(`wrote ${records.length} US geographic in-service area codes; NANPA file date ${fileDate}`);
