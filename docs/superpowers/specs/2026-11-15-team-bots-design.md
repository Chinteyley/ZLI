# Proposal: Team Bots — a Lead and a crew you can hand work to

> **Superseded** by `2026-11-15-buddies-system-design.md`. Kept for history.

Date: 2026-11-15 · Status: draft for review

---

## 1. The idea in one paragraph

Today a teammate in ZLI is a preset: a name, an animal, a model and some instructions. You can @mention one and it joins a chat, but it forgets everything afterwards, you can't see the whole team at a glance, and nothing comes back to you when it finishes.

This proposal turns teammates into **bots that stay around**:

- **One primary bot, the Lead.** You talk to it like a chief of staff: "Get the login bug fixed and update the docs." It splits the work, hands pieces to the right teammates, and keeps you posted.
- **Your other bots, the crew.** They are the teammates you already create (Fox the reviewer, Owl the tester…). You can ask any of them directly, or let the Lead route work to them.
- **A roster** that always shows who is doing what, across every project.
- **Tasks with results.** Every piece of work handed to a bot becomes a task, and every task ends with a result card: what changed, which branch, a PR button.

The goal is that you give direction and make decisions, and the bots do the routing, the work and the reporting.

---

## 2. What we learned from others

| Product | What they do well | What we take |
|---|---|---|
| **Grok Bot** (xAI + Cursor) | The list of bots *is* the main navigation, like a messenger contact list with a last-line preview. The avatar's motion shows its state, and hovering shows the current step. People naturally made a "Chief of Staff" bot to route work. Group chats for cross-role work. Routines start bots on a schedule or event. Memory belongs to each bot, while tools are shared. | Roster as navigation, avatar = state, hover = current step, a Lead bot, memory per bot, routines (later). |
| **Reason** (YC F26) | Sessions list → work in the middle → progress on the right. "@Reason in Slack, it replies with the PR." Every result comes with proof (screenshots, logs). | Every task ends in a **result card** with proof and a PR. |

Grok Bot's team also deliberately **avoided assignment boards and dashboards**: coordinating bots handle routine routing and bring the user in for decisions. We follow that. The "check progress" view below is a simple list, not a kanban board, and you can always just ask the Lead.

---

## 3. What ZLI already has (most of the building blocks)

| Building block | Where | Ready for this? |
|---|---|---|
| Teammates (name, animal, provider, model, instructions, permissions) | `web/src/teammates/teammates.ts:24` | Yes, but they live only in browser localStorage |
| Animal avatar with moods (idle, working, thinking, waiting, done, failed) | `web/src/teammates/AnimalAvatar.tsx` | Yes, this is exactly Grok's "avatar shows state" |
| @mention a teammate into a chat | `web/src/chat/ChatView.tsx:883` | Yes |
| Agents starting and messaging each other (`start_agent`, `message_agent`, `read_agent`, `list_agents`) | `desktop/src/agent-tool/mcp.ts` | Yes, this is how the Lead will delegate |
| Huddles: group thread for up to 12 agents with ask / assign / done / blocked posts, a lead, and loop guards | `server/src/huddles/`, `contracts/src/huddles.ts` | Yes, this becomes the group chat for multi-bot work |
| Live "current step" per agent (`ThreadActivityProjection.title`, e.g. "Read src/app.ts") | `contracts/src/provider.ts:285` | Yes, feeds the hover line |
| Worktree + branch per thread | `server/src/worktrees/WorktreeService.ts` | Yes, every task gets its own branch |
| PR create / push / merge via `gh` | `server/src/review/PullRequestService.ts` | Yes, powers the result card's PR button |
| Desktop notifications, unread, "Waiting on you" shelf, mobile push | `desktop/src/notifications/`, `sidebar/unread.ts`, `mobile/` | Yes |
| Event-sourced server store (SQLite) | `server/src/orchestration/` | Yes, new data goes here |

**What's missing:**

1. Teammates aren't known to the server, so they can't persist, have memory, or show up on your phone.
2. There's no roster that shows the whole team and what each one is doing right now.
3. There's no "task" object. Work handed to a bot doesn't come back as a result.
4. There's no primary bot whose job is to coordinate.
5. There's no scheduling (needed only for routines, a later phase).

---

## 4. How it feels to use

### 4.1 The roster (always visible, top of the sidebar)

```
┌ Team ──────────────────────────────┐
│ 🦉 Lead      ● working             │
│    "Splitting login fix into 2…"   │
│ 🦊 Fox       ● working · api       │
│    Edited auth.ts +14 −3           │
│ 🐢 Turtle    ◐ needs you · web     │  ← approval waiting
│    Wants to run: npm run migrate   │
│ 🐧 Pip       ○ idle                │
│ + New teammate                     │
└────────────────────────────────────┘
```

