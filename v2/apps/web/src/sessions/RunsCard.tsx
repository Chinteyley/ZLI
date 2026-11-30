import type { CSSProperties } from "react";

import { Button } from "../ui/Button.js";
import "./compare.css";

/** A quiet line in the chat a best-of group started from: how its runs stand, and a way into Compare. */
export function RunsCard({ done, count, onCompare }: { done: number; count: number; onCompare(): void }) {
  const finished = done >= count;
  const ticks = {
    "--p": `${count > 0 ? Math.round((Math.min(done, count) / count) * 100) : 0}%`,
    "--c": finished ? "var(--zli-green)" : "var(--zli-working)",
  } as CSSProperties;
  return (
    <div className="runs-card" role="status">
      <span className="runs-card-text">
        {finished ? `${count} runs finished` : `${done} of ${count} runs finished`}
      </span>
      <span className="zli-ticks zli-ticks-sm runs-card-ticks" style={ticks} aria-hidden="true" />
      <Button size="xs" variant={finished ? "secondary" : "ghost"} onClick={onCompare}>
        Compare
      </Button>
    </div>
  );
}
