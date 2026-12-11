export type SiteRole = 'app' | 'login' | 'other';

export type StepKind =
  | 'open'
  | 'redirect'
  | 'saml-request'
  | 'saml-response'
  | 'oauth-request'
  | 'login-result'
  | 'sign-in'
  | 'form'
  | 'call';

export type Tone = 'neutral' | 'good' | 'warn' | 'bad';

export interface StepNote {
  tone: Tone;
  text: string;
}

export interface Step {
  /** Same as the exchange id. */
  id: string;
  /** 1-based position in the story. */
  index: number;
  kind: StepKind;
  title: string;
  notes: StepNote[];
  url: string;
  host: string;
  path: string;
  method: string;
  status?: number;
  role: SiteRole;
  /** Milliseconds since the recording started. */
  at: number;
  problem: boolean;
  /** Set when this step repeats an earlier step in a loop: that step's index. */
  repeatOf?: number;
}

export interface Loop {
  /** Index of the first step of the repeating cycle. */
  firstIndex: number;
  /** Steps in one cycle. */
  length: number;
  /** How many times the cycle ran, counting the first. */
  times: number;
}

export interface Story {
  steps: Step[];
  loop?: Loop;
  totalRequests: number;
  roles: Record<string, SiteRole>;
}