- The avatar's mood is the status: the eyes and motion already exist.
- The line under each name is its current step, taken from the live activity feed.
- "Needs you" bots float to the top and reuse the existing "Waiting on you" logic.
- Clicking a bot opens its page (4.2).

### 4.2 A bot's page

```
┌ 🦊 Fox · Reviewer · Claude Sonnet ───────── [Settings] ┐
│ Chat │ Tasks (3) │ Memory                              │
├─────────────────────────────────────────────────────────┤
│  You: Fox, add rate limiting to the login endpoint      │
│  Fox: On it. Working on branch fox/login-rate-limit…    │
│  ┌ Result ────────────────────────────────────────────┐ │
│  │ ✓ Added rate limiting (5 tries / min)              │ │
│  │ 3 files · +82 −4 · tests: 41 passed                │ │
│  │ Branch fox/login-rate-limit                        │ │
│  │ [View diff]  [Open PR]  [Ask for changes]          │ │
│  └────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

- **Chat:** talk to this bot directly. It is a normal ZLI chat underneath.
- **Tasks:** everything this bot has been given, with status and result cards.
- **Memory:** short notes the bot keeps about this project and your preferences. You can see and edit them.

### 4.3 Talking to the Lead

```
You:  Fix the flaky checkout test and update the README for the new env vars.
Lead: Two tasks:
      • 🦊 Fox → fix flaky checkout test (api)
      • 🐧 Pip → README env vars (web)
      I'll tell you when both are done. Anything else?
