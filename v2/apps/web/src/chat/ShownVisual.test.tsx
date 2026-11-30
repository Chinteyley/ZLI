// @vitest-environment jsdom

import { CommandId, ThreadId, type ThreadMessageProjection } from "@zli-v2/contracts";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { ZliBridge } from "../runtime/bridge.js";
import { RuntimeProvider } from "../runtime/RuntimeProvider.js";
import { frameDocument, frameMessage, framePolicy, readFrameTheme } from "./frameDocument.js";
import { ShownVisual } from "./ShownVisual.js";
import { VisualFrame } from "./VisualFrame.js";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
});

function render(node: ReactNode): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container;
}

const threadId = ThreadId.parse("00000000-0000-4000-8000-000000000071");
const page: ThreadMessageProjection = {
  messageId: "shown-1",
  threadId,
  turnId: "t1",
  role: "assistant",
  text: "",
  visual: {
    kind: "html",
    title: "Pricing card",
    html: "<button>Monthly</button>",
    height: 300,
    shownAt: "2026-11-29T10:00:00.000Z",
  },
};

describe("frame documents", () => {
  it("runs a shown page's scripts but never lets it reach the network", () => {
    const policy = framePolicy("shown", "n1");
    expect(policy).toContain("script-src 'unsafe-inline'");
    expect(policy).toContain("connect-src 'none'");
    expect(policy).toContain("https://fonts.gstatic.com");
  });

  it("runs only ZLI's sizing script in a reply's html block", () => {
    const policy = framePolicy("reply", "n1");
    expect(policy).toContain("script-src 'nonce-n1'");
    expect(policy).not.toContain("unsafe-inline' https");
    const html = frameDocument("<script>alert(1)</script>", "reply", ":root{}", "n1");
    expect(html.indexOf("Content-Security-Policy")).toBeLessThan(html.indexOf("<script>alert"));
    expect(html).toContain('<script nonce="n1">');
  });

  it("takes only a ready note or a numeric height from a frame", () => {
    expect(frameMessage({ zli: "height", height: 420 })).toEqual({ kind: "height", height: 420 });
    expect(frameMessage({ zli: "ready" })).toEqual({ kind: "ready" });
    expect(frameMessage({ zli: "height", height: "420" })).toBeUndefined();
    expect(frameMessage({ zli: "height", height: Number.POSITIVE_INFINITY })).toBeUndefined();
    expect(frameMessage({ zli: "navigate", url: "https://example.com" })).toBeUndefined();
    expect(frameMessage("height")).toBeUndefined();
  });

  it("names the app's theme tokens the way show_html's description does", () => {
    document.documentElement.style.setProperty("--zli-scheme", "dark");
    document.documentElement.style.setProperty("--zli-surface", "#000000");
    document.documentElement.style.setProperty("--zli-text", "#ededed");
    const theme = readFrameTheme();
    expect(theme).toContain("color-scheme: dark");
    expect(theme).toContain("--background: #000000;");
    expect(theme).toContain("--foreground: #ededed;");
  });
});

describe("shown pages", () => {
  it("shows the page in a frame that can run scripts but not reach the app", () => {
    const view = render(<ShownVisual message={page} visual={page.visual as NonNullable<typeof page.visual>} />);
    const frame = view.querySelector("iframe");
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("title")).toBe("Pricing card");
    expect(frame?.style.height).toBe("300px");
    expect(view.querySelector(".chat-shown-title")?.textContent).toBe("Pricing card");
  });

  it("offers only its name and a full-size view", () => {
    const view = render(<ShownVisual message={page} visual={page.visual as NonNullable<typeof page.visual>} />);
    const buttons = [...view.querySelectorAll<HTMLButtonElement>(".chat-shown-bar button")];
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual(["Open full size"]);
  });

  it("grows to the height its own frame reports and ignores other windows", () => {
    const view = render(<VisualFrame html="<p>hi</p>" title="Chart" mode="shown" />);
    const frame = view.querySelector("iframe") as HTMLIFrameElement;
    const post = (source: Window | null, data: unknown) =>
      act(() => window.dispatchEvent(new MessageEvent("message", { source, data })));
    post(window, { zli: "height", height: 900 });
    expect(frame.style.height).toBe("160px");
    post(frame.contentWindow, { zli: "height", height: 900 });
    expect(frame.style.height).toBe("900px");
    post(frame.contentWindow, { zli: "height", height: 99_999 });
    expect(frame.style.height).toBe("2000px");
  });

  it("shows an image from the thread's attachments, with its caption", async () => {
    const image: ThreadMessageProjection = {
      messageId: "shown-2",
      threadId,
      role: "assistant",
      text: "",
      attachments: [{ name: "logo.png", mimeType: "image/png", path: "C:/zli/attachments/x/logo.png" }],
      visual: { kind: "image", caption: "Logo draft", shownAt: "2026-11-29T10:00:00.000Z" },
    };
    const commands: Record<string, unknown>[] = [];
    const bridge = {
      runtime: {
        dispatch: async (request: { command: Record<string, unknown> }) => {
          commands.push(request.command);
          return {
            commandId: CommandId.parse("00000000-0000-4000-8000-000000000099"),
            accepted: true as const,
            result: { name: "logo.png", mimeType: "image/png", size: 68, dataBase64: "iVBORw0KGgo=" },
          };
        },
        getProjection: async () => undefined,
        onProjection: () => () => undefined,
      },
    } as unknown as ZliBridge;
    const view = render(
      <RuntimeProvider bridge={bridge}>
        <ShownVisual message={image} visual={image.visual as NonNullable<typeof image.visual>} />
      </RuntimeProvider>,
    );
    await act(async () => undefined);
    expect(commands).toEqual([{ type: "thread.attachment.read", threadId, path: "C:/zli/attachments/x/logo.png" }]);
    expect(view.querySelector("img")?.getAttribute("alt")).toBe("Logo draft");
    expect(view.querySelector("figcaption")?.textContent).toBe("Logo draft");
  });
});
