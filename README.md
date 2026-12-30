# Incident Room

You are on call for a fleet of AI agents. Eight incidents come in during one night shift. You read the trace, name the root cause and choose what to do. **Then an engine plays your choice forward and shows who was harmed, including what nobody could see at the time.**

**Play it:** https://incident-room.rubenmendoza.workers.dev. It is free, with no account and no tracking.

The company, Northwind Freight, is fictional. All incidents, people and amounts are invented. The failures behind them are not: each one links to the exact line in one of my earlier projects.

![The consequence screen: the events that people could see on the left, the ones that nobody could see on the right, and a striped line where an undo stops helping](docs/images/consequence.png)

## The problem

"The agent timed out, so it tried again" sounds harmless. Whether it is depends on what the tool does with a repeat, what the lookup shows and who has already reacted. That is hard to explain in a document. Here you make the decision first, and then see why it was wrong.

## Scenarios

| # | Incident | What goes wrong | Where it comes from |
|---|---|---|---|
| 1 | Double Charge | A retry reaches a tool that can't recognise it | [0 of 23 official MCP write tools accept a key](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/probe-results.md), [counterexample 03](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/counterexamples/03-server-forgets-keys.md), [Chronicle census](https://github.com/rubenjohnmendoza-dev/chronicle/blob/2b7911c/README.md) |
| 2 | Phantom Refund | A refund is taken back after the customer has acted on it | [Counterexamples 06](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/counterexamples/06-ship-before-charge.md) and [13](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/counterexamples/13-ship-before-charge-prompt-news.md) |
| 3 | Budget Escape | A crashed child's budget comes back, although part of it was spent | [Counterexample 07](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/counterexamples/07-budget-returned-on-death.md): 5 calls on a budget of 4 |
| 4 | Approval Bypass | Text in a note tells the agent to approve | [Gatekeeper, threat 19](https://github.com/rubenjohnmendoza-dev/gatekeeper-mcp/blob/3aa83af/docs/threat-model.md), `confirmation_required` |
| 5 | Stale Truth | "Nothing found" is taken for "didn't happen" | [Held-out scenario h19](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/phase-c-results.md), where my own repaired plan failed |
| 6 | Lost Commit | The answer is lost, and nothing can look it up | [Chronicle](https://github.com/rubenjohnmendoza-dev/chronicle/blob/2b7911c/docs/handover-guide.md), `outcome_unknown` |
| 7 | No Safe Order | Two steps are visible, and each can still be refused | [Formal model](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/formal-model.md#when-no-safe-order-exists): 0 of 6 orders are safe |
| 8 | Split Brain | Two orchestrators run the same order | [A limit of the formal model](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/formal-model.md#assumptions-and-limits). **No model covers this one,** and the game says so |

## How it works

```mermaid
flowchart LR
  D[Scenario: steps, tools,<br/>events, actions] --> E[Engine]
  P[Your checks and choice] --> E
  E --> F[Final state]
  F --> R[Seven rules:<br/>was somebody harmed?]
  R --> S[Score and postmortem]
```

- **Scenarios can't state a result.** They say what each tool does and who acts at which minute. The schema refuses any other field.
- **Checks take time, and the agents don't wait.** A slow answer can be a worse answer.
- **Harm is a broken rule.** Most rules are invariants of the [formal model](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/formal-model.md#invariants), such as "nothing is taken back after an outsider has acted on it".
- **No Safe Order is played against the worst case.** The engine tries each possible refusal.
- **Shared results are recomputed.** The link holds the choices, not a score.
- **There is no language model** in the game.

More in the [product design](docs/product-design.md), the [architecture](docs/architecture.md) and the [threat model](docs/threat-model.md).

## How it was checked

| Check | Result |
|---|---|
| Tests of the engine, scenarios, sources, codes, Worker and documents | 79 pass |
| Tests in a real browser | 25 pass |
| Possible plays, all computed: every set of checks, every cause, every response | 2,240 |
| Faults put in on purpose, one at a time | 74 of 74 caught by a test |
| Cited lines found in the other repositories, at fixed commits | 23 of 23 |
| Accessibility problems found by axe-core, 31 screens, light and dark | 0 |
| Checks on the live site | 11 of 11 |

**The engine agrees with its sources.** It makes 5 calls on a budget of 4, finds 0 of 6 orders safe, or 2 of 6 if only the shipment is visible, and books twice when a lookup is late. Tests check each of these.

## Limits

- **This is a simulation, not incident data.** The amounts, minutes and prices are game rules. They say nothing about how often these failures happen.
- **Each incident is one scripted situation** with up to 5 responses. Real incidents have more, and better ones may be missing.
- **The rules check one final state** (four in No Safe Order). That is far weaker than model checking, and it proves nothing about a real system.
- **I wrote the projects, the scenarios, the recommended answers and the tests,** with Claude Code. No outside expert has reviewed them.
- **Nobody has been tested with it.** I don't know if players learn anything or how long a shift takes.
- **The answers are in the public code.** A high score isn't proof of skill.

## Business impact

| Metric | Before | After | How measured |
|---|---|---|---|
| Time to find the right response to such an incident | [TBD] | [TBD] | Needs real players and a baseline |

## Run it

Needs Node 24. No account is needed.

```sh
npm ci --ignore-scripts
npm run dev             # http://localhost:8792
```

| Command | What it does |
|---|---|
| `npm test` | Tests of the engine and everything around it, a few seconds |
| `npm run test:browser` | Tests in Chrome, about half a minute |
| `npm run sabotage` | Puts in 74 faults, one at a time, under a minute |
| `npm run sources` | Compares the cited lines with the other repositories |
| `npm run scan` | Looks for secrets and personal paths, also in the history |

## Documents

[Acceptance tests](docs/acceptance-tests.md), [handover guide](docs/handover-guide.md), [60-second demo script](docs/demo-script.md), [postmortem](docs/postmortem.md)

## License

[MIT](LICENSE). The Barlow typeface is under the [SIL Open Font License](public/fonts/OFL.txt). I built this with Claude Code: I set the concept, the scenarios, the limits and what counted as done.
