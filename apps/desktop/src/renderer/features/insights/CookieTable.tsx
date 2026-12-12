import type { CookieRecord } from '@xray/core';
import { plural } from '../../format';
import { byParty, Empty, Fold, Help, StepLinks, type Links } from './parts';

const MEMORY_HELP =
  "Xray's recording browser keeps cookies and storage in memory only. They are gone when the recording stops; only the encrypted recording on this computer keeps a copy.";

function Flags({ c }: { c: CookieRecord }) {
  return (
    <span className="ins-flags">
      <span
        className={c.httpOnly ? 'chip chip-good' : 'chip'}
        title="HttpOnly: scripts on the page cannot read it"
      >
        {c.httpOnly ? 'HttpOnly' : 'scripts can read'}
      </span>
      <span className={c.secure ? 'chip chip-good' : 'chip'} title="Secure: sent only over HTTPS">
        {c.secure ? 'Secure' : 'not Secure'}
      </span>
      <span className="chip" title="SameSite: whether other sites can make the browser send it">
        SameSite {c.sameSite}
      </span>
    </span>
  );
}

/** Cookies: who set each one, how it is protected, how long it lives, and where it went. */
function CookieTable({ cookies, links }: { cookies: CookieRecord[]; links: Links }) {
  return (
    <div className="ins-table-wrap">
      <table className="table ins-table">
        <thead>
          <tr>
            <th>Cookie</th>
            <th>Came from</th>
            <th>Protection</th>
            <th>Lives</th>
            <th>Sent to</th>
          </tr>
        </thead>
        <tbody>
          {cookies.map((c, i) => (
            <tr key={`${c.name}|${c.domain}|${i}`}>
              <td>
                <span className="mono">{c.name}</span>
                {c.login && <span className="chip chip-accent ins-login">login</span>}
                <div className="ins-sub mono">
                  {c.domain}
                  {c.path !== '/' && c.path}
                </div>
              </td>
              <td>
                {c.setByHost ? <span className="mono">{c.setByHost}</span> : 'A script on the page'}
                <StepLinks
                  ids={[c.setExchangeId ?? c.firstSentExchangeId ?? ''].filter(Boolean)}
                  links={links}
                />
                {c.refused && <div className="ins-bad">Refused: {c.refused}</div>}
              </td>
              <td>
                <Flags c={c} />
              </td>
              <td>{c.lifetime}</td>
              <td>
                {c.sentCount ? `${c.sentCount}× to ${c.sentTo.join(', ')}` : 'never sent'}
                {c.keptBackCount > 0 && <div className="ins-bad">kept back {c.keptBackCount}×</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The site's own cookies first, login cookies on top; cookies of other sites folded away. */
export function CookiesPart({ cookies, links }: { cookies: CookieRecord[]; links: Links }) {
  if (!cookies.length) return <Empty>No cookies in this session.</Empty>;
  const { own, other } = byParty(cookies);
  return (
    <>
      <Help>{MEMORY_HELP}</Help>
      {own.length > 0 && <CookieTable cookies={own} links={links} />}
      {other.length > 0 && (
        <Fold label={`${plural(other.length, 'cookie')} from other sites`}>
          <CookieTable cookies={other} links={links} />
        </Fold>
      )}
    </>
  );
}
