import type { Account, PlanLimitReading, PlanLimitWindow, ProviderDiscovery } from "@zli-v2/contracts";
import { FIVE_HOUR_WINDOW, USUAL_LOGIN_ACCOUNT_ID, WEEKLY_WINDOW } from "@zli-v2/contracts";
import { type CSSProperties, type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";

import { accountLabel, USUAL_LOGIN_LABEL } from "../accounts/accounts.js";
import { providerDisplayName } from "../agent/providers.js";
import {
  formatPercent,
  formatResetIn,
  LIMIT_WARN_PERCENT,
  limitKey,
  resetText,
  showsReading,
  usePlanLimits,
  visibleWindows,
  windowLabel,
  windowName,
} from "../limits/limits.js";
import { useAppSettings } from "../settings/appSettings.js";
import { Icon } from "../ui/Icon.js";
import { ProviderMark } from "../ui/ProviderMark.js";

const stateText: Record<Exclude<PlanLimitReading["state"], "ok">, string> = {
  "signed-out": "Signed out",
  expired: "Sign in again",
  unavailable: "No plan limits",
  error: "Could not check",
};

type Props = {
  /** Undefined while the first reading loads. */
  readings: readonly PlanLimitReading[] | undefined;
  providers: readonly ProviderDiscovery[] | undefined;
  /** Undefined until the saved accounts have loaded. */
  accounts: readonly Account[] | undefined;
  now: number;
  /** The limit key of the selected agent's login, to mark its row and sum it up while folded. */
  currentKey?: string | undefined;
  /** Agents switched off in Settings: hidden from the card, or switched off for ZLI in Providers. */
  hidden?: readonly string[] | undefined;
  /** Logins switched off in Providers, by limit key ("codex:usual", "codex:<account id>"). */
  offLogins?: readonly string[] | undefined;
  /** The agent the folded line always shows, chosen in Settings. */
  pinned?: string | undefined;
  /** For tests; the person's own time zone otherwise. */
  timeZone?: string;
  /** Opens Settings at Providers, where the card and its agents are chosen. */
  onOpenSettings(): void;
  /** Opens the usage and cost report. */
  onOpenUsage?: (() => void) | undefined;
  /**
   * Places the two parts: the folded line, which fits in a row of its own, and the list it unfolds.
   * Both are missing while there is nothing to show. Without it, the list sits above the line.
   */
  children?: ((slots: LimitSlots) => ReactNode) | undefined;
};

export type LimitSlots = { line?: ReactNode; panel?: ReactNode };

const stacked = ({ line, panel }: LimitSlots) => (
  <>
    {panel}
    {line}
  </>
);

type Row = {
  key: string;
  reading: PlanLimitReading;
  name: string;
  account: string | undefined;
  windows: PlanLimitWindow[];
  current: boolean;
};

/**
 * The card, when it is turned on in Settings. Limits are read only while it is on, so ZLI never asks
 * a provider about a plan the person did not ask to see.
 */
export function SidebarPlanLimits(props: Omit<Props, "readings" | "hidden" | "offLogins" | "pinned">) {
  const { sidebarLimits, agentsOff, accountsOff } = useAppSettings();
  // An agent switched off in Providers leaves the rings the same way as one hidden from the card.
  const hidden = useMemo(() => [...sidebarLimits.hidden, ...agentsOff], [sidebarLimits.hidden, agentsOff]);
  if (!sidebarLimits.enabled) return (props.children ?? stacked)({});
  return <LiveUsageStrip {...props} hidden={hidden} offLogins={accountsOff} pinned={sidebarLimits.pinned} />;
}

function LiveUsageStrip(props: Omit<Props, "readings">) {
  const limits = usePlanLimits(props.accounts?.map((account) => account.id).join(","));
  return <SidebarUsageStrip {...props} readings={limits.status === "loading" ? undefined : limits.readings} />;
}

/**
 * How much of each agent's plan limits is used, as a row of rings in the sidebar's foot: the agent's mark
 * inside a ring that fills with its fullest limit (green, amber from 80%, red when spent). The pinned agent
 * comes first, then the selected one. A ring opens that agent's card: every login, every limit and its reset.
 */
export function SidebarUsageStrip({
  readings,
  providers,
  accounts,
  now,
  currentKey,
  hidden,
  offLogins,
  pinned,
  timeZone,
  onOpenSettings,
  onOpenUsage,
  children = stacked,
}: Props) {
  const descriptionId = useId();
  const cardId = useId();
  const [openProvider, setOpenProvider] = useState<string | undefined>();
  const shown =
    readings?.filter(
      (reading) =>
        showsReading(reading) &&
        !hidden?.includes(reading.provider) &&
        !offLogins?.includes(limitKey(reading.provider, reading.accountId)),
    ) ?? [];
  if (shown.length === 0) return children({});

  const withAccounts = new Set(
    shown.filter((reading) => reading.accountId !== USUAL_LOGIN_ACCOUNT_ID).map((reading) => reading.provider),
  );
  const rows: Row[] = shown.map((reading) => {
    const key = limitKey(reading.provider, reading.accountId);
    return {
      key,
      reading,
      name: providerDisplayName(reading.provider, providers),
      // "Usual login" only tells two logins of one agent apart; alone, the agent's name is enough.
      account:
        reading.accountId === USUAL_LOGIN_ACCOUNT_ID
          ? withAccounts.has(reading.provider)
            ? USUAL_LOGIN_LABEL
            : undefined
          : accountLabel(accounts, reading.accountId),
      windows: visibleWindows(reading),
      current: key === currentKey,
    };
  });
  const description = rows
    .map((row) => `${[row.name, row.account].filter(Boolean).join(", ")}: ${rowDescription(row, now, timeZone)}`)
    .join(" ");
  const agents = agentsOf(rows, now, pinned);
  const open = agents.find((agent) => agent.provider === openProvider);
  const close = () => setOpenProvider(undefined);

  return children({
    line: (
      <fieldset className="usage-rings" aria-label="Plan limits" aria-describedby={descriptionId}>
        <span id={descriptionId} className="sr-only">
          {description}
        </span>
        {agents.map((agent) => (
          <UsageRing
            key={agent.provider}
            agent={agent}
            now={now}
            open={agent.provider === openProvider}
            cardId={cardId}
            onToggle={() => setOpenProvider((current) => (current === agent.provider ? undefined : agent.provider))}
          />
        ))}
      </fieldset>
    ),
    panel: open ? (
      <UsageCard
        id={cardId}
        agent={open}
        now={now}
        timeZone={timeZone}
        onClose={close}
        onOpenSettings={() => {
          close();
          onOpenSettings();
        }}
        onOpenUsage={
          onOpenUsage
            ? () => {
                close();
                onOpenUsage();
              }
            : undefined
        }
      />
    ) : undefined,
  });
}

/** One agent on the foot: its logins, and the limit that will stop it first. */
type Agent = {
  provider: string;
  name: string;
  rows: Row[];
  /** The fullest limit across its logins whose reset has not passed. */
  window: PlanLimitWindow | undefined;
  /**
   * The rings around its mark: the weekly limit outside and the 5-hour one inside when the plan has them,
   * one ring when it has only one, and the fullest limit alone when it has neither (a daily or monthly plan).
   */
  circles: PlanLimitWindow[];
  current: boolean;
  stale: boolean;
};

/** The pinned agent first, then the selected one, then the rest in the order the runtime lists them. */
function agentsOf(rows: readonly Row[], now: number, pinned: string | undefined): Agent[] {
  const byProvider = new Map<string, Row[]>();
  for (const row of rows) byProvider.set(row.reading.provider, [...(byProvider.get(row.reading.provider) ?? []), row]);
  const agents = [...byProvider].map(([provider, own]): Agent => {
    let window: PlanLimitWindow | undefined;
    for (const row of own) {
      for (const entry of row.windows) {
        if (resetText(entry, now).passed) continue;
        if (!window || entry.usedPercent > window.usedPercent) window = entry;
      }
    }
    const fullestOf = (minutes: number) => {
      let best: PlanLimitWindow | undefined;
      for (const row of own) {
        for (const entry of row.windows) {
          if (entry.kind === "spend" || entry.scope || entry.durationMinutes !== minutes) continue;
          if (resetText(entry, now).passed) continue;
          if (!best || entry.usedPercent > best.usedPercent) best = entry;
        }
      }
      return best;
    };
    // Outer ring first: the weekly limit around the 5-hour one.
    const plan = [fullestOf(WEEKLY_WINDOW), fullestOf(FIVE_HOUR_WINDOW)].filter(
      (entry): entry is PlanLimitWindow => entry !== undefined,
    );
    return {
      provider,
      name: (own[0] as Row).name,
      rows: own,
      window,
      circles: plan.length > 0 ? plan : window ? [window] : [],
      current: own.some((row) => row.current),
      stale: own.every((row) => row.reading.state !== "ok"),
    };
  });
  const rank = (agent: Agent) => (agent.provider === pinned ? 0 : agent.current ? 1 : 2);
  return agents.sort((left, right) => rank(left) - rank(right));
}

/** One ring alone, or the outer and inner of two. */
const RING_RADII: Record<number, number[]> = { 1: [13], 2: [14.5, 10.75] };

/** The agent's mark inside its rings: the weekly limit outside, the 5-hour one inside, each filled by its share. */
function UsageRing({
  agent,
  now,
  open,
  cardId,
  onToggle,
}: {
  agent: Agent;
  now: number;
  open: boolean;
  cardId: string;
  onToggle(): void;
}) {
  const used = agent.window ? Math.min(100, Math.max(0, agent.window.usedPercent)) : 0;
  const radii = RING_RADII[Math.max(1, agent.circles.length)] ?? [13];
  const circles = agent.circles.length > 0 ? agent.circles : [undefined];
  return (
    <button
      type="button"
      className={`usage-ring${agent.stale ? " is-stale" : tone(used)}${agent.current ? " is-current" : ""}${circles.length > 1 ? " is-double" : ""}`}
      aria-label={`${agent.name} plan limits`}
      aria-expanded={open}
      aria-controls={open ? cardId : undefined}
      data-tooltip={open ? undefined : ringTooltip(agent, now)}
      onClick={onToggle}
    >
      <svg className="usage-ring-track" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        {circles.map((window, index) => {
          const radius = radii[index] ?? 13;
          const length = 2 * Math.PI * radius;
          const share = window ? Math.min(100, Math.max(0, window.usedPercent)) : 0;
          return (
            <g key={window ? windowKey(window) : "none"} className={`usage-ring-circle${tone(share)}`}>
              <circle className="usage-ring-off" cx="16" cy="16" r={radius} />
              <circle
                className="usage-ring-fill"
                cx="16"
                cy="16"
                r={radius}
                strokeDasharray={`${(share / 100) * length} ${length}`}
                transform="rotate(-90 16 16)"
              />
            </g>
          );
        })}
      </svg>
      <span className="usage-ring-mark" aria-hidden="true">
        <ProviderMark provider={agent.provider} size={circles.length > 1 ? 10 : 12} />
      </span>
      {used >= 100 || agent.stale ? <span className="usage-ring-alert" aria-hidden="true" /> : null}
    </button>
  );
}

/** The rings in words: "Codex: 5-hour limit 34% used, resets in 47m; weekly limit 12% used, resets in 2d 21h". */
function ringTooltip(agent: Agent, now: number): string {
  if (agent.circles.length === 0) {
    const state = agent.rows[0]?.reading.state;
    return state && state !== "ok" ? `${agent.name}: ${stateText[state]}` : agent.name;
  }
  const say = (window: PlanLimitWindow) => {
    const limit = [windowName(window), "limit"].filter(Boolean).join(" ");
    const resetIn = formatResetIn(window.resetsAt, now);
    return `${limit} ${formatPercent(window.usedPercent)} used${resetIn ? `, resets in ${resetIn}` : ""}`;
  };
  return `${agent.name}: ${[...agent.circles]
    .sort((left, right) => (left.durationMinutes ?? 0) - (right.durationMinutes ?? 0))
    .map(say)
    .join("; ")}`;
}

/** A ring's card: the fullest limit large, then each login with every limit and its reset. */
function UsageCard({
  id,
  agent,
  now,
  timeZone,
  onClose,
  onOpenSettings,
  onOpenUsage,
}: {
  id: string;
  agent: Agent;
  now: number;
  timeZone: string | undefined;
  onClose(): void;
  onOpenSettings(): void;
  onOpenUsage: (() => void) | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || ref.current?.contains(target)) return;
      // The rings open and close the card themselves.
      if (target instanceof Element && target.closest(".usage-ring")) return;
      closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);
  const used = agent.window ? Math.min(100, Math.max(0, agent.window.usedPercent)) : 0;
  const name = agent.window ? windowName(agent.window) : undefined;
  return (
    <div id={id} ref={ref} className="sidebar-usage-strip usage-card" role="dialog" aria-label={`${agent.name} usage`}>
      <div className="usage-card-hd">
        <span className="usage-card-mark" aria-hidden="true">
          <ProviderMark provider={agent.provider} size={14} />
        </span>
        <span className="usage-strip-head">{agent.name}</span>
        <button type="button" className="usage-card-close" aria-label="Close" onClick={onClose}>
          <Icon name="x" size={13} />
        </button>
      </div>
      {agent.window ? (
        <div className="usage-card-lead">
          <span className={`usage-strip-big${agent.stale ? "" : tone(used)}`} aria-hidden="true">
            {formatPercent(used)}
            <small>{name ? `of the ${name} limit` : "of the limit"}</small>
          </span>
          <TickBar percent={used} stale={agent.stale} />
        </div>
      ) : null}
      <div className="usage-strip-list">
        {agent.rows.map((row) => (
          <LoginRow key={row.key} row={row} now={now} timeZone={timeZone} />
        ))}
      </div>
      <div className="usage-strip-links">
        {onOpenUsage ? (
          <button type="button" className="usage-strip-settings is-primary" onClick={onOpenUsage}>
            Usage and cost
          </button>
        ) : null}
        <button type="button" className="usage-strip-settings" onClick={onOpenSettings}>
          Choose agents
        </button>
      </div>
    </div>
  );
}

