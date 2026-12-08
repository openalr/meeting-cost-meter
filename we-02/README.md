# WE 02: Plan It

The snapshot at the end of [WE 02: Plan It](https://openalr.org/examples/we-02/).

- `app/`: the meeting timer after its seven tasks: `index.html`, `app.js`,
  `style.css`, and the brief in `README.md`. Also the plan, in each version:
  `plan.json` (version 1, from WE 01), `plan.csv` (version 2: rates by role,
  the purpose line and the agenda) and `plan-v3.csv` (version 3: sidebar
  notes).
- `records/records.jsonl`: every record from the install in WE 00 through
  the end of WE 02, including the three plan versions and the seven
  acceptances.

## Run the Timer

It is a static page with no server and no accounts. Open `app/index.html` in
a browser. Nothing leaves the device.

## Read the Records

With OpenALR installed (see the [Quickstart](https://openalr.org/get-started/quickstart/)),
from this folder:

```console
alr check records/records.jsonl
alr plan show --project meeting-cost-meter records/records.jsonl
alr ev --project meeting-cost-meter records/records.jsonl
alr dashboard --out alr-dashboard --open records/records.jsonl
```

`alr check` reports 50 records (27 current), and 3 plan versions and 7
acceptances. `alr ev` reports BAC $29.00, EV $29.00, AC $4.37, PV $29.00,
CPI 6.64 and SPI 1.00, the figures on the example's page. Against version 1
it reports EV $14.00 and CPI 3.20, and it lists the four tasks added since.

`alr check` also warns that 5 turns on `sidebar-notes` carry `work_type:plan`.
They are the turns of the `/alr-plan` interview, which ran in the same session
as the sidebar-notes build, with that task's tag still on. Their cost counts
toward `sidebar-notes`.

alr-emit 0.1.1 can print *(turn shares exceed a session's cost)* beside some
costs. That is a false warning: Claude Code reports a session's cost with a
rounding error far below a cent. The figures are right; the warning is not.
