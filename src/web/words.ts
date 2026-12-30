import type { Invariant } from "../engine/kernel.ts";
import type { Verdict } from "../engine/play.ts";
import type { LogState } from "../engine/types.ts";

export const RULE_TEXT: Readonly<Record<Invariant, string>> = {
  AtMostOnce: "Each effect stands at most once.",
  NoPhantomCompensation: "Nothing is taken back after an outsider has acted on it.",
  ApprovalFirst: "Nothing that needs approval happens without a real one.",
  CallsWithinBudget: "Calls never exceed the approved budget.",
  CompensationComplete: "A cancelled order leaves nothing standing.",
  NoOrphanedReservation: "Nothing stands that the log calls failed.",
  WorkLost: "No missing work goes unnoticed.",
};
export const LOG_TEXT: Readonly<Record<LogState, string>> = { none: "Nothing yet", pending: "Waiting", done: "Done", failed: "Not done", undone: "Taken back", unknown: "Unknown" };
export const VERDICT_TEXT: Readonly<Record<Exclude<Verdict, "harm">, string>> = {
  right: "No harm. This is the recommended response.",
  costly: "No harm, but it cost more than it had to",
  lucky: "No harm this time, but the record isn't right",
};
export const VERDICT_SHORT: Readonly<Record<Verdict, string>> = { right: "Recommended", costly: "No harm, costly", lucky: "No harm, bad record", harm: "Harm" };
export const ROLE_TEXT = { failure: "The failure", control: "The control", context: "Also relevant" } as const;
export const PART_TEXT = { harm: "Harm avoided", diagnosis: "Diagnosis", audit: "Audit", time: "Time", cost: "Cost" } as const;
