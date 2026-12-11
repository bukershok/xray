import { withheldReason } from '../knowledge';
import type { Recording } from '../model';
import { hostOf, pathOf, siteOf } from '../sites';
import { describe } from './describe';
import { findLoops, isStuckLoop, loopCoverage } from './loops';
import { assignRoles } from './roles';
import { isDocument, selectSteps } from './select';
import type { Step, Story } from './types';

export function stepKey(step: Pick<Step, 'method' | 'host' | 'path'>): string {
  return `${step.method} ${step.host}${step.path}`;
}

function stepTarget(url: string): string {
  return `${hostOf(url)}${pathOf(url)}`;
}

export function buildStory(recording: Recording): Story {
  const documents = recording.exchanges.filter(isDocument);
  const roles = assignRoles(documents);
  const selected = selectSteps(recording.exchanges);

  let previousDocRole: Step['role'] | undefined;
  const steps: Step[] = selected.map((ex, i) => {
    const isDoc = isDocument(ex);
    const role = roles[siteOf(ex.url)] ?? 'other';
    const d = describe(ex, isDoc, previousDocRole);
    if (isDoc) previousDocRole = role;
    const blocked = ex.cookiesSent.some((c) => withheldReason(c));
    const refused = ex.cookiesSet.some((c) => c.blockedReasons.length > 0);
    const status = ex.response?.status;
    return {
      id: ex.id,
      index: i + 1,
      kind: d.kind,
      title: d.title,
      notes: d.notes,
      url: ex.url,
      host: hostOf(ex.url),
      path: pathOf(ex.url),
      method: ex.method,
      status,
      role,
      at: Math.max(0, ex.startedAt - recording.startedAt),
      problem: blocked || refused || (!!ex.failure && !ex.failure.canceled) || (status ?? 0) >= 400,
    };
  });

  // The answer and where it sends the browser are part of the key: the same request answered
  // differently (a wrong password, then the right one) means progress, not a loop.
  const targets = new Map(
    selected.map((ex) => [ex.id, ex.redirectTo ? stepTarget(ex.redirectTo) : '']),
  );
  const keys = steps.map((s) => `${stepKey(s)} ${s.status ?? ''} ${targets.get(s.id) ?? ''}`);
  const loop = findLoops(keys).find((l) => isStuckLoop(l, steps, loopCoverage(l, keys)));
  const covered = loop ? loopCoverage(loop, keys) : 0;
  if (loop) {
    const start = loop.firstIndex - 1;
    for (let i = start + loop.length; i < start + covered; i++) {
      const step = steps[i];
      if (step) step.repeatOf = start + ((i - start) % loop.length) + 1;
    }
  }

  return { steps, loop, totalRequests: recording.exchanges.length, roles };
}
