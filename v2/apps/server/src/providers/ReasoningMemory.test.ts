import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ProviderDiscovery } from "@zli-v2/contracts";
import { describe, expect, it, vi } from "vitest";

import { ReasoningMemory } from "./ReasoningMemory.js";

const grok = (
  models = [
    { id: "grok-4.7", label: "grok-4.7", isDefault: true },
    { id: "grok-4.5", label: "grok-4.5" },
  ],
) => ({ provider: "grok", displayName: "Grok", status: "found", path: "grok", models }) as ProviderDiscovery;

describe("ReasoningMemory", () => {
  it("offers what a session reported before the next chat's first message, per model", () => {
    const memory = new ReasoningMemory();
    memory.learn("grok", { model: "grok-4.7", levels: ["xhigh", "high", "medium", "low"], current: "high" });
    memory.learn("grok", { model: "grok-4.5", levels: ["high", "medium", "low"] });
    const [entry] = memory.apply([grok()]);
    expect(entry?.status === "found" && entry.reasoningEfforts).toEqual(["xhigh", "high", "medium", "low"]);
    const models = entry?.status === "found" ? entry.models : [];
    expect(models?.[0]).toMatchObject({
      reasoningEfforts: ["xhigh", "high", "medium", "low"],
      defaultReasoningEffort: "high",
    });
    expect(models?.[1]).toMatchObject({ reasoningEfforts: ["high", "medium", "low"] });
  });

  it("keeps a list the CLI gave, leaves unknown agents alone, and gives back the same list when nothing is known", () => {
    const memory = new ReasoningMemory();
    const codex = {
      provider: "codex",
      displayName: "Codex",
      status: "found",
      path: "codex",
      reasoningEfforts: ["low", "high"],
    } as ProviderDiscovery;
    const list = [codex, grok()];
    expect(memory.apply(list)).toBe(list);
    memory.learn("codex", { levels: ["minimal"] });
    const [entry] = memory.apply([codex]);
    expect(entry?.status === "found" && entry.reasoningEfforts).toEqual(["low", "high"]);
  });

  it("marks a model that takes no reasoning, and tells listeners only when something changed", () => {
    const memory = new ReasoningMemory();
    const listener = vi.fn();
    memory.subscribe(listener);
    expect(memory.learn("opencode", { model: "opencode/big-pickle", levels: [] })).toBe(true);
    expect(memory.learn("opencode", { model: "opencode/big-pickle", levels: [] })).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    const opencode = {
      provider: "opencode",
      displayName: "OpenCode",
      status: "found",
      path: "opencode",
      models: [{ id: "opencode/big-pickle", label: "big-pickle", isDefault: true }],
    } as ProviderDiscovery;
    const [entry] = memory.apply([opencode]);
    expect(entry?.status === "found" && entry.models?.[0]?.reasoningEfforts).toEqual([]);
    expect(entry?.status === "found" && entry.reasoningEfforts).toBeUndefined();
  });

  it("saves what it learned and reads it back after a restart", async () => {
    const path = join(await mkdtemp(join(tmpdir(), "zli-reasoning-")), "reasoning-levels.json");
    const first = new ReasoningMemory(path);
    first.learn("grok", { model: "grok-4.7", levels: ["high", "low"] });
    await vi.waitFor(async () => expect(JSON.parse(await readFile(path, "utf8"))).toHaveProperty("grok"));
    const second = new ReasoningMemory(path);
    await second.load();
    const [entry] = second.apply([grok()]);
    expect(entry?.status === "found" && entry.reasoningEfforts).toEqual(["high", "low"]);
  });
});
