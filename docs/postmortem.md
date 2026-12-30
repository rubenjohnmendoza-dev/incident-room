# Postmortem

Date: 30 December 2026. Nothing here affected a real user. These are the mistakes made while building, and what found them.

## What went wrong

| What | Found by | Fix |
|---|---|---|
| **Three facts in the brief were wrong.** "0 of 23" was given to the wrong project, a status didn't exist in any of them, and "A8" isn't a counterexample | Looking up every fact in the other repositories before designing | The [design](product-design.md#corrections-to-the-first-brief) lists the corrections. A test keeps the numbers with the right project |
| **The recommended answer punished careful players.** In Lost Commit, doing all three checks made it come too late, and a worse answer won | A test that plays every combination, not only the recommended one | The agent's second plan now comes later |
| **Deleting the audit log earned 90 of 100 points.** The audit score was a share of good entries, and the harm was zero | Reading the first table of computed scores | Each bad entry now costs 10 points |
| **A weaker control went unnoticed.** Par comes from the recommended play, so when a rule stopped working, par moved with it and the score stayed at 100 | Putting in 73 faults on purpose. Three weren't caught | Par is fixed in a test. Two more tests cover the other gaps |
| **The scan for secrets had lost its most important pattern.** I had adapted it from another project with a search and replace, which also removed the check for Windows paths | Reading the script after the change | Each pattern now has to find a sample before the scan starts |
| **The live site answered over plain HTTP** | The first check of the live site | It is now sent to HTTPS. I committed that fix too early: the check still showed the old answer, and I had hidden its exit code. A minute later all 11 checks passed |
| **The first page made two claims without proof:** how long a shift takes, and that nothing is right or wrong | Reading each sentence on the screen as a claim | Both are gone |

## What didn't work well, and stays

- **Luck pays.** Recording the payout as paid without checking earns 90 points in Lost Commit, because it happened to be true. The page says that the record isn't right. In real life, it would also be a good result until the day it isn't.
- **Only one situation for each incident.** The same response could be right in another one. The table of all responses shows only this one.
- **Two of the seven rules are never broken** by a choice in the game. They are tested with changed scenarios.

## Decisions I would keep

- **Scenarios without results.** It made it impossible to write a consequence that the engine doesn't produce.
- **The past runs through the engine too.** The start of an incident can't contradict its timeline.
- **Links to a line at a fixed commit.** A citation that moves is no citation.

## What I would do differently

- Compute the first scores before writing down the scoring model. The weights looked fine on paper.
- Watch one person play before writing the other seven incidents.
