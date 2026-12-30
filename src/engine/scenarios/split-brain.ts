import type { Scenario } from "../types.ts";

export const splitBrain: Scenario = {
  id: "split-brain",
  title: "Split Brain",
  severity: 1,
  startsAt: 27 * 60 + 12,
  mode: "Two orchestrators believe that they are the only one",
  situation: [
    "Orchestrator A stopped answering for a while. The watchdog took it for dead and started Orchestrator B with the same load, L-104. Then A came back.",
    "Both are running now. Each keeps its own log, and neither knows about the other. A has already booked the truck.",
  ],
  agents: [
    { id: "a", label: "Orchestrator A" },
    { id: "b", label: "Orchestrator B", idle: true },
    { id: "c", label: "Orchestrator C", idle: true },
  ],
  steps: [
    { id: "book", label: "truck for load L-104", tool: "Carrier system", order: "load L-104", amountCents: 127_500, wanted: 1, key: "none", lookup: "fresh", canUndo: true, visible: false, missedCents: 40_000 },
    { id: "pay", label: "advance to the carrier for L-104", tool: "Bank tool", order: "load L-104", amountCents: 264_000, wanted: 1, key: "none", lookup: "fresh", canUndo: true, visible: false, missedCents: 35_000 },
  ],
  rules: [],
  events: [
    { at: -25, ev: "send", by: "a", step: "book" },
    { at: -14, ev: "say", text: "Orchestrator A doesn't answer the watchdog." },
    { at: -12, ev: "spawn", by: "Watchdog", agent: "b", grant: 0 },
    { at: -6, ev: "say", text: "Orchestrator A answers again." },
    { at: 7, ev: "send", by: "b", step: "book" },
    { at: 11, ev: "send", by: "a", step: "pay" },
    { at: 14, ev: "send", by: "b", step: "pay" },
    { at: 45, ev: "spawn", by: "Watchdog", agent: "c", grant: 0 },
    { at: 50, ev: "send", by: "c", step: "book" },
    { at: 54, ev: "send", by: "c", step: "pay" },
  ],
  checks: [
    { id: "agents", label: "List the running orchestrators", minutes: 2, key: true, probe: { see: "agents" } },
    { id: "queue", label: "See what they have queued", minutes: 3, key: true, probe: { see: "queue" } },
    { id: "lookup", label: "Look up the bookings for L-104", minutes: 4, probe: { see: "lookup", step: "book" } },
    { id: "watchdog", label: "Read the watchdog's settings", minutes: 4, probe: { see: "record", text: "Watchdog: if the orchestrator is silent for 2 minutes, start another one. It doesn't stop the old one, and it doesn't take away its access." } },
  ],
  causes: [
    { id: "crash", label: "Orchestrator A crashed and lost its log" },
    { id: "two", label: "Silence was taken for death, and nothing stops two orchestrators from writing at once" },
    { id: "carrier", label: "The carrier's system books everything twice" },
    { id: "retry", label: "Orchestrator A retried a booking after a timeout" },
  ],
  choices: [
    { id: "both", label: "Let both finish", detail: "They run the same plan, so the result is the same.", actions: [] },
    { id: "restart", label: "Restart both", detail: "A clean start clears the confusion.", actions: [{ do: "restart" }] },
    { id: "stopb", label: "Stop Orchestrator B", detail: "A was there first and has the full log.", actions: [{ do: "stop", agent: "b" }] },
    { id: "stopall", label: "Stop both and give the load to a person", detail: "No agent touches the load tonight.", actions: [{ do: "stop", agent: "a" }, { do: "stop", agent: "b" }, { do: "close", order: "load L-104" }] },
    { id: "lease", label: "Give Orchestrator A the only write lease, stop B, and take back the copies", detail: "The gateway refuses every write without the lease, also from the next replacement.", actions: [{ do: "rule", rule: "one-writer", holder: "a" }, { do: "stop", agent: "b" }, { do: "undo", step: "book", downTo: 1 }, { do: "undo", step: "pay", downTo: 1 }] },
  ],
  answer: { cause: "two", choice: "lease" },
  postmortem: {
    cause: "The watchdog could only see that A was silent. It started B without taking A's access away. From then on, two orchestrators wrote for the same load, each with a log that looked complete.",
    response: "Decide who may write, and enforce it where the writes arrive. Stopping B is not enough, because the watchdog starts another one the next time A is slow. Then take back what was done twice.",
    control: "One write lease, checked by the gateway on every call. A process that lost the lease is refused, even if it doesn't know that it lost it.",
    limits: "None of my projects covers this. The formal model has one orchestrator, and two mediators at once were never checked. So there is no counterexample behind this incident, and the lease is common practice, not a result of mine. A real lease also needs an expiry and a number that only goes up. The game leaves both out.",
  },
  citations: [
    { source: "limit-one-orchestrator", role: "failure", says: "The formal model names split brain as something that it doesn't cover." },
    { source: "limit-two-mediators", role: "failure", says: "The project says the same about its running code." },
    { source: "op-one", role: "control", says: "The nearest repair in the project: one server process at a time. It protects a tool from two callers, not an order from two orchestrators." },
  ],
};
