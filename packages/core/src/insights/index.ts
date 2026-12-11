import { listApis, type ApiReport } from '../apis';
import type { Recording } from '../model';
import { securityReport, type SecurityReport } from '../security';
import { detectSignIn, type SignInReport } from '../signin';
import type { Story } from '../story';
import { detectTech, type TechReport } from '../tech';

/** What the session shows beyond its steps: how you signed in, the APIs, security and technology. */
export interface Insights {
  signIn: SignInReport;
  apis: ApiReport;
  security: SecurityReport;
  tech: TechReport;
}

export function insightsOf(recording: Recording, story: Story): Insights {
  return {
    signIn: detectSignIn(recording, story),
    apis: listApis(recording, story),
    security: securityReport(recording),
    tech: detectTech(recording),
  };
}
