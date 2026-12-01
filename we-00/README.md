# WE 00: Install

The snapshot at the end of [WE 00: Install](https://openalr.org/examples/we-00/).

- `app/README.md`: the repository as Sam left it, holding only Priya's brief.
- `records/records.jsonl`: the three lines the proof turn left in the record file.

There is no app yet. Building it starts in [WE 01](../we-01/).

## Read the Records

With OpenALR installed (see the [Quickstart](https://openalr.org/get-started/quickstart/)),
from this folder:

```console
alr check records/records.jsonl
alr turns last records/records.jsonl
alr summary records/records.jsonl
```
