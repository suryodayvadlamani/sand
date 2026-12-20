# Evaluation set

`practice.placeholder.json` holds three invented answers that only prove the runner works.
Do not choose a model from them.

To pick a model (build phase 3), copy its shape to `practice.json`, set `source` to
`hand_scored`, and add about 50 real answers with your own 1 to 5 scores. Remove names,
phone numbers and employers first. `practice.json` is ignored by Git because real answers
are personal data.

```sh
pnpm eval -- --set packages/ai/evals/practice.json --confirm-spend
```
