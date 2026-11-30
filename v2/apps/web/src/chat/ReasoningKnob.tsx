import { type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref, useRef } from "react";

import "./reasoningKnob.css";

/** The arc the knob turns through, the same 240 degrees as the composer chip's dial. */
const SWEEP = 240;
const START = -210;
/** Fine tick lines around the knob; every level also gets a longer one. */
const TICKS = 36;
const SIZE = 200;
const CX = SIZE / 2;
const CY = 94;
const RING_IN = 60;
const RING_OUT = 72;
/** How far out the level names sit. */
const LABEL_R = 92;

const fraction = (at: number, stops: number) => (stops > 1 ? at / (stops - 1) : 1);
const polar = (degrees: number, radius: number) => {
  const radians = (degrees * Math.PI) / 180;
  return { x: CX + radius * Math.cos(radians), y: CY + radius * Math.sin(radians) };
};

/**
 * Reasoning as a dark knob: drag around it, scroll on it, click a level's name, or use the arrow keys. The arc
 * around it is a ring of tick lines that light up to the level, a longer one at each level. At the top level the
 * ring glows and a light runs along it, so full reasoning reads at a glance.
 */
export function ReasoningKnob({
  levels,
  index,
  label,
  model,
  ariaLabel,
  sliderRef,
  onPick,
  onKeyDown,
}: {
  levels: readonly string[];
  /** The picked level. -1 when none is set; the knob then rests at the start with nothing lit. */
  index: number;
  label(level: string): string;
  /** Shown under the level's name. */
  model: string;
  ariaLabel: string;
  sliderRef?: Ref<HTMLDivElement>;
  onPick(index: number): void;
  onKeyDown(event: KeyboardEvent<HTMLDivElement>): void;
}) {
  const stops = levels.length;
  const set = index >= 0;
  const at = Math.max(0, index);
  const turn = set ? fraction(at, stops) : 0;
  const full = set && stops > 1 && at === stops - 1;
  const dragging = useRef(false);

  const pickAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = box.width / SIZE || 1;
    const dx = event.clientX - (box.left + CX * scale);
    const dy = event.clientY - (box.top + CY * scale);
    const degrees = (Math.atan2(dy, dx) * 180) / Math.PI;
    let along = (((degrees - START) % 360) + 360) % 360;
    // Past the end of the arc, the nearer end wins: the gap at the bottom splits between the first and last level.
    if (along > SWEEP) along = along - SWEEP < (360 - SWEEP) / 2 ? SWEEP : 0;
    onPick(Math.round((along / SWEEP) * (stops - 1)));
  };

  const ticks = Array.from({ length: TICKS + 1 }, (_, tick) => {
    const share = tick / TICKS;
    const stop = Array.from({ length: stops }, (_, level) => fraction(level, stops)).some(
      (value) => Math.abs(value - share) < 0.5 / TICKS,
    );
    const degrees = START + SWEEP * share;
    const inner = polar(degrees, RING_IN);
    const outer = polar(degrees, stop ? RING_OUT + 5 : RING_OUT);
    return { tick, share, stop, inner, outer, lit: set && share <= turn + 1e-6 };
  });

  return (
    <div
      ref={sliderRef}
      className={`rk-root${full ? " is-full" : ""}${set ? "" : " is-unset"}`}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={stops - 1}
      aria-valuenow={at}
      aria-valuetext={set ? label(levels[at] ?? "") : "Model default"}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if ((event.target as Element).closest(".rk-name")) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        pickAt(event);
      }}
      onPointerMove={(event) => {
        if (dragging.current) pickAt(event);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      <svg className="rk-ring" viewBox={`0 0 ${SIZE} ${SIZE - 20}`} aria-hidden="true">
        {ticks.map(({ tick, stop, inner, outer, lit }) => (
          <line
            key={tick}
            className={`rk-tick${lit ? " is-lit" : ""}${stop ? " is-stop" : ""}`}
            style={{ "--rk-i": tick } as CSSProperties}
            x1={inner.x}
            y1={inner.y}
            x2={outer.x}
            y2={outer.y}
          />
        ))}
      </svg>
      {/* Keyed on reaching the top level, so the burst plays each time it is reached. */}
      <span key={full ? "full" : "not-full"} className="rk-halo" aria-hidden="true" />
      <span className="rk-knob" aria-hidden="true" style={{ transform: `rotate(${-SWEEP / 2 + SWEEP * turn}deg)` }}>
        <span className="rk-notch" />
      </span>
      {levels.map((level, stop) => {
        const point = polar(START + SWEEP * fraction(stop, stops), LABEL_R);
        return (
          <button
            key={level}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className={`rk-name${set && stop === at ? " is-at" : ""}`}
            style={{ left: `${(point.x / SIZE) * 100}%`, top: point.y }}
            onClick={() => onPick(stop)}
          >
            {label(level)}
          </button>
        );
      })}
      <span className="rk-read" aria-hidden="true">
        <b key={set ? levels[at] : "unset"}>{set ? label(levels[at] ?? "") : "Auto"}</b>
        <small>{set ? model : "the model's own level"}</small>
      </span>
    </div>
  );
}
