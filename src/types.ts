export interface AreaCodeInfo {
  code: string;
  state: string;
  stateName: string;
  cities: string[];
  /** IANA zones, ordered conservatively: the zone whose evening close arrives first is first. */
  timeZones: string[];
  timeZoneNames: string[];
  splitTimeZone: boolean;
  overlayComplex: string[];
  inServiceDate: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface StateInfo {
  code: string;
  name: string;
  timeZones: string[];
  timeZoneNames: string[];
  earlyClose: boolean;
}

export type CallingInput = string | { number?: string; state?: string };

export interface WindowCheck {
  kind: "call" | "text";
  open: boolean;
  startHour: number;
  endHour: number;
  weekday: string;
  /** A short local time in the first conservative zone, such as "Tue 2:04 PM". */
  localTime: string;
  timeZone: string;
  timeZones: string[];
  /** Every zone that had to be inside its window for open to be true. */
  checkedTimeZones: string[];
  assumedEastern: boolean;
  areaCode?: string;
  state?: string;
  reasons: string[];
}
