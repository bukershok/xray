import type { Step } from '../story';

export type DiffKind =
  | 'cookie-attribute'
  | 'cookie-withheld'
  | 'cookie-refused'
  | 'cookie-missing'
  | 'status'
  | 'redirect'
  | 'failure'
  | 'auth'
  | 'login-details'
  | 'step-missing'
  | 'step-extra'
  | 'loop'
  | 'sign-in'
  | 'sign-in-stage'
  | 'sign-in-address'
  | 'encryption'
  | 'tls'
  | 'header'
  | 'api-missing'
  | 'api-failed'
  | 'api-auth';

export interface Difference {
  id: string;
  kind: DiffKind;
  /** 3: state such as cookies and tokens. 2: the flow itself. 1: minor. */
  weight: 1 | 2 | 3;
  /** Position of the aligned row where it appears. */
  row: number;
  aStepId?: string;
  bStepId?: string;
  label: string;
  a: string;
  b: string;
}

/** The parts of the insights that are compared, as headed in the compare screen. */
export type InsightGroup = 'sign-in' | 'cookies' | 'security' | 'apis';

/** A difference in what the runs show beyond their steps: sign-in, cookies, security, APIs. */
export interface InsightDifference extends Omit<Difference, 'row'> {
  group: InsightGroup;
  /** One plain sentence: why this may matter. */
  note: string;
  /** Aligned row of the linked step, when the difference has one. */
  row?: number;
}

export interface AlignedRow {
  a?: Step;
  b?: Step;
  key: string;
  differs: boolean;
}

export interface HostPair {
  a: string;
  b: string;
}

export interface Comparison {
  rows: AlignedRow[];
  /** Ranked: state differences first, then by position. */
  differences: Difference[];
  /**
   * The earliest step difference that matters (weight 2 or more), unless an insight difference
   * weighs more: then the most important insight difference.
   */
  first?: Difference | InsightDifference;
  hosts: HostPair[];
  /** Differences in sign-in, cookies, security and APIs. Ranked like the step differences. */
  insights: InsightDifference[];
}
