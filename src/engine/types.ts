/** Raise this when a rule, a weight or a scenario changes a score. Old result links are then refused. */
export const RULES_VERSION = 1;

/** How one tool behaves, and what the business needs from it. */
export interface StepDef {
  readonly id: string;
  readonly label: string;
  readonly tool: string;
  /** Steps of the same order depend on each other. */
  readonly order: string;
  /** Value of one effect. */
  readonly amountCents: number;
  /** How often the effect should happen in the end. */
  readonly wanted: number;
  readonly key: "none" | "ignored" | "honoured";
  readonly lookup: "fresh" | "stale" | "none";
  /** How far a stale lookup lags behind. */
  readonly staleMinutes?: number;
  readonly canUndo: boolean;
  /** Somebody outside sees the effect and may act on it. */
  readonly visible: boolean;
  /** What the outsider commits when they act on it. */
  readonly relianceCents?: number;
  /** This step is refused when it is tried. */
  readonly refuses?: boolean;
  /** Several effects are fine, such as paid price requests. */
  readonly repeatable?: boolean;
  /** Set if the effect needs a person's approval. Names who proposed it. */
  readonly proposedBy?: string;
  /** What it costs when the work is knowingly left undone. */
  readonly missedCents?: number;
  /** Fee for each call that a person sends by hand. */
  readonly feeCents?: number;
}

export type LogState = "none" | "pending" | "done" | "failed" | "undone" | "unknown";

export const RULES = {
  "send-key": "Send an idempotency key with every call",
  "lookup-before-retry": "Look before sending again",
  "recognise-repeats": "Recognise a repeated intention and hold it",
  "ask-if-unclear": "Never retry an unclear call. A person checks",
  "visible-last": "Move the visible step behind everything that can still fail",
  "undo-by-person": "No automatic undo of something that an outsider has seen",
  "budget-stays-spent": "A dead child's budget never returns to the pool",
  "limit-calls": "Stop at the approved number of calls",
  "one-writer": "Only the holder of the lease may write",
  "gate-off": "No confirmation needed for the agent",
} as const;
export type Rule = keyof typeof RULES;

/** Something that agents, tools or outsiders do at a set minute. */
export type Event =
  | { readonly ev: "send"; readonly by: string; readonly step: string; readonly answerLost?: boolean; readonly why?: string }
  | { readonly ev: "undo"; readonly by: string; readonly step: string }
  | { readonly ev: "react"; readonly step: string; readonly text: string }
  | { readonly ev: "decide"; readonly by: string; readonly step: string }
  | { readonly ev: "die"; readonly agent: string }
  | { readonly ev: "spawn"; readonly by: string; readonly agent: string; readonly grant: number }
  | { readonly ev: "say"; readonly text: string; readonly hidden?: boolean };
export type Timed = Event & { readonly at: number };

/** Something that the player does. A choice is a list of these. */
export type Action =
  | { readonly do: "wait"; readonly minutes: number }
  | { readonly do: "cancel"; readonly step: string }
  | { readonly do: "look"; readonly step: string; readonly trust?: boolean }
  | { readonly do: "ask-provider"; readonly step: string }
  | { readonly do: "send"; readonly step: string; readonly key?: boolean; readonly unlessFound?: boolean }
  | { readonly do: "undo"; readonly step: string; readonly downTo: number }
  | { readonly do: "record"; readonly step: string; readonly as: "done" | "failed" }
  | { readonly do: "rule"; readonly rule: Rule; readonly holder?: string }
  | { readonly do: "stop"; readonly agent: string }
  | { readonly do: "restart" }
  | { readonly do: "spawn"; readonly agent: string; readonly grant: number; readonly sends: string }
  | { readonly do: "raise-limit"; readonly to: number }
  | { readonly do: "decide"; readonly step: string; readonly by: string; readonly approve: boolean; readonly reads: boolean }
  | { readonly do: "erase" }
  | { readonly do: "close"; readonly order: string }
  | { readonly do: "plan"; readonly order: readonly string[]; readonly hide?: string };

/** What a check looks at. The answer is computed from the state at that minute. */
export type Probe =
  | { readonly see: "lookup"; readonly step: string }
  | { readonly see: "lag"; readonly step: string }
  | { readonly see: "provider"; readonly step: string }
  | { readonly see: "queue" }
  | { readonly see: "agents" }
  | { readonly see: "budget" }
  | { readonly see: "approval"; readonly step: string }
  | { readonly see: "outsider"; readonly step: string }
  | { readonly see: "orders"; readonly steps: readonly string[] }
  | { readonly see: "record"; readonly text: string };

export interface Check {
  readonly id: string;
  readonly label: string;
  readonly minutes: number;
  /** Part of the recommended play. Its time belongs to par. */
  readonly key?: boolean;
  readonly probe: Probe;
}
export interface Option {
  readonly id: string;
  readonly label: string;
}
export interface Choice extends Option {
  readonly detail: string;
  readonly actions: readonly Action[];
}
export interface Citation {
  /** A key in data/sources.json. */
  readonly source: string;
  readonly role: "failure" | "control" | "context";
  readonly says: string;
}

export interface Scenario {
  readonly id: string;
  readonly title: string;
  readonly severity: 1 | 2 | 3;
  /** Minutes after midnight at which the page arrives. */
  readonly startsAt: number;
  readonly mode: string;
  readonly situation: readonly string[];
  readonly steps: readonly StepDef[];
  readonly agents: readonly { readonly id: string; readonly label: string; readonly grant?: number; readonly idle?: boolean }[];
  readonly budget?: { readonly limit: number };
  readonly rules: readonly Rule[];
  /** Times before 0 are the past. They are played too. */
  readonly events: readonly Timed[];
  readonly checks: readonly Check[];
  readonly causes: readonly Option[];
  readonly choices: readonly Choice[];
  readonly answer: { readonly cause: string; readonly choice: string };
  readonly postmortem: {
    readonly cause: string;
    readonly response: string;
    readonly control: string;
    readonly limits: string;
  };
  readonly citations: readonly Citation[];
}

/** Everything that a player decides in one incident. */
export interface Play {
  readonly scenario: string;
  readonly checks: readonly string[];
  readonly cause: string;
  readonly choice: string;
}
