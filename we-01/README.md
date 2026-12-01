# WE 01: Hello World

The snapshot at the end of [WE 01: Hello World](https://openalr.org/examples/we-01/).

- `app/`: the meeting timer after its three tasks: `index.html`, `app.js`,
  `style.css`, the brief in `README.md`, and the plan in `plan.json`.
- `records/records.jsonl`: every record from the install in WE 00 through
  the end of WE 01.

## Run the Timer

It is a static page with no server and no accounts. Open `app/index.html` in
a browser. Nothing leaves the device.

## Read the Records

With OpenALR installed (see the [Quickstart](https://openalr.org/get-started/quickstart/)),
from this folder:

```console
alr check records/records.jsonl
alr ev --project meeting-cost-meter records/records.jsonl
alr dashboard --out alr-dashboard --open records/records.jsonl
```

`alr check` reports 22 records (12 current). `alr ev` reports BAC $14.00,
EV $14.00, AC $1.63, and CPI 8.60, the figures on the example's page.

The page read its figures during December 1 (UTC), the plan's one planned
day, when nothing was planned yet, so SPI read "n/a (nothing planned yet)".
Run today, `alr ev` reports PV $14.00 and SPI 1.00. To see the page's moment,
give it the time:

```console
alr ev --project meeting-cost-meter --as-of 2026-12-01T15:00:00+00:00 records/records.jsonl
```
