# Architecture

```mermaid
flowchart LR
  D[Scenario data<br/>steps, tools, events, actions] --> V[Schema check]
  S[(data/sources.json<br/>commit, file, line)] --> V
  V --> E[Engine<br/>plays actions and events]
  P[Player's checks,<br/>cause and choice] --> E
  E --> F[Final state]
  F --> R[Rules: harm, cost, audit]
  R --> C[Score]
  C --> U[Web app]
  P <--> L[(localStorage<br/>choices only)]
  P --> X[Result code in a link]
  X --> E
```

| Part | Where | Notes |
|---|---|---|
| Engine | `src/engine` | Pure TypeScript. No clock, no random numbers, no network, no browser |
| Scenarios | `src/engine/scenarios` | Data only. They name events and actions, never results |
| Sources | `data/sources.json` | Repository, commit, path and the exact line that is cited |
| Web app | `src/web` | Plain TypeScript and DOM, no framework. All text is added as text |
| Worker | `src/worker` | Serves the static files and adds the security headers. It has no API and no storage |

## Decisions

- **One engine, eight scenarios.** Each scenario is a state machine: a start state, a queue of events, and actions. They share the transition rules, so a rule can't be bent for one story.
- **The past is played too.** What happened before the page arrives runs through the same engine. The start state can't contradict the timeline.
- **The engine marks what was visible.** An event such as "the provider carried it out, but the answer was lost" is hidden until the decision is made.
- **Every play can be listed.** A scenario has at most 5 checks, 4 causes and 5 choices. Tests go through all combinations instead of samples.
- **No Safe Order is played against the worst case.** The engine tries each possible refusal and shows the worst, as a model checker would.
- **No server state.** Nothing to sign in to, nothing to limit, nothing to leak.

## What a change needs

| To change | Do |
|---|---|
| A scenario | Edit its file. The tests say if the recommended answer is still the best one |
| A source | Edit `data/sources.json`, then run `npm run sources` |
| The rules or the weights | Raise `RULES_VERSION`, because old result links would show another score |
