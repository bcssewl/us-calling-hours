# us-calling-hours

US area-code lookup and sales calling/texting window checks. TypeScript, zero runtime dependencies.

Built for TalaLevel's free tools at [talalevel.com/tools](https://talalevel.com/tools), including the [area code lookup](https://talalevel.com/tools/area-code-lookup/). TalaLevel is the sales CRM and dialer these rules run inside.

## Install

```sh
npm install us-calling-hours
```

Not published yet; this repository is the source.

## Use

```ts
import { areaCode, canCall, canText } from "us-calling-hours";

areaCode("305");
// {
//   code: "305", state: "FL", stateName: "Florida",
//   cities: ["Hialeah", "Miami", "Miami Beach"],
//   timeZones: ["America/New_York"], ...
// }

canCall("3055550100", new Date());
// open during 9am–8pm Monday–Saturday in the lead's local time

canText({ number: "8505550100", state: "GA" }, new Date());
// when number and state disagree, every meaning is checked, so the earlier close wins
```

## Rules

- Calls: 9am–8pm Monday–Saturday in the lead's local time.
- Texts: 8am–9pm in the lead's local time.
- Texts close at 8pm in Alabama, Connecticut, Florida, Louisiana, Massachusetts, Maryland, Mississippi, Oklahoma, Rhode Island and Washington.
- Split-zone area codes are open only when every zone they cover is inside the window.
- Unknown numbers or states assume Eastern time and the result says so (`assumedEastern`).

These are operational rules, not legal advice.

## Data

378 US geographic area codes in service, from NANPA's public NPA database dated 12/08/2026. See `data/README.md` for the sources and their limits.

## Develop

```sh
npm install
npm test
```

The test command compiles TypeScript and runs the Node test runner. There are no runtime dependencies.
