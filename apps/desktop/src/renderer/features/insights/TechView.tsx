import {
  partyOf,
  TECH_CATEGORY_LABEL,
  type TechCategory,
  type TechHit,
  type TechReport,
} from '@xray/core/view';
import { useStore } from '../../state/store';
import { plural } from '../../format';
import { Block, Empty, Fold, InsightPage, StepLinks, type Links } from './parts';

function byCategory(items: TechHit[]): Array<[TechCategory, TechHit[]]> {
  const groups = new Map<TechCategory, TechHit[]>();
  for (const t of items) groups.set(t.category, [...(groups.get(t.category) ?? []), t]);
  return [...groups.entries()];
}

function TechItem({ tech: t, links }: { tech: TechHit; links: Links }) {
  return (
    <li className="ins-card ins-tech-item">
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
  );
}

function TechGroups({ items, links }: { items: TechHit[]; links: Links }) {
  return byCategory(items).map(([category, group]) => (
    <Block key={category} title={TECH_CATEGORY_LABEL[category]}>
      <ul className="ins-tech">
        {group.map((t) => (
          <TechItem key={t.id} tech={t} links={links} />
        ))}
      </ul>
    </Block>
  ));
}

/** Technologies seen on the site's own hosts first; those seen only on other sites folded away. */
export function TechView({ report, links }: { report: TechReport; links: Links }) {
  const startUrl = useStore().state.review?.recording.startUrl ?? '';
  const ownHost = (h: string) => partyOf(h, startUrl) === 'first';
  const own = report.items.filter((t) => t.hosts.some(ownHost));
  const other = report.items.filter((t) => !t.hosts.some(ownHost));
  return (
    <InsightPage label="Technologies">
      {report.items.length === 0 && (
        <Empty>
          No known technologies were seen. Xray only sees what the network shows, so tools that
          leave no trace in requests, headers or cookies are not listed.
        </Empty>
      )}
      {own.length > 0 && <h2 className="ins-group-title">This site</h2>}
      <TechGroups items={own} links={links} />
      {other.length > 0 && (
        <Fold label={`Seen on other sites: ${plural(other.length, 'technology', 'technologies')}`}>
          <TechGroups items={other} links={links} />
        </Fold>
      )}
    </InsightPage>
  );
}
