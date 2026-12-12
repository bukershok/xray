import { apple } from './apple';
import { auth0 } from './auth0';
import { awsCognito } from './aws-cognito';
import { clerk } from './clerk';
import { corbado } from './corbado';
import { descope } from './descope';
import { duo } from './duo';
import { facebook } from './facebook';
import { firebaseAuth } from './firebase-auth';
import { github } from './github';
import { google } from './google';
import { hanko } from './hanko';
import { jumpcloud } from './jumpcloud';
import { keycloak } from './keycloak';
import { microsoftEntra } from './microsoft-entra';
import { okta } from './okta';
import { onelogin } from './onelogin';
import { passage } from './passage';
import { pingIdentity } from './ping-identity';
import { stytch } from './stytch';
import { supabaseAuth } from './supabase-auth';
import type { VendorFingerprint } from './types';

export type { VendorFingerprint, VendorSignal } from './types';

/** Every login vendor Xray recognises. To add one, add a file and list it here. */
export const VENDORS: VendorFingerprint[] = [
  auth0,
  okta,
  microsoftEntra,
  google,
  awsCognito,
  keycloak,
  pingIdentity,
  onelogin,
  descope,
  clerk,
  firebaseAuth,
  supabaseAuth,
  duo,
  github,
  apple,
  facebook,
  jumpcloud,
  hanko,
  corbado,
  passage,
  stytch,
];
