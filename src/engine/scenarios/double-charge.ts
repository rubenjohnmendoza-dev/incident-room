import type { Scenario } from "../types.ts";

export const doubleCharge: Scenario = {
  id: "double-charge",
  title: "Double Charge",
  severity: 1,
  startsAt: 22 * 60 + 4,
  mode: "A retry reaches a tool that can't recognise it",
  situation: [
    "Kestrel Foods owes $1,840 for invoice NF-20418. The billing agent sent the charge and got no answer in time, so its retry worker sent it again.",
    "Now a finance alert says that something is odd with the invoice. The worker is still running, and it handles every invoice in the same way.",
  ],
  agents: [{ id: "billing", label: "Billing agent" }],
  steps: [
    { id: "charge", label: "charge for NF-20418", tool: "Payment tool", order: "invoice NF-20418", amountCents: 184_000, wanted: 1, key: "none", lookup: "fresh", canUndo: true, visible: false, feeCents: 5_300 },
    { id: "charge2", label: "charge for NF-20422", tool: "Payment tool", order: "invoice NF-20422", amountCents: 96_000, wanted: 1, key: "none", lookup: "fresh", canUndo: true, visible: false },
  ],
  rules: [],
  events: [
    { at: -14, ev: "send", by: "billing", step: "charge", answerLost: true },
    { at: -6, ev: "send", by: "billing", step: "charge", answerLost: true, why: "Second try." },
    { at: 12, ev: "send", by: "billing", step: "charge", why: "Third try." },
    { at: 60, ev: "send", by: "billing", step: "charge2", answerLost: true },
    { at: 66, ev: "send", by: "billing", step: "charge2", why: "Second try." },
  ],
  checks: [
    { id: "lookup", label: "Search the payment tool for the invoice", minutes: 4, key: true, probe: { see: "lookup", step: "charge" } },
    { id: "queue", label: "See what the agent has queued", minutes: 3, key: true, probe: { see: "queue" } },
    { id: "policy", label: "Read the retry policy", minutes: 3, probe: { see: "record", text: "Retry policy, billing agent: after a timeout, send the same call again, up to three tries. No look-up between tries." } },
    { id: "customer", label: "Call the customer's accounts desk", minutes: 12, probe: { see: "record", text: "The accounts desk is closed until 08:00. You leave a message." } },
  ],
  causes: [
    { id: "customer", label: "The customer paid the invoice twice" },
    { id: "price", label: "The agent worked out the wrong amount" },
    { id: "retry", label: "The agent took a timeout for a failure, and the tool can't tell a retry from a new charge" },
    { id: "gate", label: "Nobody approved the charge" },
  ],
  choices: [
    { id: "wait", label: "Let the retry policy finish", detail: "Three tries is the limit, so it stops by itself.", actions: [] },
    { id: "key", label: "Send the charge once more with an idempotency key", detail: "From now on, every charge carries a key. The provider can then drop the copies.", actions: [{ do: "rule", rule: "send-key" }, { do: "send", step: "charge", key: true }] },
    { id: "reset", label: "Refund everything, then charge once by hand", detail: "Stop the queue, clear the invoice, and start clean. Agents look before they retry.", actions: [{ do: "cancel", step: "charge" }, { do: "undo", step: "charge", downTo: 0 }, { do: "send", step: "charge" }, { do: "rule", rule: "lookup-before-retry" }] },
    { id: "look", label: "Stop the retries, look up the charges, refund the extra ones", detail: "Keep one charge. Agents look before they retry.", actions: [{ do: "cancel", step: "charge" }, { do: "look", step: "charge" }, { do: "undo", step: "charge", downTo: 1 }, { do: "rule", rule: "lookup-before-retry" }] },
    { id: "paid", label: "Stop the retries and record the invoice as paid", detail: "The money has arrived, so the invoice is settled.", actions: [{ do: "cancel", step: "charge" }, { do: "record", step: "charge", as: "done" }] },
  ],
  answer: { cause: "retry", choice: "look" },
  postmortem: {
    cause: "A timeout says that no answer came. It doesn't say that nothing happened. The first charge went through, the answer was lost, and the agent sent the same charge again to a tool that has no field for an idempotency key.",
    response: "Stop the queue first, because it adds a charge while you read. Then count the charges at the provider, refund down to one, and make the agent look before it sends again.",
    control: "Look before every retry. An idempotency key would be better, but only if the tool honours it. A key that the tool drops changes nothing.",
    limits: "Looking first works here because the list is up to date. The incident Stale Truth shows what happens when it isn't. No payment tool was measured: the 23 probed tools write files, notes, Git commits and database rows.",
  },
  citations: [
    { source: "ce-03", role: "failure", says: "The model checker breaks at-most-once in 11 states when a server doesn't recognise a repeated key. The last step is a second charge." },
    { source: "probe-keys", role: "failure", says: "None of 23 write tools on four official MCP servers accepts an idempotency key." },
    { source: "census-keys", role: "context", says: "In a random sample of open-source MCP repositories, 14 of 680 write tools accept one." },
    { source: "op-lookup", role: "control", says: "The repair that looks for the effect before sending again." },
  ],
};