/** How full the limit is, as a segmented tick bar: green, amber from the warning share, red when spent. */
export function TickBar({ percent, stale = false }: { percent: number; stale?: boolean }) {
  return (
    <span
      className={`usage-strip-bar zli-ticks zli-ticks-sm${stale ? " is-stale" : tone(percent)}`}
      style={{ "--p": `${percent}%` } as CSSProperties}
    />
  );
}

function LoginRow({ row, now, timeZone }: { row: Row; now: number; timeZone: string | undefined }) {
  const { reading } = row;
  const stale = reading.state !== "ok";
  return (
    <div
      className={`usage-strip-row${row.current ? " is-current" : ""}${stale ? " is-stale" : ""}`}
      title={reading.message}
      aria-hidden="true"
    >
      <span className="usage-strip-name">
        <ProviderMark provider={reading.provider} size={12} />
        <span className="usage-strip-provider">{row.name}</span>
        {row.account ? <span className="usage-strip-account">{row.account}</span> : null}
        {reading.state === "ok" ? null : <span className="usage-strip-state">{stateText[reading.state]}</span>}
      </span>
      {row.windows.length > 0 ? (
        <span className="usage-strip-windows">
          {row.windows.map((window) => (
            <WindowLine key={windowKey(window)} window={window} now={now} timeZone={timeZone} />
          ))}
        </span>
      ) : null}
    </div>
  );
}

