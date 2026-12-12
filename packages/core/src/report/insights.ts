import type { ApiAuth, ApiHost } from '../apis';
import type { Insights } from '../insights';
import type { SignInFlow } from '../signin';
import { mdCode, mdText } from './escape';
import { count } from './summary';

export const MAX_REPORT_API_HOSTS = 15;
export const MAX_REPORT_ENDPOINTS = 5;

const AUTH_WORDS: Record<ApiAuth, string> = {
  'bearer-jwt': 'bearer JWT',
  bearer: 'bearer token',
  cookie: 'cookie',
  'api-key': 'API key',
  basic: 'user and password (basic)',
  none: 'nothing',
};

function flowLines(flow: SignInFlow): string[] {
  const vendor = flow.vendor ? ` with ${mdText(flow.vendor.name)}` : '';
  const route =
    flow.appHost && flow.providerHost
      ? `: ${mdCode(flow.appHost)} → ${mdCode(flow.providerHost)}`
      : '';
  return [
    `- **${mdText(flow.title)}**${vendor}${route}`,
    ...flow.stages.map((stage, i) => `  ${i + 1}. ${mdText(stage.label)}`),
  ];
}

export function signInSection(insights: Insights): string {
  const { flows, vendors } = insights.signIn;
  const lines = ['## Sign-in', ''];
  if (flows.length) lines.push(...flows.flatMap(flowLines));
  else if (vendors.length) {
    const names = vendors.map(
      (v) => `${mdText(v.name)} (${v.hosts.map((h) => mdCode(h)).join(', ')})`,
    );
    lines.push(`No complete sign-in flow was seen. Login providers seen: ${names.join('; ')}.`);
  } else lines.push('No sign-in was seen in this recording.');
  return lines.join('\n');
}

function hostLines(host: ApiHost): string[] {
  const party = host.party === 'first' ? 'same site' : 'third party';
  const cors = host.corsErrors ? `, ${host.corsErrors} blocked by CORS` : '';
  const endpoints = host.endpoints.slice(0, MAX_REPORT_ENDPOINTS).map((e) => {
    const auth = e.auth.map((a) => AUTH_WORDS[a]).join(', ');
    return `  - ${mdCode(`${e.method} ${e.pathTemplate}`)}: ${count(e.calls, 'call')}, ${e.failed} failed, signs in with ${auth || AUTH_WORDS.none}`;
  });
  const hidden = host.endpoints.length - endpoints.length;
  if (hidden > 0) endpoints.push(`  - … and ${hidden} more endpoints`);
  return [
    `- ${mdCode(host.host)} (${party}): ${count(host.calls, 'call')}, ${host.failed} failed${cors}`,
    ...endpoints,
  ];
}

export function apisSection(insights: Insights): string {
  const hosts = insights.apis.hosts;
  if (hosts.length === 0) return '## APIs\n\nThe pages made no API calls.';
  const shown = hosts.slice(0, MAX_REPORT_API_HOSTS);
  const lines = [
    '## APIs',
    '',
    `${count(insights.apis.totalCalls, 'call')} to ${count(hosts.length, 'server')}.`,
    '',
    ...shown.flatMap(hostLines),
  ];
  if (hosts.length > shown.length)
    lines.push(`- … and ${hosts.length - shown.length} more servers`);
  return lines.join('\n');
}
