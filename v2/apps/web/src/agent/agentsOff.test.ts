import type { Account, ProviderDiscovery } from "@zli-v2/contracts";
import { describe, expect, it } from "vitest";

import { defaultAccountId, launchAccountId } from "../accounts/accounts.js";
import { DEFAULT_SETTINGS } from "../settings/appSettings.js";
import { agentOff, loginOff, NOTHING_OFF, offListOf, pickableDiscoveries } from "./agentsOff.js";

const found = (provider: ProviderDiscovery["provider"]): ProviderDiscovery =>
  ({ provider, displayName: provider, status: "found", path: `/bin/${provider}` }) as ProviderDiscovery;

const accounts = [
  { id: "work", provider: "codex", label: "Work", kind: "sign-in", default: true },
  { id: "home", provider: "codex", label: "Home", kind: "api-key" },
] as const satisfies readonly Account[];

describe("agents and logins switched off", () => {
  it("has nothing off by default", () => {
    expect(offListOf(DEFAULT_SETTINGS)).toEqual(NOTHING_OFF);
    const providers = [found("codex"), found("droid")];
    // Nothing off hands back the same list, so memoized pickers do not rebuild.
    expect(pickableDiscoveries(providers, NOTHING_OFF, accounts)).toBe(providers);
    expect(pickableDiscoveries(undefined, { agents: ["codex"], accounts: [] }, accounts)).toBeUndefined();
  });

  it("drops an agent switched off, and one whose every login is off", () => {
    const providers = [found("codex"), found("droid"), found("cursor-agent")];
    const pick = (off: { agents: string[]; accounts: string[] }) =>
      pickableDiscoveries(providers, off, accounts)?.map((entry) => entry.provider);
    expect(pick({ agents: ["droid"], accounts: [] })).toEqual(["codex", "cursor-agent"]);
    // Droid has no saved accounts, so its usual login off is the whole agent off.
    expect(pick({ agents: [], accounts: ["droid:usual"] })).toEqual(["codex", "cursor-agent"]);
    // Codex still has saved logins on.
    expect(pick({ agents: [], accounts: ["codex:usual", "codex:work"] })).toEqual(["codex", "droid", "cursor-agent"]);
    expect(pick({ agents: [], accounts: ["codex:usual", "codex:work", "codex:home"] })).toEqual([
      "droid",
      "cursor-agent",
    ]);
    expect(agentOff({ agents: [], accounts: ["codex:home"] }, "codex", accounts)).toBe(false);
    expect(loginOff({ agents: [], accounts: ["codex:usual"] }, "codex", undefined)).toBe(true);
  });

  it("starts new chats on the next login still on when the default is off, but keeps a picked one", () => {
    expect(defaultAccountId(accounts, "codex")).toBe("work");
    expect(defaultAccountId(accounts, "codex", ["codex:work"])).toBe("usual");
    expect(defaultAccountId(accounts, "codex", ["codex:work", "codex:usual"])).toBe("home");
    // Every login off: the saved default stands, since nothing better is left.
    expect(defaultAccountId(accounts, "codex", ["codex:work", "codex:usual", "codex:home"])).toBe("work");
    expect(launchAccountId(accounts, "codex", undefined, ["codex:work"])).toBe("usual");
    // A chat already on Work keeps it when it starts again.
    expect(launchAccountId(accounts, "codex", "work", ["codex:work"])).toBe("work");
  });
});
