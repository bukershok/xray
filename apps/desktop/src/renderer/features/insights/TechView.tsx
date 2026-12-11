import {
  TECH_CATEGORY_LABEL,
  type TechCategory,
  type TechHit,
  type TechReport,
} from '@xray/core/view';
import { Block, Empty, InsightPage, StepLinks, type Links } from './parts';

function byCategory(items: TechHit[]): Array<[TechCategory, TechHit[]]> {
  const groups = new Map<TechCategory, TechHit[]>();
  for (const t of items) groups.set(t.category, [...(groups.get(t.category) ?? []), t]);
  return [...groups.entries()];
}

export function TechView({ report, links }: { report: TechReport; links: Links }) {
  return (
    <InsightPage label="Technologies">
      {report.items.length === 0 && (
        <Empty>No known technologies were seen. Xray only sees what the network shows.</Empty>
      )}
      {byCategory(report.items).map(([category, items]) => (
        <Block key={category} title={TECH_CATEGORY_LABEL[category]}>
          <ul className="ins-tech">
            {items.map((t) => (
              <li key={t.id} className="ins-card ins-tech-item">
                <header className="ins-card-head">
                  <h3 className="ins-card-title">
                    {t.name}
                    {t.version && <span className="ins-sub"> {t.version}</span>}
                  </h3>
                  {t.confidence === 'likely' && <span className="chip">likely</span>}
                </header>
                <p className="ins-stage-text">{t.what}</p>
                <p className="ins-sub">{t.evidence}</p>
                <p className="ins-sub mono">Seen on {t.hosts.join(', ')}</p>
                <StepLinks ids={t.exchangeIds} links={links} max={1} />
              </li>
            ))}
          </ul>
        </Block>
      ))}
    </InsightPage>
  );
}
