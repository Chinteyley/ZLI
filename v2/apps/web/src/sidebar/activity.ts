/** A chat as the activity list sees it: when it last moved, and whether it is busy now. */
export type ActivityChat = {
  sessionId: string;
  status: string;
  updatedAt?: string | undefined;
  createdAt?: string | undefined;
};

export type ActivityGroup<T> = { key: string; label: string; chats: T[] };

/** What a chat is doing now puts it in Recent, whenever it last changed. */
const BUSY = new Set(["working", "starting", "waiting", "preparing"]);
/** A chat that moved in the last hour is Recent too. */
const RECENT_MS = 60 * 60_000;

/**
 * Every chat from newest to oldest: pinned ones first, then the rest in one list. Busy chats and ones that moved
 * in the last hour lead it; each row shows its own time, so the list needs no day headings. Empty groups are
 * left out. `held` is the open chat as it was when the person opened it: it keeps that place while they read it,
 * and takes its real place once they leave.
 */
export function activityGroups<T extends ActivityChat>(
  chats: readonly T[],
  now: Date,
  pinned: (sessionId: string) => boolean,
  held?: ActivityChat,
): ActivityGroup<T>[] {
  const groups: ActivityGroup<T>[] = [
    { key: "pinned", label: "Pinned", chats: [] },
    { key: "chats", label: "Chats", chats: [] },
  ];
  const asSorted = (chat: T): ActivityChat => (held && chat.sessionId === held.sessionId ? held : chat);
  const at = (chat: T) => {
    const { updatedAt, createdAt } = asSorted(chat);
    return Date.parse(updatedAt ?? createdAt ?? "") || 0;
  };
  const recent = (chat: T) => BUSY.has(asSorted(chat).status) || now.getTime() - at(chat) < RECENT_MS;
  const sorted = [...chats].sort((left, right) => Number(recent(right)) - Number(recent(left)) || at(right) - at(left));
  for (const chat of sorted) groups[pinned(chat.sessionId) ? 0 : 1]?.chats.push(chat);
  return groups.filter((group) => group.chats.length > 0);
}
