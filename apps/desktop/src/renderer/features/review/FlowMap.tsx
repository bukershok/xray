import { Fragment, type CSSProperties } from 'react';
import type { Story } from '@xray/core';
import { buildLanes, type Hop, type Lane } from '@xray/core/view';
import { Icon } from '../../components/Icon';
import { KIND_LABEL, ROLE_LABEL } from './labels';
import type { StepSeverity } from './severity';
import './flow-map.css';

const LANE_COLUMN_OFFSET = 2; // column 1 holds the step labels

function hopClass(hop: Hop, severity?: StepSeverity): string {
  const kind = hop.kind === 'call' ? 'map-hop-call' : 'map-hop-page';
  return ['map-hop', kind, severity && `map-hop-${severity}`].filter(Boolean).join(' ');
}

function hopLabel(hop: Hop): string {
  const status = hop.status === undefined ? 'failed' : String(hop.status);
  return hop.kind === 'call' ? `${hop.method} ${status}` : `${hop.method} · ${status}`;
}

/** The arrow of one step, drawn across the lanes it connects. */
function Arrow({ hop, row, severity }: { hop: Hop; row: number; severity?: StepSeverity }) {
  const low = Math.min(hop.from, hop.to);
  const high = Math.max(hop.from, hop.to);
  if (low === high) {
    return (
      <span
        className={`${hopClass(hop, severity)} map-hop-self`}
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
      className={`${hopClass(hop, severity)} ${hop.to < hop.from ? 'map-hop-back' : ''}`}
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
}

function HopRow({ hop, row, lanes, title, severity, selected, inLoop, onSelect }: HopRowProps) {
  return (
    <>
      <button
        className={[
          'map-row',
          selected && 'map-row-on',
          inLoop && 'map-row-loop',
          severity && `map-row-${severity}`,
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ gridRow: row, gridColumn: `1 / ${lanes.length + LANE_COLUMN_OFFSET}` }}
        onClick={() => onSelect(hop.stepId)}
        aria-pressed={selected}
        aria-label={`Step ${hop.index}: ${title ?? ''}`}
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
      <Arrow hop={hop} row={row} severity={severity} />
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

/** Swim lanes: one column per host, time going down, one arrow per step. */
export function FlowMap({
  story,
  severities,
  selectedId,
  onSelect,
}: {
  story: Story;
  severities: Map<string, StepSeverity>;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const { lanes, hops } = buildLanes(story);
  const titles = new Map(story.steps.map((s) => [s.id, s.title]));
  const loop = story.loop;
  const loopEnd = loop ? loop.firstIndex + loop.length - 1 : -1;
  const grid = { '--lanes': lanes.length } as CSSProperties;
  // Row 1 holds the lane heads; the loop note takes a row of its own after the loop's last step.
  let row = 1;
  const placed = hops
    .filter((h) => !h.repeatOf)
    .map((hop) => {
      const at = ++row;
      if (loop && hop.index === loopEnd) row++;
      return { hop, row: at };
    });

  return (
    <div className="map scroll" aria-label="Flow map">
      <div className="map-grid" style={grid}>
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
            />
            {loop && hop.index === loopEnd && <LoopNote loop={loop} row={row + 1} lanes={lanes} />}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
