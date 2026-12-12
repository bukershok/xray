import type { Finding } from '@xray/core';
import type { Toast } from '../../state/store';

type ShowToast = (tone: Toast['tone'], text: string) => void;

function ticketText(f: Finding): string {
  return `${f.title}\n\n${f.explanation}\n\nEvidence: ${f.evidence}\n\nFix: ${f.fix ?? ''}`;
}

/** "Copy for a ticket": the diagnosis, its evidence and the fix, as plain text. */
export async function copyTicket(diagnosis: Finding, toast: ShowToast): Promise<void> {
  try {
    await navigator.clipboard.writeText(ticketText(diagnosis));
    toast('good', 'Copied the diagnosis and fix.');
  } catch {
    toast('critical', 'Could not copy. Select the text in Findings and copy it.');
  }
}
