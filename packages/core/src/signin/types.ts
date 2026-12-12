export type SignInProtocol = 'saml' | 'oidc' | 'oauth2' | 'password' | 'passkey' | 'unknown';

export interface SignInStage {
  /** Short label, e.g. "App asks the login provider", "You sign in", "Provider sends the answer back", "App swaps the code for tokens". */
  label: string;
  /** One or two plain sentences on what happened in this stage of THIS session (use real hosts/paths). */
  explanation: string;
  /** Exchange ids (recording.exchanges[].id). Story step ids are exchange ids, so the UI can link them. */
  exchangeIds: string[];
}

export interface SignInFact {
  label: string;
  value: string;
}

export interface SignInNote {
  tone: 'good' | 'warn' | 'bad' | 'neutral';
  text: string;
}

export interface SignInVendor {
  id: string;
  name: string;
  evidence: string;
}

export interface SignInFlow {
  protocol: SignInProtocol;
  /** e.g. "OpenID Connect: authorization code flow with PKCE", "SAML 2.0: redirect, then POST back to the app" */
  title: string;
  vendor?: SignInVendor;
  appHost?: string;
  providerHost?: string;
  stages: SignInStage[];
  /** Rows of key facts. Only facts actually seen; never a secret value. */
  facts: SignInFact[];
  /** Good practice and risks in plain words. */
  notes: SignInNote[];
}

export interface SignInReport {
  flows: SignInFlow[];
  /** Every login vendor seen, even without a full flow. */
  vendors: Array<SignInVendor & { hosts: string[] }>;
}
