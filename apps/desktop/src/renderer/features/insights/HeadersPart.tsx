import { useState } from 'react';
import type { HeaderCheck, HeaderState, PageHeaders } from '@xray/core';
import { SECURITY_HEADERS } from '@xray/core/view';
import { Icon } from '../../components/Icon';
import { Empty, Help, StepLinks, type Links } from './parts';

const COLUMNS = 4;

const HEADERS_HELP =
  'Security headers are short rules a server sends with a page. They tell the browser to turn on extra protection, such as using HTTPS only or blocking scripts from unknown places. A missing header is not a break-in, but the page is easier to attack.';

const STATE: Record<HeaderState, { text: string; chip: string }> = {
  present: { text: 'Sent', chip: 'chip chip-good' },
  missing: { text: 'Missing', chip: 'chip chip-warning' },
  'not-needed': { text: 'Only for HTTPS', chip: 'chip' },
};

function nameOf(id: HeaderCheck['id']): string {
  return SECURITY_HEADERS.find((h) => h.id === id)?.short ?? id;
}

function CheckList({ checks }: { checks: HeaderCheck[] }) {
  return (
    <ul className="ins-checks">
      {SECURITY_HEADERS.map((info) => {
        const c = checks.find((x) => x.id === info.id);
        if (!c) return null;
        return (
          <li key={info.id} className="ins-check">
            <span className={STATE[c.state].chip}>{STATE[c.state].text}</span>
            <div>
              <p className="mono">{info.name}</p>
              <p className="ins-sub">{info.what}</p>
              {c.value && <p className="ins-value mono selectable">{c.value}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PageRow({ page: p, links }: { page: PageHeaders; links: Links }) {
  const [open, setOpen] = useState(false);
  const sent = p.checks.filter((c) => c.state === 'present').length;
  const counted = p.checks.filter((c) => c.state !== 'not-needed').length;
  return (
    <>
      <tr>
        <td>
          <button
            type="button"
            className="ins-row-toggle mono"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name="chevronDown" size={12} />
            {p.page}
          </button>
        </td>
        <td>
          {sent} of {counted}
        </td>
        <td className={p.missing.length ? 'ins-warn' : undefined}>
          {p.missing.length ? p.missing.map(nameOf).join(', ') : 'None'}
        </td>
        <td>
          <StepLinks ids={[p.exchangeId]} links={links} />
        </td>
      </tr>
      {open && (
        <tr className="ins-expand">
          <td colSpan={COLUMNS}>
            <CheckList checks={p.checks} />
          </td>
        </tr>
      )}
    </>
  );
}

/** For each page of the site's own, which security headers it sent. */
export function HeadersPart({ pages, links }: { pages: PageHeaders[]; links: Links }) {
  if (!pages.length) return <Empty>No page of the site itself was loaded.</Empty>;
  return (
    <>
      <Help>{HEADERS_HELP}</Help>
      <div className="ins-table-wrap">
        <table className="table ins-table">
          <thead>
            <tr>
              <th>Page</th>
              <th>Headers sent</th>
              <th>Missing</th>
              <th>Loaded at</th>
            </tr>
          </thead>
          <tbody>
            {pages.map((p) => (
              <PageRow key={p.exchangeId} page={p} links={links} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