/** One limit: its circle, name, share used, and when it resets. Settings → Providers shows these too. */
export function WindowLine({
  window,
  now,
  timeZone,
}: {
  window: PlanLimitWindow;
  now: number;
  timeZone: string | undefined;
}) {
  const reset = resetText(window, now, timeZone);
  const used = Math.min(100, Math.max(0, window.usedPercent));
  return (
    <span className={`usage-strip-window${reset.passed ? " is-passed" : tone(used)}`}>
      <LimitRing percent={reset.passed ? 0 : used} />
      <span
        className="usage-strip-window-label"
        data-tooltip={sentence([windowName(window), "limit"].filter(Boolean).join(" "))}
      >
        {windowLabel(window)}
      </span>
      <span className="usage-strip-window-percent">{reset.passed ? "–" : formatPercent(used)}</span>
      {/* In full when the card has room; just the countdown, "2h 10m", when it is narrow. */}
      <span
        className="usage-strip-window-reset"
        data-tooltip={reset.clock ? `${reset.text}, at ${reset.clock}` : undefined}
      >
        <ResetTime
          long={reset.text}
          short={reset.clock ? (formatResetIn(window.resetsAt, now) ?? reset.text) : reset.text}
        />
      </span>
    </span>
  );
}

/** Both wordings are rendered; the container's width picks which one shows, so nothing measures in script. */
function ResetTime({ long, short }: { long: string; short: string }) {
  if (long === short) return <>{long}</>;
  return (
    <>
      <span className="reset-long">{long}</span>
      <span className="reset-short">{short}</span>
    </>
  );
}

