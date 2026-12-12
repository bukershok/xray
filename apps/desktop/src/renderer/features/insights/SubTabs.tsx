export interface SubTab<T extends string> {
  value: T;
  label: string;
  count?: number;
  /** Shows a warning dot: this part has a problem. */
  problem?: boolean;
}

/** Tabs inside a tab. Looks like the main tabs, and can mark a part that has a problem. */
export function SubTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: SubTab<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented ins-subtabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={t.value === value}
          className={t.value === value ? 'segment segment-on' : 'segment'}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.count !== undefined && <span className="segment-count">{t.count}</span>}
          {t.problem && (
            <span className="ins-dot" title="Has a problem">
              <span className="visually-hidden">has a problem</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
