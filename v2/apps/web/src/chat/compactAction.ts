import { createContext, useContext } from "react";

/**
 * What the context meter offers for the chat around it. The chat provides it, so the meter can offer
 * "Compact now" without the message box passing it along.
 */
export type CompactAction = {
  status: "ready" | "compacting" | "unavailable";
  run(): void;
  /** Why compacting is unavailable, or how this agent compacts. */
  note?: string;
  /** Automatic compacting starts at this share of the window, when it is on. */
  autoAt?: number;
};

export const CompactActionContext = createContext<CompactAction | undefined>(undefined);

export function useCompactAction(): CompactAction | undefined {
  return useContext(CompactActionContext);
}
