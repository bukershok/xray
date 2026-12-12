import { Fragment, type CSSProperties } from 'react';
import type { Story } from '@xray/core';
import { buildLanes, type Hop, type Lane } from '@xray/core/view';
import { Icon } from '../../components/Icon';
import { KIND_LABEL, ROLE_LABEL } from './labels';
import type { StepSeverity } from './severity';
import './flow-map.css';

const LANE_COLUMN_OFFSET = 2; // column 1 holds the step labels

/** How a row looks during playback: not reached yet, or the step showing now. */
interface RowPlay {
  hidden: boolean;
  now: boolean;
}

function hopClass(hop: Hop, severity?: StepSeverity, play?: RowPlay): string {
  const kind = hop.kind === 'call' ? 'map-hop-call' : 'map-hop-page';
  return [
    'map-hop',
    kind,
    severity && `map-hop-${severity}`,
    play?.now && 'map-hop-now',
    play?.hidden && 'map-hidden',
  ]
    .filter(Boolean)
    .join(' ');
}

function hopLabel(hop: Hop): string {
  const status = hop.status === undefined ? 'failed' : String(hop.status);
  return hop.kind === 'call' ? `${hop.method} ${status}` : `${hop.method} · ${status}`;
}

/** The arrow of one step, drawn across the lanes it connects. */
function Arrow({
  hop,
  row,
  severity,
  play,
}: {
  hop: Hop;
  row: number;
  severity?: StepSeverity;
  play?: RowPlay;
}) {
  const low = Math.min(hop.from, hop.to);
  const high = Math.max(hop.from, hop.to);
  if (low === high) {
    return (
      <span
        className={`${hopClass(hop, severity, play)} map-hop-self`}
        style={{ gridRow: row, gridColumn: low + LANE_COLUMN_OFFSET }}
      >
        <span className="map-node" />
        <span className="map-hop-label mono">{hopLabel(hop)}</span>
      </span>
    );
  }
  const style = {
    gridRow: row,
    gridColumn: `${low + LANE_COLUMN_OFFSET} / ${high + LANE_COLUMN_OFFSET + 1}`,
    '--span': high - low + 1,
  } as CSSProperties;
  return (
    <span
      className={`${hopClass(hop, severity, play)} ${hop.to < hop.from ? 'map-hop-back' : ''}`}
      style={style}
    >
      <span className="map-line" />
      <span className="map-hop-label mono">{hopLabel(hop)}</span>
    </span>
  );
}

function LaneHeads({ lanes }: { lanes: Lane[] }) {
  return (
    <>
      <div className="map-corner" style={{ gridRow: 1, gridColumn: 1 }}>
        Step
      </div>
      {lanes.map((lane, i) => (
        <div
          key={lane.host}
          className={`map-lane-head map-role-${lane.role}`}
          style={{ gridRow: 1, gridColumn: i + LANE_COLUMN_OFFSET }}
        >
          <span className="map-lane-host mono" title={lane.host}>
            {lane.host}
          </span>
          <span className="map-lane-role">{ROLE_LABEL[lane.role]}</span>
        </div>
      ))}
    </>
  );
}

interface HopRowProps {
  hop: Hop;
  row: number;
  lanes: Lane[];
  title?: string;
  severity?: StepSeverity;
  selected: boolean;
  inLoop: boolean;
  onSelect: (id: string) => void;
  play?: RowPlay;
  /** Changes on every playback step, so the arrow animates again on each loop round. */
  at: number;
}

function HopRow(props: HopRowProps) {
  const { hop, row, lanes, title, severity, selected, inLoop, onSelect, play, at } = props;
  return (
    <>
      <button
        className={[
          'map-row',
          selected && 'map-row-on',
          inLoop && 'map-row-loop',
          severity && `map-row-${severity}`,
          play?.now && 'map-row-now',
          play?.hidden && 'map-hidden',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ gridRow: row, gridColumn: `1 / ${lanes.length + LANE_COLUMN_OFFSET}` }}
        onClick={() => onSelect(hop.stepId)}
        aria-pressed={selected}
        aria-current={play?.now ? 'step' : undefined}
        aria-label={`Step ${hop.index}: ${title ?? ''}`}
        data-step={hop.stepId}
      >
        <span className="map-n mono">{hop.index}</span>
        <span className="map-label">
          <span className="map-kind">{KIND_LABEL[hop.kind]}</span>
          <span className="map-title" title={title}>
            {title}
          </span>
        </span>
      </button>
      {lanes.map((lane, i) => (
        <span
          key={lane.host}
          className="map-lifeline"
          style={{ gridRow: row, gridColumn: i + LANE_COLUMN_OFFSET }}
        />
      ))}
      <Arrow key={play?.now ? at : 'still'} hop={hop} row={row} severity={severity} play={play} />
    </>
  );
}

function LoopNote({
  loop,
  row,
  lanes,
}: {
  loop: NonNullable<Story['loop']>;
  row: number;
  lanes: Lane[];
}) {
  const loopEnd = loop.firstIndex + loop.length - 1;
  return (
    <div
      className="map-loop"
      style={{ gridRow: row, gridColumn: `1 / ${lanes.length + LANE_COLUMN_OFFSET}` }}
    >
      <Icon name="loop" size={13} />
      Back to step {loop.firstIndex}. Steps {loop.firstIndex} to {loopEnd} ran {loop.times} times.
    </div>
  );
}

export interface MapProps {
  story: Story;
  severities: Map<string, StepSeverity>;
  selectedId?: string;
  onSelect: (id: string) => void;
}

interface GridPlay {
  /** Rows reached so far; every row shows when not playing. */
  shown?: Set<string>;
  nowRowId?: string;
  at: number;
}

/** Swim lanes: one column per host, time going down, one arrow per step. */
export function MapGrid({
  story,
  severities,
  selectedId,
  onSelect,
  shown,
  nowRowId,
  at,
}: MapProps & GridPlay) {
  const { lanes, hops } = buildLanes(story);
  const titles = new Map(story.steps.map((s) => [s.id, s.title]));
  const loop = story.loop;
  const loopEnd = loop ? loop.firstIndex + loop.length - 1 : -1;
  const playOf = (id: string): RowPlay | undefined =>
    shown && { hidden: !shown.has(id), now: id === nowRowId };
  // Row 1 holds the lane heads; the loop note takes a row of its own after the loop's last step.
  let row = 1;
  const placed = hops
    .filter((h) => !h.repeatOf)
    .map((hop) => {
      const place = ++row;
      if (loop && hop.index === loopEnd) row++;
      return { hop, row: place };
    });

  return (
    <div className="map scroll" aria-label="Flow map">
      <div className="map-grid" style={{ '--lanes': lanes.length } as CSSProperties}>
        <LaneHeads lanes={lanes} />
        {placed.map(({ hop, row }) => (
          <Fragment key={hop.stepId}>
            <HopRow
              hop={hop}
              row={row}
              lanes={lanes}
              title={titles.get(hop.stepId)}
              severity={severities.get(hop.stepId)}
              selected={hop.stepId === selectedId}
              inLoop={!!loop && hop.index >= loop.firstIndex && hop.index <= loopEnd}
              onSelect={onSelect}
              play={playOf(hop.stepId)}
              at={at}
            />
            {loop && hop.index === loopEnd && !playOf(hop.stepId)?.hidden && (
              <LoopNote loop={loop} row={row + 1} lanes={lanes} />
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
