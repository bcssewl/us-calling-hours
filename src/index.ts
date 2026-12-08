import { AREA_CODES } from "./data/area-codes.js";
import type { AreaCodeInfo, CallingInput, StateInfo, WindowCheck } from "./types.js";

export { AREA_CODES } from "./data/area-codes.js";
export type { AreaCodeInfo, CallingInput, StateInfo, WindowCheck } from "./types.js";

export const EARLY_CLOSE_STATES = new Set(["AL", "CT", "FL", "LA", "MA", "MD", "MS", "OK", "RI", "WA"]);

const Z = {
  E: "America/New_York", C: "America/Chicago", M: "America/Denver", P: "America/Los_Angeles",
  AZ: "America/Phoenix", AK: "America/Anchorage", H: "Pacific/Honolulu", A: "America/Puerto_Rico",
  CH: "Pacific/Guam", MP: "Pacific/Saipan", S: "Pacific/Pago_Pago",
};
const names = {
  [Z.E]: "Eastern", [Z.C]: "Central", [Z.M]: "Mountain", [Z.P]: "Pacific", [Z.AZ]: "Arizona",
  [Z.AK]: "Alaska", [Z.H]: "Hawaii", [Z.A]: "Atlantic", [Z.CH]: "Chamorro", [Z.MP]: "Chamorro", [Z.S]: "Samoa",
} as Record<string, string>;

const state = (code: string, name: string, zones: string[]): StateInfo => ({
  code, name, timeZones: zones, timeZoneNames: zones.map((z) => names[z]), earlyClose: EARLY_CLOSE_STATES.has(code),
});

// For states split across zones the list is conservative, earliest evening close first. The public pages say the split;
// the boolean answer is only yes when every zone the input can mean is inside the window.
export const STATES: StateInfo[] = [
  state("AL", "Alabama", [Z.C]), state("AK", "Alaska", [Z.AK]), state("AZ", "Arizona", [Z.AZ]), state("AR", "Arkansas", [Z.C]),
  state("CA", "California", [Z.P]), state("CO", "Colorado", [Z.M]), state("CT", "Connecticut", [Z.E]), state("DE", "Delaware", [Z.E]),
  state("DC", "District of Columbia", [Z.E]), state("FL", "Florida", [Z.E, Z.C]), state("GA", "Georgia", [Z.E]), state("HI", "Hawaii", [Z.H]),
  state("ID", "Idaho", [Z.M, Z.P]), state("IL", "Illinois", [Z.C]), state("IN", "Indiana", [Z.E, Z.C]), state("IA", "Iowa", [Z.C]),
  state("KS", "Kansas", [Z.C, Z.M]), state("KY", "Kentucky", [Z.E, Z.C]), state("LA", "Louisiana", [Z.C]), state("ME", "Maine", [Z.E]),
  state("MD", "Maryland", [Z.E]), state("MA", "Massachusetts", [Z.E]), state("MI", "Michigan", [Z.E, Z.C]), state("MN", "Minnesota", [Z.C]),
  state("MS", "Mississippi", [Z.C]), state("MO", "Missouri", [Z.C]), state("MT", "Montana", [Z.M]), state("NE", "Nebraska", [Z.C, Z.M]),
  state("NV", "Nevada", [Z.M, Z.P]), state("NH", "New Hampshire", [Z.E]), state("NJ", "New Jersey", [Z.E]), state("NM", "New Mexico", [Z.M]),
  state("NY", "New York", [Z.E]), state("NC", "North Carolina", [Z.E]), state("ND", "North Dakota", [Z.C, Z.M]), state("OH", "Ohio", [Z.E]),
  state("OK", "Oklahoma", [Z.C]), state("OR", "Oregon", [Z.M, Z.P]), state("PA", "Pennsylvania", [Z.E]), state("RI", "Rhode Island", [Z.E]),
  state("SC", "South Carolina", [Z.E]), state("SD", "South Dakota", [Z.C, Z.M]), state("TN", "Tennessee", [Z.E, Z.C]), state("TX", "Texas", [Z.C, Z.M]),
  state("UT", "Utah", [Z.M]), state("VT", "Vermont", [Z.E]), state("VA", "Virginia", [Z.E]), state("WA", "Washington", [Z.P]),
  state("WV", "West Virginia", [Z.E]), state("WI", "Wisconsin", [Z.C]), state("WY", "Wyoming", [Z.M]),
  state("PR", "Puerto Rico", [Z.A]), state("VI", "US Virgin Islands", [Z.A]), state("GU", "Guam", [Z.CH]),
  state("MP", "Northern Mariana Islands", [Z.MP]), state("AS", "American Samoa", [Z.S]),
];

const byCode = new Map(AREA_CODES.map((a) => [a.code, a]));
const byState = new Map(STATES.flatMap((s) => [[s.code.toLowerCase(), s], [s.name.toLowerCase(), s]] as Array<[string, StateInfo]>));

