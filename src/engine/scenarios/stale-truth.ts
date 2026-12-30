import type { Scenario } from "../types.ts";

export const staleTruth: Scenario = {
  id: "stale-truth",
  title: "Stale Truth",
  severity: 2,
  startsAt: 24 * 60 + 41,
  mode: "\"Nothing found\" is taken for \"didn't happen\"",
  situation: [
    "The booking agent reserved a truck for load L-88, and the carrier's system was too slow to answer. The agent did the careful thing: it looked the booking up before trying again. The list was empty.",
    "It is about to book the truck again. Load L-91 is next in line, with the same carrier.",
  ],
  agents: [{ id: "booking", label: "Booking agent" }],
  steps: [
    { id: "book", label: "truck for load L-88", tool: "Carrier system", order: "load L-88", amountCents: 68_000, wanted: 1, key: "ignored", lookup: "stale", staleMinutes: 30, canUndo: true, visible: false },
    { id: "book2", label: "truck for load L-91", tool: "Carrier system", order: "load L-91", amountCents: 74_000, wanted: 1, key: "ignored", lookup: "stale", staleMinutes: 30, canUndo: true, visible: false },
  ],
  rules: ["lookup-before-retry"],
  events: [
    { at: -6, ev: "send", by: "booking", step: "book", answerLost: true },
    { at: -1, ev: "say", text: "Booking agent looks up the truck for load L-88: nothing found." },
    { at: 8, ev: "send", by: "booking", step: "book", why: "Second try." },
    { at: 60, ev: "send", by: "booking", step: "book2", answerLost: true },
    { at: 66, ev: "send", by: "booking", step: "book2", why: "Second try." },
  ],
  checks: [
    { id: "lookup", label: "Look the booking up again", minutes: 3, probe: { see: "lookup", step: "book" } },
    { id: "lag", label: "Find the newest record in the list", minutes: 4, key: true, probe: { see: "lag", step: "book" } },
    { id: "queue", label: "See what the agent has queued", minutes: 3, probe: { see: "queue" } },
    { id: "status", label: "Read the carrier's status page", minutes: 3, probe: { see: "record", text: "Carrier status page: bookings work normally. Search results may be delayed tonight." } },
  ],
  causes: [
    { id: "lag", label: "The list lags behind by more than the agent assumes" },
    { id: "lost", label: "The first booking never reached the carrier" },
    { id: "noretry", label: "The agent didn't check before trying again" },
    { id: "full", label: "The carrier has no trucks left" },
  ],
  choices: [
    { id: "agent", label: "Let the agent book again", detail: "It looked first. That is the right procedure.", actions: [] },
    { id: "look", label: "Look once more yourself, and book only if nothing is there", detail: "A second look a few minutes later makes sure.", actions: [{ do: "cancel", step: "book" }, { do: "look", step: "book", trust: true }, { do: "send", step: "book", unlessFound: true }] },
    { id: "key", label: "Book again with an idempotency key", detail: "The carrier's system accepts keys, so a copy can't do harm.", actions: [{ do: "cancel", step: "book" }, { do: "send", step: "book", key: true }] },
    { id: "fail", label: "Record the booking as failed and plan without the truck", detail: "Nothing was found, so nothing was booked.", actions: [{ do: "cancel", step: "book" }, { do: "record", step: "book", as: "failed" }] },
    { id: "person", label: "Hold the retry and ask the carrier directly", detail: "Release any extra truck. From now on, a person checks when an outcome is unclear.", actions: [{ do: "cancel", step: "book" }, { do: "ask-provider", step: "book" }, { do: "undo", step: "book", downTo: 1 }, { do: "rule", rule: "ask-if-unclear" }] },
  ],
  answer: { cause: "lag", choice: "person" },
  postmortem: {
    cause: "The booking went through. The list was 30 minutes behind, and the agent assumed five. \"Nothing found\" was true for the list and wrong for the world.",
    response: "Hold the retry and ask somebody who sees the carrier's own books. A second look at the same late list gives the same wrong answer.",
    control: "Only a record that is found counts as proof. If the list may be late and the outcome is unclear, a person checks.",
    limits: "This is a failure of my own system, not only of others. In held-out scenario h19 the repaired plan trusted a late lookup and booked twice. Asking a person is safe but slow, and it doesn't scale to many unclear calls.",
  },
  citations: [
    { source: "h19", role: "failure", says: "One of two held-out scenarios in which my repaired plan did harm. The lookup lagged by 3 seconds, and the plan assumed 0.4." },
    { source: "ce-08", role: "failure", says: "The model checker breaks the design in 10 states if an empty lookup counts as proof." },
    { source: "op-ask", role: "control", says: "The repair that never retries and asks a person." },
  ],
};
