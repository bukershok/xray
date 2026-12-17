import type { Exchange, Recording } from '../model';
import type { Story } from '../story';

export type Severity = 'critical' | 'warning' | 'pass';

export interface Finding {
  /** Stable within a recording: rule id plus what it is about. */
  id: string;
  ruleId: string;
  severity: Severity;
  title: string;
  /** What is wrong and why, in plain words. */
  explanation: string;
  /** The facts that show it. */
  evidence: string;
  fix?: string;
  /** Story step ids (exchange ids) that show the problem. */
  stepIds: string[];
  confidence: 'certain' | 'likely';
  /** Higher means more likely to be the root cause when several findings fire. */
  priority: number;
}

export interface RuleContext {
  recording: Recording;
  story: Story;
  exchanges: Exchange[];
  /** Requests that browser extensions made. Never part of `exchanges`. */
  extensionExchanges: Exchange[];
}

export interface Rule {
  id: string;
  /** What the rule checks, for the list of checks shown to people. */
  checks: string;
  run(ctx: RuleContext): Finding[];
}
