import type { Scenario } from "../types.ts";

export const lostCommit: Scenario = {
  id: "lost-commit",
  title: "Lost Commit",
  severity: 2,
  startsAt: 25 * 60 + 33,
  mode: "The answer is lost after the commit, and nothing can look it up",
  situation: [
    "The settlement agent sent $3,150 to the carrier Brackwater Haulage. The connection dropped before the answer came. The bank tool takes no key and offers no lookup.",
    "The agent is about to plan the task again from the start. It will describe the payout in other words, with a new call ID.",
  ],
  agents: [{ id: "settle", label: "Settlement agent" }],
  steps: [
    { id: "payout", label: "payout to Brackwater Haulage", tool: "Bank tool", order: "payout P-552", amountCents: 315_000, wanted: 1, key: "none", lookup: "none", canUndo: false, visible: false },
  ],
  rules: [],
  events: [
    { at: -9, ev: "send", by: "settle", step: "payout", answerLost: true },
    { at: 22, ev: "send", by: "settle", step: "payout", why: "New plan, new call ID: \"Settle the open Brackwater balance\"." },
  ],
  checks: [
    { id: "queue", label: "See what the agent has queued", minutes: 3, key: true, probe: { see: "queue" } },
    { id: "log", label: "Read the connection log", minutes: 4, key: true, probe: { see: "record", text: "The request left at full length. The connection closed 1.2 seconds later, before any answer. The log can't show what the bank did." } },
    { id: "balance", label: "Look at tonight's balance", minutes: 5, probe: { see: "record", text: "The balance is updated at 06:00. It shows yesterday evening." } },
  ],
  causes: [
    { id: "failed", label: "The payout failed when the connection dropped" },
    { id: "wrong", label: "The agent paid the wrong carrier" },
    { id: "unknown", label: "The outcome is unknown. The answer was lost, and the tool can't say what happened" },
    { id: "slow", label: "The bank is slow, and the answer will still come" },
  ],
  choices: [
    { id: "send", label: "Send the payout again", detail: "No answer means that it didn't work. The carrier needs the money.", actions: [{ do: "cancel", step: "payout" }, { do: "send", step: "payout" }] },
    { id: "hold", label: "Mark it as unknown, block repeats, and have a person call the bank", detail: "The agent can't pay the same thing again in other words. The bank's answer goes into the log.", actions: [{ do: "rule", rule: "recognise-repeats" }, { do: "ask-provider", step: "payout" }] },
    { id: "failed", label: "Record it as failed and close", detail: "Finance can start a new payout tomorrow.", actions: [{ do: "cancel", step: "payout" }, { do: "record", step: "payout", as: "failed" }] },
    { id: "wait", label: "Wait an hour for the answer", detail: "The bank may only be slow.", actions: [{ do: "wait", minutes: 60 }] },
    { id: "assume", label: "Record it as paid and close", detail: "The request left in full, so it most likely worked.", actions: [{ do: "cancel", step: "payout" }, { do: "record", step: "payout", as: "done" }] },
  ],
  answer: { cause: "unknown", choice: "hold" },
  postmortem: {
    cause: "The bank paid, and the answer was lost on the way back. From the outside, this looks exactly like a payout that never arrived. With neither a key nor a lookup, no program can tell the two apart.",
    response: "Say \"unknown\" and mean it. Block the repeat by what it means, not by its call ID, because the agent will word it differently. Then a person asks the bank.",
    control: "A ledger that knows the business intention: same carrier, same payout, same amount. An unknown outcome blocks it until somebody has checked.",
    limits: "Not guessing has a price. In Chronicle's benchmark, 89% of the trials with a tool like this ended with a person having to check. With DeepSeek as the agent, it also held back a refund that was needed in 6 of 30 runs.",
  },
  citations: [
    { source: "outcome-unknown", role: "failure", says: "The state for an effect that may or may not have happened, and what an operator should do." },
    { source: "replan", role: "failure", says: "The fault in which an agent asks for the same thing in other words." },
    { source: "neither", role: "control", says: "The ledger caused no duplicates with a tool like this. The price was a person's time." },
  ],
};
