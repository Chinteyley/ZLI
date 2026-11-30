// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReasoningKnob } from "./ReasoningKnob.js";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const LEVELS = ["low", "medium", "high", "xhigh", "max"];
const label = (level: string) => level.charAt(0).toUpperCase() + level.slice(1);

function render(index: number, onPick = vi.fn()) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <ReasoningKnob
        levels={LEVELS}
        index={index}
        label={label}
        model="Opus 5.5"
        ariaLabel="Effort"
        onPick={onPick}
        onKeyDown={() => undefined}
      />,
    ),
  );
  return { host, onPick, knob: host.querySelector<HTMLElement>('[role="slider"]') };
}

afterEach(() => document.body.replaceChildren());

describe("ReasoningKnob", () => {
  it("lights the ring up to the level and turns the knob with it", () => {
    const { host, knob } = render(2);
    expect(knob?.getAttribute("aria-valuetext")).toBe("High");
    expect(knob?.getAttribute("aria-valuenow")).toBe("2");
    const ticks = [...host.querySelectorAll(".rk-tick")];
    const lit = ticks.filter((tick) => tick.classList.contains("is-lit"));
    // Halfway round the ring: the first half of the 37 ticks.
    expect(lit).toHaveLength(19);
    expect(host.querySelectorAll(".rk-tick.is-stop")).toHaveLength(LEVELS.length);
    expect(host.querySelector<HTMLElement>(".rk-knob")?.style.transform).toBe("rotate(0deg)");
    expect(host.querySelector(".rk-name.is-at")?.textContent).toBe("High");
    expect(knob?.classList.contains("is-full")).toBe(false);
  });

  it("glows at full reasoning", () => {
    const { host, knob } = render(LEVELS.length - 1);
    expect(knob?.classList.contains("is-full")).toBe(true);
    expect(host.querySelectorAll(".rk-tick.is-lit")).toHaveLength(37);
    expect(host.querySelector<HTMLElement>(".rk-knob")?.style.transform).toBe("rotate(120deg)");
  });

  it("rests at the start with nothing lit while the model keeps its own level", () => {
    const { host, knob } = render(-1);
    expect(knob?.getAttribute("aria-valuetext")).toBe("Model default");
    expect(knob?.classList.contains("is-unset")).toBe(true);
    expect(host.querySelectorAll(".rk-tick.is-lit")).toHaveLength(0);
    expect(host.querySelector(".rk-read b")?.textContent).toBe("Auto");
  });

  it("picks a level from its name around the ring", () => {
    const { host, onPick } = render(0);
    act(() =>
      [...host.querySelectorAll<HTMLButtonElement>(".rk-name")].find((name) => name.textContent === "Xhigh")?.click(),
    );
    expect(onPick).toHaveBeenCalledWith(3);
  });
});
