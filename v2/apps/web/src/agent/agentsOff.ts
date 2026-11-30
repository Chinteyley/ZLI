import type { Account } from "@zli-v2/contracts";
import { USUAL_LOGIN_ACCOUNT_ID } from "@zli-v2/contracts";
import { useMemo } from "react";

import { accountsFor, loginKey } from "../accounts/accounts.js";
import { type AppSettings, useAppSettings } from "../settings/appSettings.js";

/**
 * What the person switched off in Settings > Providers: whole agents, and single logins by their key. Off only
 * means "do not offer it for something new": a chat already running on an off agent or login keeps going.
 */
export type OffList = { agents: readonly string[]; accounts: readonly string[] };

export const NOTHING_OFF: OffList = { agents: [], accounts: [] };

export function offListOf(settings: Pick<AppSettings, "agentsOff" | "accountsOff">): OffList {
  return { agents: settings.agentsOff, accounts: settings.accountsOff };
}

/** The off list from settings, the same object until one of its lists changes. */
export function useOffList(): OffList {
  const { agentsOff, accountsOff } = useAppSettings();
  return useMemo(() => ({ agents: agentsOff, accounts: accountsOff }), [agentsOff, accountsOff]);
}

export function loginOff(off: OffList, provider: string, accountId: string | undefined): boolean {
  return off.accounts.includes(loginKey(provider, accountId));
}

/** Off by its own switch, or because every one of its logins is off, so nothing is left to run it with. */
export function agentOff(off: OffList, provider: string, accounts: readonly Account[]): boolean {
  if (off.agents.includes(provider)) return true;
  if (!loginOff(off, provider, USUAL_LOGIN_ACCOUNT_ID)) return false;
  return accountsFor(accounts, provider).every((account) => loginOff(off, provider, account.id));
}

/**
 * The agents to offer as a choice: every place that lists agents to pick from (the model picker's other agents,
 * the New agent dialog, buddies, handoffs, the default agent) filters through here, so they agree.
 */
export function pickableDiscoveries<T extends { provider: string }>(
  providers: readonly T[] | undefined,
  off: OffList,
  accounts: readonly Account[],
): readonly T[] | undefined {
  if (!providers || (off.agents.length === 0 && off.accounts.length === 0)) return providers;
  return providers.filter((entry) => !agentOff(off, entry.provider, accounts));
}