const RING_RADIUS = 5.5;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function LimitRing({ percent }: { percent: number }) {
  return (
    <svg className="usage-strip-ring" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle className="usage-strip-ring-track" cx="8" cy="8" r={RING_RADIUS} />
      <circle
        className="usage-strip-ring-fill"
        cx="8"
        cy="8"
        r={RING_RADIUS}
        strokeDasharray={`${(percent / 100) * RING_LENGTH} ${RING_LENGTH}`}
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

function tone(used: number): string {
  return used >= 100 ? " is-full" : used >= LIMIT_WARN_PERCENT ? " is-warning" : "";
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function windowKey(window: PlanLimitWindow): string {
  return `${window.kind ?? "usage"}:${window.scope ?? ""}:${window.durationMinutes ?? ""}`;
}

function rowDescription(row: Row, now: number, timeZone: string | undefined): string {
  const parts = row.windows.map((window) => {
    const reset = resetText(window, now, timeZone);
    if (reset.passed) return `the ${windowName(window)} limit just reset`;
    const when = `${reset.text.toLowerCase()}${reset.clock ? ` at ${reset.clock}` : ""}`;
    return `${formatPercent(window.usedPercent)} of the ${windowName(window)} limit used, ${when}`;
  });
  const state = row.reading.state === "ok" ? "" : (row.reading.message ?? stateText[row.reading.state]);
  return `${[parts.join("; "), state].filter(Boolean).join(". ")}${row.current ? ", selected agent" : ""}.`;
}
