/**
 * Theme colours that code outside CSS needs before the renderer applies a theme: the native window
 * frame the desktop app opens with. Each one equals a custom property in tokens.css (the Daylight
 * theme), and a test keeps the two in step.
 */
export const themeColors = {
  /** --zli-canvas */
  canvas: "#ececeb",
  /** --zli-muted */
  muted: "#55554f",
  /** --zli-terminal */
  terminal: "#ffffff",
} as const;

export const themeColorTokens: Record<keyof typeof themeColors, string> = {
  canvas: "--zli-canvas",
  muted: "--zli-muted",
  terminal: "--zli-terminal",
};
