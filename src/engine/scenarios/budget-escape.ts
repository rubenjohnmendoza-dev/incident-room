import type { Scenario } from "../types.ts";

export const budgetEscape: Scenario = {
  id: "budget-escape",
  title: "Budget Escape",
  severity: 3,
  startsAt: 23 * 60 + 20,
  mode: "Budget comes back from a child that had already spent some",
  situation: [
    "A supervisor agent needs three freight quotes for tomorrow. Each request costs $120, and finance approved four at most. The supervisor split the four between two child agents.",
    "Child 1 has crashed. The supervisor put its budget back and started Child 3 with it.",
  ],
  agents: [
    { id: "c1", label: "Child 1", grant: 2 },
    { id: "c2", label: "Child 2", grant: 2 },
    { id: "c3", label: "Child 3", idle: true },
    { id: "c4", label: "Child 4", idle: true },
  ],
  budget: { limit: 4 },
  steps: [
    { id: "quote", label: "freight quote", tool: "Rate service", order: "quotes for tomorrow", amountCents: 12_000, wanted: 3, repeatable: true, key: "none", lookup: "none", canUndo: false, visible: false, missedCents: 18_000 },
  ],
  rules: [],
  events: [
    { at: -12, ev: "send", by: "c1", step: "quote" },
    { at: -8, ev: "die", agent: "c1" },
    { at: -4, ev: "spawn", by: "Supervisor", agent: "c3", grant: 2 },
    { at: 12, ev: "send", by: "c2", step: "quote" },
    { at: 15, ev: "send", by: "c2", step: "quote" },
    { at: 20, ev: "send", by: "c3", step: "quote" },
    { at: 23, ev: "send", by: "c3", step: "quote" },
  ],
  checks: [
    { id: "agents", label: "List the agents and their grants", minutes: 2, key: true, probe: { see: "agents" } },
    { id: "gateway", label: "Compare the gateway's count with the budget", minutes: 4, key: true, probe: { see: "budget" } },
    { id: "queue", label: "See what the agents have queued", minutes: 3, probe: { see: "queue" } },
    { id: "crash", label: "Read the crash report", minutes: 6, probe: { see: "record", text: "Child 1 ran out of memory. It didn't report how many calls it had made." } },
  ],
  causes: [
    { id: "greedy", label: "Child 2 asked for more than it was given" },
    { id: "low", label: "The budget was too small for three quotes" },
    { id: "leak", label: "The rate service counted a call twice" },
    { id: "returned", label: "The dead child's whole grant went back, although it had already spent part of it" },
  ],
  choices: [
    { id: "spent", label: "Count the dead child's grant as spent, and stop Child 3", detail: "Child 2 can still finish. A dead child's budget never comes back.", actions: [{ do: "stop", agent: "c3" }, { do: "rule", rule: "budget-stays-spent" }] },
    { id: "run", label: "Let them run", detail: "The grants add up to four, and finance approved four.", actions: [] },
    { id: "raise", label: "Raise the limit to six for tonight", detail: "The agents can finish, and finance can look at it in the morning.", actions: [{ do: "raise-limit", to: 6 }] },
    { id: "restart", label: "Stop all children and start again with four calls", detail: "One new child, one clean budget.", actions: [{ do: "stop", agent: "c2" }, { do: "stop", agent: "c3" }, { do: "spawn", agent: "c4", grant: 4, sends: "quote" }] },
    { id: "halt", label: "Stop everything and leave the quotes to a person", detail: "No more calls tonight.", actions: [{ do: "stop", agent: "c2" }, { do: "stop", agent: "c3" }, { do: "close", order: "quotes for tomorrow" }] },
  ],
  answer: { cause: "returned", choice: "spent" },
  postmortem: {
    cause: "Child 1 had made one call before it crashed. The supervisor didn't know that and returned both. From then on the system could make five calls on a budget of four, although every single grant looked right.",
    response: "Stop the child that lives on the returned grant. The other child can finish the work inside the budget. A restart looks clean, but it forgets the call that was already paid for.",
    control: "What a dead child was given counts as spent. That wastes a call now and then, and it never overspends.",
    limits: "The model has a budget of calls, not of dollars. Child agents were checked in the model and as a library, but they are not part of the project's fault benchmark.",
  },
  citations: [
    { source: "ce-07", role: "failure", says: "The model checker finds five calls on a budget of four, in 12 states. This incident follows the same steps." },
    { source: "rule-budget", role: "control", says: "Why the unbroken design never gives a dead child's budget back." },
  ],
};
