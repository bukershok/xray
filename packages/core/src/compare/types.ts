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
  | 'loop';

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
  /** The earliest difference that matters (weight 2 or more). */
  first?: Difference;
  hosts: HostPair[];
}
