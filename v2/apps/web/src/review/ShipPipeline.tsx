import type { GitUpstream, PullRequestInfo } from "@zli-v2/contracts";
import type { CSSProperties } from "react";

import { checksView } from "../shell/overview.js";
import { Icon, type IconName } from "../ui/Icon.js";

export type ShipStepState = "done" | "now" | "todo" | "failed";
export type ShipStep = { id: string; label: string; detail: string; state: ShipStepState; icon: IconName };

/**
 * Where a branch is on its way out: committed, pushed, a pull request opened, and its checks. Each step is done,
 * the one to do now, still to come, or failed (only checks fail).
 */
export function shipSteps({
  localFiles,
  commitsAhead,
  upstream,
  pullRequest,
}: {
  /** Files with changes that are not committed yet. */
  localFiles: number;
  /** Commits the base does not have; absent when unknown. */
  commitsAhead: number | undefined;
  upstream: GitUpstream | undefined;
  pullRequest: PullRequestInfo | undefined;
}): ShipStep[] {
  const tracked = upstream && !upstream.gone ? upstream : undefined;
  const committed = localFiles === 0 && ((commitsAhead ?? 0) > 0 || !!pullRequest || (tracked?.ahead ?? 0) > 0);
  const commit: ShipStep = {
    id: "commit",
    label: "Commit",
    icon: "commit",
    state: localFiles > 0 ? "now" : committed ? "done" : "todo",
    detail: localFiles > 0 ? `${localFiles} file${localFiles === 1 ? "" : "s"}` : committed ? "done" : "-",
  };
  const pushed = committed && !!tracked && tracked.ahead === 0;
  const push: ShipStep = {
    id: "push",
    label: "Push",
    icon: "upload",
    state: pushed ? "done" : commit.state === "done" ? "now" : "todo",
    detail: tracked && tracked.ahead > 0 ? `↑${tracked.ahead}` : pushed ? "synced" : "-",
  };
  const merged = pullRequest?.state === "MERGED";
  const pr: ShipStep = {
    id: "pr",
    label: "Pull request",
    icon: merged ? "merge" : "pullRequest",
    state: pullRequest ? "done" : push.state === "done" ? "now" : "todo",
    detail: pullRequest ? `#${pullRequest.number}` : "-",
  };
  const checks = pullRequest?.state === "OPEN" ? checksView(pullRequest) : undefined;
  const check: ShipStep = {
    id: "checks",
    label: "Checks",
    icon: checks?.tone === "failed" ? "alert" : "check",
    state:
      checks?.tone === "passed" || merged
        ? "done"
        : checks?.tone === "failed"
          ? "failed"
          : checks?.tone === "pending" || (pullRequest && !checks)
            ? "now"
            : "todo",
    detail: checks ? checks.count : merged ? "merged" : "-",
  };
  return [commit, push, pr, check];
}

/** The steps as connected round nodes, with a thin line under the row that fills as they are done. */
export function ShipPipeline({ steps }: { steps: readonly ShipStep[] }) {
  const done = steps.filter((step) => step.state === "done").length;
  const failed = steps.some((step) => step.state === "failed");
  const tone = failed ? "is-bad" : done === steps.length ? "is-ok" : "is-working";
  return (
    <section className="ship-pipe zli-block" aria-label="Ship progress">
      <ol className="ship-steps">
        {steps.map((step) => (
          <li key={step.id} className={`ship-step is-${step.state}`}>
            <span className="ship-node" aria-hidden="true">
              <Icon name={step.state === "done" ? "check" : step.icon} size={12} />
            </span>
            <span className="ship-label">{step.label}</span>
            <span className="ship-detail">{step.detail}</span>
          </li>
        ))}
      </ol>
      <span
        className={`ship-progress ${tone}`}
        style={{ "--p": `${Math.round((done / steps.length) * 100)}%` } as CSSProperties}
        aria-hidden="true"
      />
    </section>
  );
}
