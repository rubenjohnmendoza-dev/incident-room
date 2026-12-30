# Handover guide

## For somebody who runs a session with it

1. Let each person play one incident alone: *All scenarios*, then *Practise*.
2. Ask for the root cause **before** they open the postmortem.
3. Compare the responses in *Every response, played after the same checks*.
4. Ask the question that matters: **which of our own tools behaves like this one?**

Good first incidents: *Double Charge* for everybody, *Phantom Refund* for people who design workflows, *Approval Bypass* for people who approve.

Say at the start that the incidents are invented and that the prices are game rules.

## For the person who looks after it

| Task | How |
|---|---|
| Deploy | `npm test`, `npm run test:browser`, then `npm run deploy` |
| Check the live site | `npm run live-check`, a few seconds. It compares the script and style sheet with the ones built here |
| Go back to the last version | `npx wrangler rollback` |
| Take the site offline | Set `workers_dev` to `false` in `wrangler.jsonc`, then deploy |

The site has no server state, no secrets and no accounts, so there is nothing to back up or rotate. The Worker logs nothing.

### Change a scenario

1. Edit its file in `src/engine/scenarios`. You can only describe the situation and the actions. A field with a result is refused.
2. Run `npm test`. It plays every combination and tells you if the recommended response is still the best.
3. If the par changed on purpose, change it in the test too.
4. **Raise `RULES_VERSION` in `src/engine/types.ts`** if a score can change. Old result links then say that they are out of date, instead of showing another score.

### Add a source

1. Add the repository, commit, file and exact line to `data/sources.json`.
2. Run `npm run sources -- --write`. It fills in the line number, or says that the line isn't there.
3. Cite it in the scenario, and add it to the list in `test/scenarios.test.ts`.

### If something breaks

| You see | Look at |
|---|---|
| "This result link doesn't work" | The link was cut off, or `RULES_VERSION` was raised |
| A test about par fails | A rule of the engine changed. Decide if that was meant |
| `npm run sources` fails | A cited repository was renamed or made private |
| Progress is gone | The player deleted the site's data, or uses a private window |
