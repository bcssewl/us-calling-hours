# Area-code data

- `npa_report.csv` is the public NPA database published by the North American Numbering Plan Administrator (NANPA), downloaded from `https://reports.nanpa.com/public/npa_report.csv` on 2026-12-08. The file's own date is 12/08/2026. Codes, states, overlay complexes, in-service dates and time-zone letters come from it.
- `cities.csv` is major cities per code, before overlay inheritance, with a `source` column. `table` rows are facts read from AreaCode.org's public one-page index (NANPA's old city report is no longer available at its former address). `fallback` rows are the primary city from the MIT-licensed `areacodes` npm package, used only when neither the code nor any member of its overlay complex has a table row. New overlay codes take the cities of their overlay complex in the build.
- `coordinates.csv` is an approximate latitude/longitude per code from the same MIT-licensed package, with Puerto Rico filled in by hand. Coordinates are used only to order nearby-code links, never as a subscriber location.
- `area-codes.csv` is the generated output for non-TypeScript users, written by the build alongside `src/data/area-codes.ts`.

Rebuild after refreshing `npa_report.csv`:

```sh
node scripts/build-area-data.mjs
```

One correction is applied by the build: 734 split off 313 in 1997 and is not part of the 313/679 overlay complex (NANPA PL-618), even though NANPA's complex strings overlap.

Area codes do not prove where a subscriber is. Numbers port, and split-zone codes cover more than one local time.
