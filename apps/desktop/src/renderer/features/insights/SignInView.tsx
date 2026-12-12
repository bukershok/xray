import type { SignInFlow, SignInReport } from '@xray/core';
import { Block, Empty, Facts, InsightPage, Notes, StepLinks, type Links } from './parts';

const PROTOCOL_INTRO: Record<SignInFlow['protocol'], string> = {
  saml: 'SAML: the app sends you to the login provider with a request; the provider sends back a signed answer (an assertion) that the app checks.',
  oidc: 'OpenID Connect: the app sends you to the login provider; you come back with a code or tokens that say who you are.',
  oauth2:
    'OAuth 2.0: the app asks the login provider for permission to call APIs for you, and gets an access token.',
  password: 'A password form on the site itself, with no outside login provider.',
  passkey:
    'Passkey: instead of a password, your device keeps a private key made for this one site. To sign in, the site sends a one-time challenge, your device signs it after you unlock it (PIN, fingerprint or face), and the site checks the signature with the public key it saved. The private key never leaves your device, so there is nothing to steal from the site or to type into a fake one.',
  unknown: 'A sign-in Xray could not name.',
};

function FlowCard({ flow, links }: { flow: SignInFlow; links: Links }) {
  return (
    <article className="ins-card">
      <header className="ins-card-head">
        <h3 className="ins-card-title">{flow.title}</h3>
        {flow.vendor && (
          <span className="chip chip-accent" title={flow.vendor.evidence}>
            {flow.vendor.name}
          </span>
        )}
      </header>
      <p className="ins-intro">{PROTOCOL_INTRO[flow.protocol]}</p>
      {/* A passkey's "provider" is your own device; show a route only when a service ran it. */}
      {(flow.protocol === 'passkey' ? flow.providerHost : flow.appHost || flow.providerHost) && (
        <p className="ins-direction mono">
          {flow.appHost ?? 'app'} → {flow.providerHost ?? 'login provider'} →{' '}
          {flow.appHost ?? 'app'}
        </p>
      )}
      <ol className="ins-stages">
        {flow.stages.map((s, i) => (
          <li key={`${i}-${s.label}`} className="ins-stage">
            <span className="ins-stage-n">{i + 1}</span>
            <div>
              <p className="ins-stage-label">{s.label}</p>
              <p className="ins-stage-text">{s.explanation}</p>
              <StepLinks ids={s.exchangeIds} links={links} max={3} />
            </div>
          </li>
        ))}
      </ol>
      {flow.facts.length > 0 && <Facts rows={flow.facts.map((f) => [f.label, f.value])} />}
      <Notes notes={flow.notes} />
    </article>
  );
}

export function SignInView({ report, links }: { report: SignInReport; links: Links }) {
  return (
    <InsightPage label="Sign-in">
      <Block title="How you signed in">
        {report.flows.length ? (
          report.flows.map((f, i) => <FlowCard key={`${i}-${f.title}`} flow={f} links={links} />)
        ) : (
          <Empty>
            No sign-in was seen in this session. To see one, start a recording on the sign-in page
            and sign in while it records.
          </Empty>
        )}
      </Block>
      {report.vendors.length > 0 && (
        <Block title="Login providers seen">
          <ul className="ins-list">
            {report.vendors.map((v) => (
              <li key={v.id}>
                <b>{v.name}</b> <span className="ins-sub">{v.evidence}</span>
                <span className="ins-sub mono">{v.hosts.join(', ')}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </InsightPage>
  );
}
