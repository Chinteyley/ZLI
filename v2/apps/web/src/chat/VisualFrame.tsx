import { useEffect, useMemo, useRef, useState } from "react";

import {
  type FrameMode,
  frameDocument,
  frameHostUrl,
  frameMessage,
  newNonce,
  readFrameTheme,
  useFrameTheme,
} from "./frameDocument.js";

/** Tallest a frame grows in the chat before its page scrolls inside it. */
const MAX_HEIGHT: Record<FrameMode, number> = { shown: 2_000, reply: 600 };
const MIN_HEIGHT = 40;
let loads = 0;

/**
 * An HTML page in a sandboxed frame that grows to the page's height and follows the app's theme. With
 * fill, it takes the height its container gives it instead.
 */
export function VisualFrame({
  html,
  title,
  mode,
  height: hint,
  fill = false,
  className,
}: {
  html: string;
  title: string;
  mode: FrameMode;
  height?: number | undefined;
  fill?: boolean;
  className?: string | undefined;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const theme = useFrameTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const host = frameHostUrl();
  const nonce = useMemo(() => newNonce(), []);
  const [measured, setMeasured] = useState<number>();
  // The document is built once per page; later theme changes go to the page as messages.
  const page = useMemo(() => frameDocument(html, mode, themeRef.current, nonce), [html, mode, nonce]);
  // A new page loads the frame again, since the host page can be written only once.
  // biome-ignore lint/correctness/useExhaustiveDependencies: counts pages, so it changes with the page.
  const load = useMemo(() => {
    loads += 1;
    return loads;
  }, [page]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frame = ref.current?.contentWindow;
      if (!frame || event.source !== frame) return;
      const message = frameMessage(event.data);
      if (!message) return;
      if (message.kind === "ready") {
        if (host) frame.postMessage({ zli: "render", html: frameDocument(html, mode, readFrameTheme(), nonce) }, "*");
        return;
      }
      setMeasured(Math.min(Math.max(Math.ceil(message.height), MIN_HEIGHT), MAX_HEIGHT[mode]));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [host, html, mode, nonce]);

  useEffect(() => {
    ref.current?.contentWindow?.postMessage({ zli: "theme", css: theme }, "*");
  }, [theme]);

  const height = measured ?? Math.min(hint ?? 160, MAX_HEIGHT[mode]);
  return (
    <iframe
      key={host ? load : undefined}
      ref={ref}
      className={className}
      title={title}
      // Scripts run in an opaque origin; without allow-same-origin the page cannot reach the app.
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      style={fill ? undefined : { height }}
      {...(host ? { src: host } : { srcDoc: page })}
    />
  );
}
