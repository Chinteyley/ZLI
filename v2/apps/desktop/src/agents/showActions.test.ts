import { resolve } from "node:path";

import type { RuntimeProjection } from "@zli-v2/contracts";
import { describe, expect, it } from "vitest";

import { createShowActions, MAX_SHOWN_IMAGE_BYTES } from "./showActions.js";

const worktreeId = "00000000-0000-4000-8000-000000000501";
const threadId = "00000000-0000-4000-8000-000000000502";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function setup(options: { status?: string; files?: Record<string, Buffer> } = {}) {
  const state = {
    threads: [
      { threadId: "00000000-0000-4000-8000-000000000503", worktreeId: "other", status: "working" },
      { threadId, worktreeId, status: options.status ?? "working", updatedAt: "2026-11-29T10:00:00.000Z" },
    ],
  } as unknown as RuntimeProjection;
  const files = options.files ?? {};
  const commands: Record<string, unknown>[] = [];
  const actions = createShowActions({
    projection: () => state,
    caller: () => ({ worktreeId, path: "/work/tree" }),
    run: async (command) => {
      commands.push(command);
      return {};
    },
    newId: () => "shown-1",
    now: () => new Date("2026-11-29T10:05:00.000Z"),
    readFile: async (path) => files[path] ?? Buffer.alloc(0),
    fileSize: async (path) => files[path]?.length,
  });
  return { actions, commands };
}

describe("show_html", () => {
  it("shows the page in the caller's running chat", async () => {
    const { actions, commands } = setup();
    expect(await actions.showhtml({ html: "<p>hi</p>", title: " Card ", height: 300, cwd: "/work/tree" })).toEqual({
      output: "Shown in the chat.",
    });
    expect(commands).toEqual([
      {
        type: "thread.show",
        threadId,
        messageId: "shown-1",
        visual: { kind: "html", title: "Card", html: "<p>hi</p>", height: 300, shownAt: "2026-11-29T10:05:00.000Z" },
      },
    ]);
  });

  it("explains a missing title, a page over the limit, and a chat that is not running", async () => {
    await expect(setup().actions.showhtml({ html: "<p>hi</p>" })).rejects.toThrow("Give the page a short title.");
    await expect(setup().actions.showhtml({ html: "x".repeat(512 * 1024 + 1), title: "Big" })).rejects.toThrow(
      "The page is over 512 KB. Make it smaller.",
    );
    await expect(setup({ status: "idle" }).actions.showhtml({ html: "<p>hi</p>", title: "Card" })).rejects.toThrow(
      "No chat of yours is running here",
    );
  });
});

describe("show_image", () => {
  it("sends a copy of the image, read from a path relative to the caller's folder", async () => {
    const { actions, commands } = setup({ files: { [resolve("/work/tree", "out/logo.png")]: PNG } });
    expect(await actions.showimage({ path: "out/logo.png", caption: "Logo", cwd: "/work/tree" })).toEqual({
      output: "Shown in the chat.",
    });
    expect(commands).toEqual([
      {
        type: "thread.show",
        threadId,
        messageId: "shown-1",
        visual: { kind: "image", caption: "Logo", shownAt: "2026-11-29T10:05:00.000Z" },
        image: { name: "logo.png", mimeType: "image/png", dataBase64: PNG.toString("base64") },
      },
    ]);
  });

  it("refuses files that are not images, missing, empty, or too large", async () => {
    const big = Buffer.alloc(MAX_SHOWN_IMAGE_BYTES + 1);
    const { actions } = setup({ files: { "/tmp/empty.png": Buffer.alloc(0), "/tmp/big.png": big } });
    await expect(actions.showimage({ path: "/tmp/notes.txt" })).rejects.toThrow("show_image takes .png");
    await expect(actions.showimage({ path: "/tmp/gone.png" })).rejects.toThrow("There is no file at /tmp/gone.png.");
    await expect(actions.showimage({ path: "/tmp/empty.png" })).rejects.toThrow("/tmp/empty.png is empty.");
    await expect(actions.showimage({ path: "/tmp/big.png" })).rejects.toThrow("is over 10 MB");
  });
});