…
Lead: Both done. Fox's fix needs a decision: retry the call, or mock the clock?
      [Retry]  [Mock clock]  [Open Fox's task]
```

- The Lead uses the existing `start_agent` / `message_agent` tools plus two new ones (`assign_task` and `task_status`, see 5.3).
- When more than one bot works on the same thing, the Lead opens a **huddle** with itself as the huddle lead. The existing huddle engine, loop guards and "paused until the user writes" behavior all carry over.
- The Lead only interrupts you for **decisions, approvals and finished work**, which is Grok's "don't turn the user into a dispatcher" rule.

### 4.4 Checking progress

Three ways, from lightest to heaviest:

1. **Glance** at the roster.
2. **Ask** the Lead: "How's it going?" It reads task status and summarizes.
3. **Open the Team tab** in the right panel (a new `SidePane` value next to huddle and review). It is a plain list of tasks across all projects, grouped as *Needs you · Working · Done today*. Every row links to the bot and the result card.

### 4.5 Asking a bot directly

Type `@Fox …` in any chat, as today, or open Fox's page. Either way it creates a task, so the work shows up in the roster and the Team tab and ends with a result card.

---

## 5. How it's built

### 5.1 Teammates move to the server

- New event-sourced aggregate `teammate` with commands `create`, `update`, `archive`, and a projection `teammates` next to `huddles` in `contracts/src/projections.ts`.
- Fields: everything in today's `Teammate` type, plus `role` (`lead` | `crew`), `memory` (see 5.4) and `homeProjectId?`.
- One-time migration: on first launch, the web app sends existing localStorage teammates to the server, then stops reading `settings.teammates`.
- Why the server: persistence, mobile access (the remote gateway already forwards projections), and the Lead needs to see the roster from inside an agent.

### 5.2 Tasks (the new core object)

New aggregate `task`:

| Field | Meaning |
|---|---|
| `id`, `teammateId`, `projectId` | who and where |
| `goal` | the request in plain words |
| `assignedBy` | `person` or a teammate id (the Lead) |
| `threadId`, `worktreeId`, `branch` | the chat and branch doing the work (created through the existing `start_agent` path) |
| `status` | `queued` → `working` → `needs_you` → `done` / `failed` / `cancelled` |
| `huddleId?` | set when the task is part of a multi-bot huddle |
| `result` | `{ summary, filesChanged, insertions, deletions, checks, prUrl? }` |

- `status` is derived mostly from the thread's existing status and pending requests: `waiting` plus a pending request means `needs_you`.
- `result` is filled when the bot calls a new MCP tool, `task_done({ summary })`. The server then adds diff stats from the worktree and, if the teammate's setting says so, pushes and opens a PR through `PullRequestService`.
- When a task finishes, it raises the existing notification and unread paths, and the Lead (if it assigned the task) gets a message through `message_agent`.

### 5.3 New agent tools (added to the existing `zli` MCP server)

| Tool | Who uses it | Does |
|---|---|---|
| `list_teammates` | Lead | roster with role, model, status, current task |
| `assign_task({ teammate, goal, project })` | Lead | creates a task, starts the bot on its own branch |
| `task_status({ taskId? })` | Lead | one task, or all open tasks |
| `task_done({ summary })` | any bot | finishes its current task and produces the result card |
| `ask_person({ question, options? })` | any bot | posts a decision with buttons to the user; sets `needs_you` |

These sit behind the existing agent-control access settings (off / read / full, project / all).

### 5.4 Memory

- A short Markdown note per teammate per project, stored in the `teammate` aggregate and capped at a few KB.
- The bot gets it at task start (added to the brief, the same way `roomBrief` works today) and can update it with `remember({ note })`.
- It is visible and editable on the bot's Memory tab. There is no hidden memory.

### 5.5 UI pieces

| Piece | Where | New or reused |
|---|---|---|
| Team roster | top of `sidebar/Sidebar.tsx`, above Pinned | New section; reuses `AnimalAvatar`, unread and waiting logic |
| Hover card with the current step | roster rows | New; reads the latest `running` activity |
| Bot page (Chat / Tasks / Memory) | main area | New view; the Chat tab is the existing `ChatView` |
| Result card | in chat and the Tasks tab | New component |
| Team tab | right panel `SidePane: "team"` | New, alongside the huddle tab |
| Teammate settings | `settings/TeammatesSection.tsx` | Extend with role, PR setting and memory |
| Mobile | Home screen roster + "Assign" | Extend `apps/mobile`; add task commands to the remote allowlist |

---

## 6. Rollout in phases

Each phase ships on its own and is useful by itself.

| Phase | What you get | Size |
|---|---|---|
| **1. Live roster** | Teammates stored on the server; roster in the sidebar with moods and the current step; bot page with its Chat tab. | Medium |
| **2. Tasks and result cards** | Ask any bot, and the work becomes a task on its own branch that ends with a result card and a PR button. Team tab. | Large |
| **3. The Lead** | Primary bot with `assign_task` / `task_status` / `ask_person`; auto-huddle for multi-bot work; progress summaries on request. | Medium |
| **4. Memory** | Per-bot, per-project notes, visible and editable. | Small |
| **5. Routines and mobile** | Scheduled or event-started tasks (e.g. "every morning, Owl checks failing tests"); roster and assign from the phone. | Large (needs a new scheduler on the server) |

---

## 7. Guardrails

- **Cost:** a limit on concurrent tasks per teammate and overall (default 3). The Lead's own model can be a cheaper one.
- **Runaway loops:** reuse the huddle loop guards (pause after 8 agent-started turns). The Lead can't assign a task to itself.
- **Permissions:** each teammate keeps its own permission mode. Cross-project work still asks you, as `agentControl` does today.
- **Nothing merges without you:** bots can open PRs, but merging stays a human button.
- **Transparency:** every task links to its full chat, and every memory note is visible.

---

## 8. Calls I made (please check)

1. **The Lead is a teammate with `role: lead`, not a separate kind of thing.** You can swap its animal, model or instructions like any other bot. One Lead per workspace, not per project.
2. **Tasks are the new core object** rather than more huddle post types. Huddles stay the group-chat layer, and tasks link to them.
3. **The "progress" view is a list, not a kanban board,** following Grok Bot's finding that boards add coordination work for the user.
4. **Bots open PRs only when the teammate's setting allows it** (default: show the [Open PR] button and wait for you).
5. **Teammates move from localStorage to the server** with a one-time automatic migration.
6. **Routines are last.** There's no scheduler today, and the other phases don't need one.

## 9. Decisions (2026-11-15)

1. **One Lead for all projects.** Decided.
2. **Bots always wait for your click before opening a PR.** Decided; there is no auto-PR setting.
3. **Roster scope (all teammates everywhere, or only the current project):** still open. The mockups show both options so you can compare them.

---

### Sources

- Reason Machines: https://reasonmachines.com · https://www.ycombinator.com/companies/reason-machines · https://reasonmachines.com/blog/introducing-reason-agent-1-1
- Grok Bot design write-up: https://x.ai/news/designing-grok-bot
- Grok Bot coverage: https://9to5mac.com/2026/08/11/grok-bot-is-an-all-new-iphone-and-mac-app-from-spacexai-and-cursor/ · https://ai-solutions.daviesmeyer.com/en/blog/grok-bot-ki-teammates-xai
