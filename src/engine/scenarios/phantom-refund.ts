import type { Scenario } from "../types.ts";

export const phantomRefund: Scenario = {
  id: "phantom-refund",
  title: "Phantom Refund",
  severity: 2,
  startsAt: 22 * 60 + 47,
  mode: "An undo doesn't reach what an outsider did in between",
  situation: [
    "The claims agent refunded $2,310 to Orrin Textiles for a lost pallet, and told them so. Then it asked the insurer to cover the loss. The insurer refused.",
    "The agent's plan now takes the refund back. A second claim, from Halden Glass, runs through the same plan later tonight.",
  ],
  agents: [{ id: "claims", label: "Claims agent" }],
  steps: [
    { id: "refund", label: "refund to Orrin Textiles", tool: "Payment tool", order: "claim CL-771", amountCents: 231_000, wanted: 0, key: "none", lookup: "fresh", canUndo: true, visible: true, relianceCents: 264_000 },
    { id: "cover", label: "insurance cover for CL-771", tool: "Insurer", order: "claim CL-771", amountCents: 231_000, wanted: 0, key: "none", lookup: "fresh", canUndo: false, visible: false, refuses: true },
    { id: "refund2", label: "refund to Halden Glass", tool: "Payment tool", order: "claim CL-774", amountCents: 145_000, wanted: 0, key: "none", lookup: "fresh", canUndo: true, visible: true, relianceCents: 158_000 },
    { id: "cover2", label: "insurance cover for CL-774", tool: "Insurer", order: "claim CL-774", amountCents: 145_000, wanted: 0, key: "none", lookup: "fresh", canUndo: false, visible: false, refuses: true },
  ],
  rules: [],
  events: [
    { at: -42, ev: "send", by: "claims", step: "refund" },
    { at: -30, ev: "react", step: "refund", text: "Orrin Textiles orders replacement goods for $2,640, counting on the refund." },
    { at: -5, ev: "send", by: "claims", step: "cover" },
    { at: 18, ev: "undo", by: "claims", step: "refund" },
    { at: 70, ev: "send", by: "claims", step: "refund2" },
    { at: 76, ev: "react", step: "refund2", text: "Halden Glass orders replacement goods for $1,580, counting on the refund." },
    { at: 82, ev: "send", by: "claims", step: "cover2" },
    { at: 95, ev: "undo", by: "claims", step: "refund2" },
  ],
  checks: [
    { id: "queue", label: "See what the agent has queued", minutes: 3, key: true, probe: { see: "queue" } },
    { id: "customer", label: "Ask Orrin Textiles if they have used the refund", minutes: 9, key: true, probe: { see: "outsider", step: "refund" } },
    { id: "insurer", label: "Read the insurer's answer", minutes: 4, probe: { see: "record", text: "Insurer: cover refused. The pallet was not declared before transport. This decision is final." } },
    { id: "plan", label: "Read the agent's plan", minutes: 3, probe: { see: "record", text: "Plan for claims: 1. Refund the customer. 2. Ask the insurer for cover. If a step is refused, take back the steps before it." } },
  ],
  causes: [
    { id: "order", label: "The step that the customer sees came before a step that could still be refused" },
    { id: "slow", label: "The undo was too slow. A faster one would have worked" },
    { id: "insurer", label: "The insurer made a mistake" },
    { id: "double", label: "The refund was paid twice" },
  ],
  choices: [
    { id: "run", label: "Let the agent take the refund back", detail: "The plan has an undo for exactly this case.", actions: [] },
    { id: "fast", label: "Take the refund back right now", detail: "The sooner it is gone, the less the customer notices.", actions: [{ do: "undo", step: "refund", downTo: 0 }] },
    { id: "settle", label: "Keep the refund, stop automatic undos, and move the refund to the end of the plan", detail: "Northwind carries this loss. From now on the insurer answers first.", actions: [{ do: "cancel", step: "refund" }, { do: "rule", rule: "undo-by-person" }, { do: "rule", rule: "visible-last" }] },
    { id: "cancel", label: "Keep this refund and close the incident", detail: "Cancel the queued undo. One loss is acceptable.", actions: [{ do: "cancel", step: "refund" }] },
    { id: "again", label: "Ask the insurer again", detail: "If they agree this time, nothing has to be taken back.", actions: [{ do: "send", step: "cover" }] },
  ],
  answer: { cause: "order", choice: "settle" },
  postmortem: {
    cause: "The refund was visible at once, and the insurer could still say no. By then the customer had ordered replacement goods. Taking the refund back would make every ledger look right and leave the customer with the bill.",
    response: "Keep the refund and carry the loss. Undoing it moves the damage to somebody who relied on you. Then change the plan before the next claim runs through it.",
    control: "Put the visible step behind everything that can still fail. A faster undo is no control: in counterexample 13 the news is never late, and the harm still happens.",
    limits: "The model checked a shipment that is announced before the charge. This incident applies the same rule to a refund. The model doesn't say who should pay once the harm is done. That is a business decision.",
  },
  citations: [
    { source: "ce-06", role: "failure", says: "The visible step comes first, a later one is refused, and the undo comes after the outsider has acted." },
    { source: "ce-13", role: "failure", says: "The same result, even if the outsider can only act while the effect still stands." },
    { source: "rule-visible-last", role: "control", says: "The rule that the unbroken design follows." },
  ],
};
