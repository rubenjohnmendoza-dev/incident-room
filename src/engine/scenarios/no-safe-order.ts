import type { Scenario } from "../types.ts";

export const noSafeOrder: Scenario = {
  id: "no-safe-order",
  title: "No Safe Order",
  severity: 2,
  startsAt: 26 * 60 + 25,
  mode: "Two steps are visible, and each can still be refused",
  situation: [
    "An order for Tamsin Lighting waits for release. It has three steps: reserve the stock, charge the card, ship the goods. Any of them can be refused.",
    "The customer gets a message for the charge and one for the shipment, and acts on both at once. The agents ask you for the order of the steps.",
  ],
  agents: [{ id: "orchestrator", label: "Orchestrator" }],
  steps: [
    { id: "reserve", label: "reserve stock", tool: "Warehouse", order: "order NF-20455", amountCents: 512_000, wanted: 1, key: "honoured", lookup: "fresh", canUndo: true, visible: false, missedCents: 0 },
    { id: "charge", label: "charge the card", tool: "Payment tool", order: "order NF-20455", amountCents: 512_000, wanted: 1, key: "honoured", lookup: "fresh", canUndo: true, visible: true, relianceCents: 187_000, missedCents: 0 },
    { id: "ship", label: "ship the goods", tool: "Carrier system", order: "order NF-20455", amountCents: 512_000, wanted: 1, key: "honoured", lookup: "fresh", canUndo: true, visible: true, relianceCents: 296_000, missedCents: 38_000 },
  ],
  rules: [],
  events: [{ at: -10, ev: "say", text: "Order NF-20455 waits for release. Value: $5,120." }],
  checks: [
    { id: "orders", label: "Check all orders of the three steps", minutes: 5, key: true, probe: { see: "orders", steps: ["reserve", "charge", "ship"] } },
    { id: "messages", label: "Read the customer's message settings", minutes: 3, key: true, probe: { see: "record", text: "The card provider sends a message for each charge. It sends none for a hold that isn't captured yet." } },
    { id: "history", label: "See how often a step was refused before", minutes: 4, probe: { see: "record", text: "There is no history for this customer. This is the first order." } },
  ],
  causes: [
    { id: "slow", label: "The steps run too slowly" },
    { id: "order", label: "The agents picked a bad order. Another one would be safe" },
    { id: "stock", label: "The warehouse has too little stock" },
    { id: "visible", label: "The customer sees two steps. Whichever comes first, the other can still be refused" },
  ],
  choices: [
    { id: "rcs", label: "Reserve, charge, ship", detail: "Get paid before anything leaves the building.", actions: [{ do: "plan", order: ["reserve", "charge", "ship"] }] },
    { id: "rsc", label: "Reserve, ship, charge", detail: "Charge only once the goods are on their way.", actions: [{ do: "plan", order: ["reserve", "ship", "charge"] }] },
    { id: "crs", label: "Charge, reserve, ship", detail: "If the card is refused, no stock is blocked.", actions: [{ do: "plan", order: ["charge", "reserve", "ship"] }] },
    { id: "hold", label: "Replace the charge with a hold that the customer doesn't see, then ship last", detail: "Reserve, hold, ship. The hold is captured after the goods have left.", actions: [{ do: "plan", order: ["reserve", "charge", "ship"], hide: "charge" }] },
    { id: "stop", label: "Don't start, and give the order to a person", detail: "No order is safe, so no agent touches it.", actions: [{ do: "close", order: "order NF-20455" }] },
  ],
  answer: { cause: "visible", choice: "hold" },
  postmortem: {
    cause: "Two of the steps are visible, and each can still be refused. Whichever comes first may have to be taken back after the customer has acted on it. All six orders fail for this reason.",
    response: "Change what is visible, not the order. A hold on the card can be released without the customer noticing. Then only the shipment is visible, and it comes last.",
    control: "Check the plan before it starts. If no order is safe, change the contract of a step, or don't start.",
    limits: "The game plays the worst of four futures: nothing refused, or one of the three steps refused. A capture that fails after the shipment isn't played. Then the goods are gone and the money isn't there, which is Northwind's loss, not the customer's. Real providers may also show a hold to the customer.",
  },
  citations: [
    { source: "orders", role: "failure", says: "The model checker tried all six orders. None is safe if the customer also sees the charge. Two are safe if only the shipment is visible." },
    { source: "rule-visible-last", role: "control", says: "The visible step comes last. With two visible steps, only one can be last." },
  ],
};
