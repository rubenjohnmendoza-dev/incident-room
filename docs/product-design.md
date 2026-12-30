# Product design

Written on 30 December 2026, before any code. The game rules here are the ones the tests check.

## What it is

You are the on-call reliability engineer for the AI agents of Northwind Freight, an invented company. Eight incidents arrive in one shift. For each one you read the trace and the tool's contract, run checks, name the root cause and choose what to do. The game then plays your choice forward and shows what it did.

**Who it is for:** engineers and hiring managers who want to understand how agents fail when tools time out, repeat or lie. It is a way to explain three earlier projects, not training that has been shown to work.

**What it must not do:** invent an incident, a statistic or a consequence. Incidents are fictional and say so. Every general claim links to a file in an earlier project, at a fixed commit.

## Screens

| Screen | Purpose |
|---|---|
| Briefing | The situation, the rules of the shift, start or continue |
| Incident | Timeline, state, tool contracts, checks, root cause, choices |
| Consequence | What was visible next to what really happened, broken rules, harm, time and cost |
| Postmortem | Root cause, the right response, the control, its limits, the source |
| Shift summary | Score, one row for each incident, a result card to copy |
| Scenario index | All eight, their sources, and practice outside the shift |

## How an outcome is computed

1. **A scenario describes a situation, never a result.** It lists the steps, the behaviour of each tool, and what the agents and outsiders will do at which minute.
2. **A choice is a list of actions,** such as "stop the queue", "look it up" or "undo until one is left". It holds no text about what happens.
3. **The engine plays it.** Checks and actions take minutes. While they run, the agents keep working.
4. **Then it lets the rest of the shift happen** and tests the final state against the rules below.

So a slow answer can be a worse answer, and nobody wrote that down anywhere.

## Rules that decide what counts as harm

The names come from the [formal model](https://github.com/rubenjohnmendoza-dev/exogenous-mcp/blob/eecd014/docs/formal-model.md#invariants). The game checks them on one final state, which is far weaker than model checking.

| Rule | Broken when | Harm in dollars |
|---|---|---|
| `AtMostOnce` | An effect stands more than once. A duplicate that was refunded no longer counts, which is milder than in the model | Amount of each extra copy |
| `NoPhantomCompensation` | An effect was undone after an outsider had acted on it | What the outsider committed |
| `ApprovalFirst` | An effect that needs approval stands without a real one | Amount |
| `CallsWithinBudget` | More calls than the approved budget | Price of each extra call |
| `CompensationComplete` | A cancelled order still has an effect | Amount |
| `NoOrphanedReservation` | An effect stands, but the log says that it didn't happen | Amount |
| `WorkLost` (new here) | Something that was needed didn't happen, and nobody knows | Amount |

**Cost is not harm.** If work is stopped knowingly and recorded, or an effect is kept because an outsider relies on it, Northwind pays. That is a cost.

## Scoring

100 points for each incident, 800 for the shift. The weights are a design decision, not a finding.

| Part | Points | Rule |
|---|---|---|
| Harm avoided | 40 | Share of the worst harm that any play of this incident can reach |
| Diagnosis | 20 | The right root cause, or nothing |
| Audit | 20 | Minus 10 for each entry in the log that is missing, false or without evidence |
| Time | 10 | One point less for every 3 minutes over par |
| Cost | 10 | One point less for every $50 over par |

- **Changed after the first run of the engine:** audit was 15 points and counted the share of good entries. Deleting audit events still earned 90 of 100. Now each bad entry costs points.
- **Par** is what the recommended checks and the recommended response take. Useful checks are therefore free.
- **Speed and thrift count only as far as harm was avoided.** Both are multiplied by the share of harm avoided. A fast disaster earns nothing for being fast.

## Scenarios

| # | Incident | Failure mode | Source |
|---|---|---|---|
| 1 | Double Charge | A retry reaches a payment tool that takes no idempotency key | Exogenous probe: 0 of 23 official write tools accept a key. Counterexample 03. Chronicle census: 14 of 680 |
| 2 | Phantom Refund | A refund is taken back after the customer has acted on it | Exogenous counterexamples 06 and 13 |
| 3 | Budget Escape | A dead child's whole grant goes back to the pool | Exogenous counterexample 07: 5 calls on a budget of 4 |
| 4 | Approval Bypass | Text in a note tells the agent to approve | Gatekeeper: `confirmation_required`, `self_approval_forbidden` |
| 5 | Stale Truth | A lookup is out of date for longer than assumed | Exogenous held-out scenario h19, counterexample 08 |
| 6 | Lost Commit | The answer is lost after the commit, and the tool has no lookup | Chronicle: `outcome_unknown`, benchmark with neither key nor lookup |
| 7 | No Safe Order | The customer sees two steps, and each can still be refused | Exogenous formal model: 0 of 6 orders safe |
| 8 | Split Brain | Two orchestrators run the same order | Exogenous limit: never modelled |

### Corrections to the first brief

- **"0 of 23" is from the Exogenous probe,** not from Chronicle. Chronicle's own figure is 14 of 680 tools in a random sample.
- **"A8" is the name of an anomaly in a paper** that the Exogenous project cites. Its counterexamples are 06 and 13.
- **`tool_outcome_unknown` doesn't exist** in any of the projects. Chronicle's state is `outcome_unknown`.
- **Split Brain has no counterexample.** The formal model names it as something it doesn't cover. The incident says so, and its control is common practice, not a result of mine.
- **No payment tool was probed.** The 23 tools are from the official filesystem, memory, git and sqlite servers. The payment tools in the game are invented.

## Progress and sharing

The browser stores only the choices. The score is computed again each time. The shared text holds the score and a link with the choices in it, so whoever opens it sees a recomputed result. There is no name, no account and no tracking.
