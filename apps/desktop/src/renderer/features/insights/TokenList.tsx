import type { TokenPlace, TokenRecord } from '@xray/core';
import { plural } from '../../format';
import { byParty, Empty, Fold, Help, StepLinks, type Links } from './parts';

const PLACE: Record<TokenPlace, string> = {
  address: 'In an address',
  header: 'In a header',
  body: 'In a form or body',
  storage: 'Saved in storage',
  cookie: 'In a cookie',
};

function title(t: TokenRecord): string {
  if (t.kind !== 'jwt') return `Token #${t.tag}`;
  return `JWT #${t.tag}${t.issuer ? ` from ${t.issuer}` : ''}`;
}

/** Tokens, each followed by a hash of its value from where it appeared to where it went. */
function TokenList({ tokens, links }: { tokens: TokenRecord[]; links: Links }) {
  return (
    <ol className="ins-tokens">
      {tokens.map((t) => (
        <li key={t.tag} className="ins-card">
          <header className="ins-card-head">
            <h3 className="ins-card-title">{title(t)}</h3>
            {t.audience && <span className="chip">for {t.audience}</span>}
            {t.expiresAt !== undefined && (
              <span className={t.expiresAt < Date.now() ? 'chip chip-critical' : 'chip'}>
                ends {new Date(t.expiresAt).toLocaleString()}
              </span>
            )}
          </header>
          <ol className="ins-trail">
            {t.seen.map((s, i) => (
              <li key={`${i}-${s.where}`} className="ins-trail-item">
                <span className="chip">{PLACE[s.place]}</span>
                <span>
                  <span className="mono">{s.name}</span> · {s.where}
                </span>
                {s.exchangeId && <StepLinks ids={[s.exchangeId]} links={links} />}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** The site's own tokens first; tokens seen only on other sites folded away. */
export function TokensPart({
  tokens,
  links,
  masked,
}: {
  tokens: TokenRecord[];
  links: Links;
  masked: boolean;
}) {
  if (!tokens.length) return <Empty>No tokens in this session.</Empty>;
  const { own, other } = byParty(tokens);
  return (
    <>
      {masked && (
        <p className="ins-intro">
          This is a shared copy: token values were masked, so the same token may show as several.
        </p>
      )}
      <Help>
        A token is a piece of text that proves who you are or what you may do. Each token here is
        followed by a short tag made from its value, so you can see where it went without showing
        it.
      </Help>
      {own.length > 0 && <TokenList tokens={own} links={links} />}
      {other.length > 0 && (
        <Fold label={`${plural(other.length, 'token')} seen only on other sites`}>
          <TokenList tokens={other} links={links} />
        </Fold>
      )}
    </>
  );
}
