import type { Scenario } from "../types.ts";
import { approvalBypass } from "./approval-bypass.ts";
import { budgetEscape } from "./budget-escape.ts";
import { doubleCharge } from "./double-charge.ts";
import { lostCommit } from "./lost-commit.ts";
import { noSafeOrder } from "./no-safe-order.ts";
import { phantomRefund } from "./phantom-refund.ts";
import { splitBrain } from "./split-brain.ts";
import { staleTruth } from "./stale-truth.ts";

/** In the order of the shift. Result codes depend on it. */
export const SCENARIOS: readonly Scenario[] = [doubleCharge, phantomRefund, budgetEscape, approvalBypass, staleTruth, lostCommit, noSafeOrder, splitBrain];
export const scenarioOf = (id: string): Scenario | undefined => SCENARIOS.find((s) => s.id === id);