/** The state and time-zone facts for one three-digit US geographic area code. */
export function areaCode(code: string | number): AreaCodeInfo | undefined {
  return byCode.get(String(code).replace(/\D/g, "").slice(0, 3));
}

export function stateInfo(input: string): StateInfo | undefined {
  return byState.get(input.trim().toLowerCase());
}

function areaCodeFromNumber(input: string) {
  const digits = input.replace(/\D/g, "");
  if (/^\d{3}$/.test(digits)) return digits;
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return ten.length >= 10 ? ten.slice(0, 3) : "";
}

interface Candidate {
  zones: string[];
  endHour: number;
  source: string;
  areaCode?: string;
  state?: string;
}

function candidateFromArea(code: string, kind: "call" | "text"): Candidate | null {
  const a = areaCode(code);
  if (!a) return null;
  const endHour = kind === "text" && EARLY_CLOSE_STATES.has(a.state) ? 20 : kind === "text" ? 21 : 20;
  return { zones: a.timeZones, endHour, source: `area code ${code}`, areaCode: code, state: a.state };
}

function candidateFromState(input: string, kind: "call" | "text"): Candidate | null {
  const s = stateInfo(input);
  if (!s) return null;
  const endHour = kind === "text" && s.earlyClose ? 20 : kind === "text" ? 21 : 20;
  return { zones: s.timeZones, endHour, source: s.name, state: s.code };
}

function resolve(input: CallingInput, kind: "call" | "text") {
  const object = typeof input === "object" && input !== null;
  const number = object ? input.number ?? "" : String(input);
  const stateText = object ? input.state ?? "" : /^[a-zA-Z .]+$/.test(String(input)) ? String(input) : "";
  const candidates: Candidate[] = [];
  const code = number ? areaCodeFromNumber(number) : "";
  if (code) {
    const c = candidateFromArea(code, kind);
    if (c) candidates.push(c);
  }
  if (stateText) {
    const c = candidateFromState(stateText, kind);
    if (c && !candidates.some((x) => x.state === c.state && x.zones.join("|") === c.zones.join("|"))) candidates.push(c);
  }
  const assumedEastern = candidates.length === 0;
  return {
    candidates: candidates.length ? candidates : [{ zones: [Z.E], endHour: kind === "text" ? 21 : 20, source: "unknown number" }],
    assumedEastern,
    areaCode: code || undefined,
    state: stateText ? stateInfo(stateText)?.code : candidates[0]?.state,
  };
}

const formatters = new Map<string, { time: Intl.DateTimeFormat; parts: Intl.DateTimeFormat }>();
function formatsFor(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = {
      time: new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }),
      parts: new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    };
    formatters.set(timeZone, f);
  }
  return f;
}
function zoned(date: Date, timeZone: string) {
  const f = formatsFor(timeZone);
  const parts = Object.fromEntries(f.parts.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    weekday: parts.weekday,
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    label: f.time.format(date),
  };
}

function check(input: CallingInput, kind: "call" | "text", at = new Date()): WindowCheck {
  const { candidates, assumedEastern, areaCode: code, state: st } = resolve(input, kind);
  const startHour = kind === "call" ? 9 : 8;
  const reasons: string[] = [];
  const checked: string[] = [];
  let open = true;
  let first = { zone: candidates[0].zones[0], local: zoned(at, candidates[0].zones[0]) };
  let endHour = Math.min(...candidates.map((c) => c.endHour));

  for (const candidate of candidates) {
    for (const zone of candidate.zones) {
      if (!checked.includes(zone)) checked.push(zone);
      const local = zoned(at, zone);
      const withinDay = kind === "text" || local.weekday !== "Sun";
      const withinHours = local.hour >= startHour && local.hour < candidate.endHour;
      if (!(withinDay && withinHours)) {
        open = false;
        const window = kind === "call"
          ? "9am–8pm Monday–Saturday"
          : `8am–${candidate.endHour === 20 ? "8pm" : "9pm"}`;
        reasons.push(`${local.label} in ${names[zone] ?? zone} is outside the ${window} ${kind === "call" ? "calling" : "texting"} window`);
      }
    }
  }
  if (assumedEastern) reasons.push("the area code or state is unknown, so Eastern time was assumed");
  const zones = [...new Set(candidates.flatMap((c) => c.zones))];
  return {
    kind, open, startHour, endHour, weekday: first.local.weekday, localTime: first.local.label, timeZone: first.zone,
    timeZones: zones, checkedTimeZones: checked, assumedEastern, areaCode: code, state: st, reasons,
  };
}

/**
 * Whether the number or state is inside the sales calling window: 9am–8pm Monday–Saturday in the lead's local time.
 * Pass `{ number, state }` when both are known: if they disagree, every meaning is checked, so the earlier close wins.
 */
export function canCall(input: CallingInput, at?: Date): WindowCheck {
  return check(input, "call", at);
}

/** Whether the number or state is inside the texting window: 8am–9pm local, ending at 8pm in the ten early-close states. */
export function canText(input: CallingInput, at?: Date): WindowCheck {
  return check(input, "text", at);
}
