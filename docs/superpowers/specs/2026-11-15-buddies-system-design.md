# Buddies: system design

Date: 2026-11-15 · Status: draft for review (v2, "a team that works for you")
Replaces: `2026-11-15-team-bots-design.md` (same idea, early draft) and `2026-11-13-buddies-design.md` (12 body shapes, never built).
Companion pages: `2026-11-15-buddies-overview.html` (what a buddy is, plain language) and `2026-11-15-buddies-architecture.html` (diagrams; still says "Lead", update with this doc).

---

## 1. Summary

ZLI gets **a team that works for you**.

A **buddy** is a helper you set up once: a name, a color, a title ("Tester"), the agent it runs on (Claude Code, Codex…), its instructions and its permissions. It is the same buddy tomorrow: it keeps **one ongoing chat** with you and remembers past work.

You give a buddy a **job**. It does the job on its own branch, shows its progress, asks you when it's stuck, and finishes with a **result card** you can review, revise or ship. Buddies can **hand work to each other** ("when Builder finishes, Reviewer checks"), and **routines** start jobs by themselves on a schedule or when something happens (CI fails, an issue is labeled).

One buddy is the **Primary buddy**. You talk to it like a chief of staff. It splits big requests into jobs, hands them to the right buddies, answers "how's it going?", and sends you a morning brief.

Everything runs on the user's computer, inside ZLI's existing local runtime, on the user's own agent accounts. Nothing new is paid for and nothing leaves the machine except what the agents already send.

### Where the idea comes from

xAI's write-up on Grok Bot (x.ai/news/designing-grok-bot) argues three things that we adopt:

1. **The bot is the main object, not the chat.** Chats are disposable; a bot has a name, a face, a title and memory, and you come back to the same one.
2. **Work keeps moving without a prompt.** Routines (schedule or event) start the bot; the transcript shows what ran.
3. **One coordinator.** People made a "Chief of Staff" bot so they didn't have to route every task. Capabilities (tools, skills) are shared; context (memory, routines) belongs to each bot.

What we do differently: buddies run locally on the user's machine and agent accounts, they write code on their own branches, and nothing reaches GitHub without a click.

### Decisions so far

| # | Decision | Date |
|---|---|---|
| 1 | One Primary buddy for all projects (was "Lead") | 2026-11-15 |
| 2 | Buddies never open a PR or merge on their own; they always wait for a click | 2026-11-15 |
| 3 | One look for every buddy: the rounded face tile with two eyes, only the color changes (12 colors) | 2026-11-15 |
| 4 | The name is "buddy" everywhere in the UI | 2026-11-15 |
| 5 | Sidebar list keeps a fixed order: Primary pinned on top, the rest where the user drags them. Status never reorders rows | 2026-11-15 |
| 6 | `@Name` gives the buddy a job on its own branch; the result card comes back to your chat | 2026-11-15 |
| 7 | Starter set: Primary + Builder + Tester, created in one click | 2026-11-15 |
| 8 | Default limits: 2 jobs at once per buddy, 6 in total, no money cap unless set | 2026-11-15 |
| 9 | All 12 Grok-style features are in scope (section 7), shipped in phases | 2026-11-15 |
| 10 | Every job is a real chat the user can open, read and type into (4.13) | 2026-11-15 |
| 11 | Buddies can hand work to other buddies themselves, not only the Primary (4.13) | 2026-11-15 |
| 12 | **Auto** orchestration: when the user doesn't choose, ZLI picks the buddy, agent, model, effort, account and how to run the job, and says why (4.14, 6.9) | 2026-11-15 |

---

## 2. Principles (what makes people love it)

1. **A team, not a tool.** You think in people ("ask Tester"), not in chats, branches or worktrees. Those stay under the hood.
2. **One glance tells you everything.** Each row in the list says what that buddy last did, in a sentence. You never open a chat to know if things are fine.
3. **Interruptions are rare and useful.** Buddies come to you for exactly three things: a question, an approval, a finished result. All three land in one "Needs you" place.
4. **Every job ends with something you can act on.** A result card, always, with proof (diff, checks, screenshots) and Review, Try it, Revise, Ship, Undo.
5. **You stay in control of what leaves your machine.** Opening a PR, merging, posting to GitHub and touching another project always take your click.
6. **Nothing is lost and everything can be undone.** Jobs survive restarts; every job runs on its own branch.
7. **Good defaults, settings out of sight.** A new user clicks one button and has a working team. Every setting has a sensible default and lives behind "More".
8. **Rules read like sentences.** Handoffs and routines are written "When ___, ___ does ___", never as a flowchart editor.

---

## 3. The things in the system

Users only meet the first five. The rest are parts of them.

| Thing | What it is | Lives in |
|---|---|---|
| **Buddy** | Name, color, title, agent, model, instructions, permissions, limits, role (`primary` or `buddy`), its ongoing chat, its memory | server: new `buddy` aggregate |
| **Job** (`task` in code) | One piece of work for one buddy: goal, project, branch, status, result | server: new `task` aggregate |
| **Routine** | A standing job: "every weekday 9:00" or "when CI fails on main" → buddy does goal | server: new `routine` aggregate |
| **Handoff** | A rule: "when Builder finishes a job → Reviewer checks it" | part of the buddy (outgoing rules) |
| **Skill** | A saved prompt any buddy can use (`/release-notes`). Today's saved prompts become skills | personal: settings; shared: project `zli.json` (exists) |
| Result | What a job produced: summary, files and lines, checks, screenshots, cost, preview, PR link | part of the job |
| Question | A decision a buddy needs from you, with options | part of the job |
| Memory note | A short fact a buddy keeps per project ("tests run with `pnpm test`") | part of the buddy |
| Huddle | A shared thread when buddies must wait on each other (exists today) | server: `huddle` aggregate (existing) |

Scope rule, from Grok: **tools and skills are shared by all buddies; memory, routines and handoffs belong to one buddy.** A Tester's memory never leaks into the Docs buddy.

---

## 4. What the user sees

### 4.1 The buddies list (top of the sidebar)

```
Needs you · 2                                    ›   ← one strip, opens the queue (4.3)
Buddies
 ■ Primary                                 9:02
   Morning brief: 3 done, 1 waiting on you
 ■ Builder · Building                      now
   Editing checkout.ts · +14 −3
 ■ Tester  · Testing                     ● 2m      ← amber dot: needs you
   Asks: retry the call, or mock the clock?
 ■ Reviewer · Reviewing                   12m
   Left 3 notes on Builder's login fix
 ■ Docs    · Docs                    Yesterday
   Release notes for 2.4 drafted
 + New buddy
```

- **Fixed order.** Primary is pinned on top; the others stay where the user drags them (new buddies go to the bottom). Status never moves a row. A buddy that needs you gets an amber dot and a light amber row tint, in place.
- **Each row** is the face tile in its mood, the name, the title, the time of the last update, and **the buddy's last line written as a sentence** (from the job's live step, its last message, or its last result). This is what makes the list read like a team update.
- **Project hint:** when a buddy works in a project other than the open one, the line starts with the project name ("api · Running pnpm test").
- **Hover** shows the last few steps, the branch and how long the job has run. **Click** opens the buddy's chat. **Right-click:** Give a job, Pause, Stop job, Routines, Settings.
- **Collapsed sidebar:** just the column of faces with their dots.

### 4.2 Giving a job: five ways in, one result

| Where | How | Why it's easy |
|---|---|---|
| Any chat | `@Tester fix the flaky checkout test` | No new screen. The result card comes back to this chat. |
| The buddy's own chat | just type the job | Talking to a buddy is giving it work |
| Command palette (Mod+K) | type `@Tester …` or "Give a job…" | Works from anywhere |
| From context | failing check → "Fix with a buddy"; PR comments → "Address with a buddy"; file → "Write tests for this" | The job writes itself from what you're looking at |
| The Primary buddy | "Fix checkout and update the README" | It picks the buddies and splits the work |

Typing a message in a buddy's chat is a job when it asks for change ("fix…", "add…"), and a normal reply when it is a question ("why did you…?"). The buddy decides; a job card appears only when it starts a job. The user never has to choose.

The **job box** (palette and context) opens filled in: buddy (suggested from the goal: tests → Tester), goal, project, "starts from" branch (default: current). Enter starts it.

### 4.3 Needs you

One strip above the list with a count. Clicking it opens a queue that walks through every waiting item, oldest first:

- **Questions** (buttons plus a free-text field), **approvals** (the existing request cards), **budget** prompts, **stuck** buddies, and **results ready to review**.
- Each item has its answer buttons right there. Answering moves to the next one. "Later" skips.
- The same items show in the buddy's chat, the app badge, mobile push and the Primary buddy's brief. Answering in one place clears it everywhere.

### 4.4 The buddy's chat (one per buddy, ongoing)

The buddy is the conversation. Click a buddy and you are back in the same chat as yesterday.

- **Jobs are cards inside the chat.** Each card is collapsed to one line once done; clicking it opens the job's own chat (4.13).
- Every job gets its own worktree, branch and chat, so jobs never mix and two jobs can run at once. The buddy chat is a timeline of those jobs plus your direct messages to the buddy.
- **Routine runs and handoffs** appear in the same timeline: "9:00 · Routine: run e2e suite → 212 passed".
- **Header:** face (44px), name, title, status, and three tabs: **Chat**, **Routines**, **Profile**.
- **Profile tab:** jobs done this week, success rate (ready vs failed), average time, cost this week, memory notes (edit, delete), handoff rules, settings (agent, model, permissions, instructions, limits, budget). Export / import buttons live here.

### 4.5 The result card

```
┌ Tester · Fix the flaky checkout test ─────────── Ready ┐
│ Mocked the clock in checkout.test.ts; the payment      │
│ timeout is now tested at 1.9 s and 2.1 s.              │
│ 2 files · +31 −9 · checks passed · 6 min · $0.42       │
│ [screenshot] [screenshot]          Reviewer: looks good │
│ [Review changes] [Try it] [Revise…] [Open PR] [⋯]      │
└────────────────────────────────────────────────────────┘
⋯ = Ask another buddy to review · Undo job · Copy branch · Open job transcript
```

- **Review changes** opens the existing Changes panel on the job's branch.
- **Try it** starts the project's dev server on the job's branch (existing DevServer support) and opens it in the Browser panel.
- **Screenshots:** if the job touched UI, the buddy opened the page in ZLI's browser panel (existing `browser_*` tools), clicked through it, and attached screenshots. Click to enlarge.
- **Handoff notes:** if a handoff rule sent the result to a reviewer, the reviewer's verdict shows on the card ("looks good" or "3 notes").
- **Revise…** takes your note. The same buddy continues on the same branch, and the card updates ("Revision 2").
- **Open PR** pushes and opens the PR (existing `PullRequestService`). This is the only way a job reaches GitHub.
- **Undo job** deletes the branch and worktree after one confirmation.

### 4.6 The Primary buddy

- Pinned on top. One chat that works across all projects.
- **Plans:** big requests become a short plan ("2 jobs: Tester → test, Docs → README"), approved with Enter. Small requests go straight out.
- **Ask anything about progress:** "what's everyone doing?", "how far is the login work?", "what did Tester do yesterday?". It answers from real job state (`task_status`, results, routine runs), never from guesses, and links the cards.
- **Morning brief** (a built-in routine, on by default, 9:00 on weekdays): what finished, what's waiting on you, what failed, what routines found. One message, not a feed. The same brief posts when you come back after more than 4 hours away.
- **Huddles:** when jobs depend on each other (API first, then the page), it opens a huddle and runs it.

### 4.7 Handoffs (buddies passing work along)

Set in a buddy's Profile, written as a sentence:

```
When Builder finishes a job  →  Reviewer  [checks it ▾]      in [any project ▾]
When Reviewer leaves notes   →  Builder   [fixes them ▾]     at most [2] rounds
When Tester finds a bug      →  Builder   [fixes it ▾]
```

- Actions: **checks it** (read-only review, notes attach to the card), **fixes them / fixes it** (a revision on the same branch), **writes tests for it**, **updates docs for it**, or a custom goal.
- **Round limit** (default 2) stops two buddies from bouncing a job forever; after that the card goes to Needs you.
- Handoffs never open a PR. The chain ends at a result card that waits for your click.
- Starter rule, offered in the starter set: "When Builder finishes → Tester checks it."

### 4.8 Routines (work that starts itself)

Set from a buddy's Routines tab, or by telling the Primary buddy ("every Friday, have Docs draft release notes"). Each routine is a sentence:

| Trigger | Example |
|---|---|
| Schedule | Every weekday 9:00 · Tester runs the e2e suite and reports failures |
| Schedule | Every Friday 16:00 · Docs drafts release notes from this week's merged PRs |
| CI fails | When checks fail on `main` · Builder brings back a fix to approve |
| PR review requested | When I'm asked to review a PR · Reviewer leaves draft notes for me |
| Issue labeled | When an issue gets `bug` · Bug triage reproduces it and writes up the cause |
| Dependency | Every Monday · Builder checks for outdated packages and proposes safe updates |

- A run is a normal job with `origin: routine`. It appears in the buddy's chat and as a result card.
- **Quiet when nothing happened:** a routine that finds nothing posts one line ("e2e: 212 passed") and does not notify.
- Each routine has a **budget per run** (default $1) and can be paused with one switch.
- Event triggers poll through the existing GitHub access (`gh`, the PR status polling); no webhooks, nothing exposed to the internet.

### 4.9 Keep working when the window is closed

- New setting, on by default once a routine exists: **"Keep buddies working when ZLI is closed."** Closing the window hides it to the tray (Windows, Linux) or the menu bar (macOS) instead of quitting. The tray icon shows a dot when something needs you; its menu has Open ZLI, Pause all, Quit.
- **Phone (ZLI Remote):** Needs you items push to the phone; answer, approve, revise or open a PR from there.
- **Honest limit:** buddies run on your computer. When it sleeps or is off, routines wait and run once when it wakes ("missed 9:00 run, running now"). We say this in the routine editor.

### 4.10 Skills (shared saved prompts)

- Today's saved prompts (personal, and shared through the project's `zli.json`) become **skills**. Nothing to migrate: same storage, new name in the UI.
- Any buddy can use a skill: `@Docs /release-notes`, or in a routine goal. A buddy's brief lists the skill names it may use, and the full text is sent when used.
- Starter skills: `/write-tests`, `/review`, `/release-notes`, `/explain`, `/security-check`.

### 4.11 Export and import a buddy

- Profile → **Export** saves a `.buddy.json` file: name, color, title, agent, model, instructions, permissions, limits, routines, handoff rules, and (if ticked) memory notes. No tokens, no chat history.
- **Import** from the New buddy menu, or drag the file onto ZLI. Missing agents fall back to the default one with a note.
- Lets a user share a good Tester with a teammate or move their team to a new computer.

### 4.12 Stop everything

"Pause all buddies" in the command palette, the list menu and the tray. Running turns finish their current step and stop; queued jobs and routines wait. One click resumes.

### 4.13 Job chats: see it, join it

When the Primary (or you, or another buddy) hands a job to a buddy, the buddy **opens a new chat for it**. That chat is a normal ZLI chat:

```
web                                         ← project in the sidebar
 ■ Fix the flaky checkout test   Tester · working
 ■ Login rate limiting           Builder · ready
 ■ Update README env vars        Docs · needs you
   My own chat about pricing
```

- It shows in the project's chat list with the buddy's face, so job chats sit next to your own chats.
- **Open it and you see everything:** the brief, every step, the diff as it grows, questions.
- **Type in it to talk to the buddy directly:** "use the existing mock helper", "stop, try a different approach". Your message goes in as the buddy's next turn. Stop, Revise and Open PR are in the header.
- The same job is reachable from three places, all the same chat: the buddy's timeline, the result card in the chat where the job was given, and the project's chat list.
- Job chats archive with the existing "Archive chats when their PR merges" setting.

**Buddies hand off to buddies.** Not only the Primary: any buddy can pass work along with the `hand_off` tool. Builder, halfway through a feature, can ask Docs to write the docs for it; Tester, after finding a bug outside its job, can hand it to Builder. The new job shows "from Builder" and its result card goes back to the job that asked. Limits: a handoff chain is at most 3 deep, a buddy can't hand off to itself, and every handed-off job counts toward the normal job limits.

### 4.14 Auto: ZLI picks the right setup for each job

Users shouldn't need to know which model is good at what. When they don't choose, **Auto** picks everything a job needs:

| ZLI decides | From | Example |
|---|---|---|
| **Which buddy** | job kind vs titles and track records | "write tests" → Tester |
| **Which agent** | installed and signed-in agents (discovery) | Claude Code, Codex, Gemini… |
| **Which model and effort** | job kind, size, risk, track record | small docs fix → fast model, low effort; 14-file refactor → strongest model, high effort |
| **Which account** | plan limits per login (5-hour and weekly windows) | Claude is at 88% of its 5-hour limit → use Codex, or the second Claude login |
| **Permission level** | job kind and the buddy's ceiling | review → read-only; tests → supervised |
| **How to run it** | size and risk | one job; split into parallel jobs; a huddle; or best of 2 for risky changes |
| **When to step up** | progress during the job | stuck or failed on a cheaper model → retry once on a stronger one |

**It always says why, in one line on the job card:**

```
Tester · Codex gpt-5.4 · high   — big refactor (14 files); Claude near its 5-hour limit   [Change]
```

Click **Change** to pick something else for this job. ZLI remembers overrides as a preference ("you usually pick Claude for UI work"), never as a hard rule.

**Three levels of control, per buddy:**
- **Auto** (default): ZLI picks the agent, model and effort for each job.
- **Prefer:** you set the agent (for example "always Claude Code"); ZLI still picks model and effort.
- **Locked:** exact agent, model and effort; ZLI never changes them (it still warns when a limit is close).

**One global slider** in Settings › Buddies: **Save money · Balanced · Best quality** (default Balanced). It moves every Auto choice up or down a tier.

**What makes it pick well** (details in 6.9):
1. **It understands the job first:** kind (bug fix, feature, refactor, tests, docs, UI, review, question), size (how many files are likely touched, found by searching the repo), and risk (auth, payments, migrations, many files, no tests).
2. **It starts from a sensible table** that ships with ZLI (which model tiers suit which kind of job) and can be updated with ZLI releases.
3. **It learns from your own results:** for each model and job kind it tracks how often the result was Ready without failing, how many revisions it needed, whether it was undone, whether the PR merged, plus cost and time. Over time your track record outweighs the starting table.
4. **It respects headroom:** it avoids a login near its plan limit and spreads work across agents and accounts.
5. **It adapts mid-job:** stuck or failed → one retry on a stronger model; an agent hits its rate limit mid-job → the job continues on another agent on the same branch, with a summary of the work so far.
6. **It stays within budget:** when the job or daily budget is tight, it picks the cheaper option that still fits the job.

The Primary buddy uses Auto when it plans, and its plan card shows each job's pick with the reason, so you can change one before approving.

### 4.16 Buddies get smarter every day

Three ways a buddy improves, all local and all visible:

1. **Lessons from each job.** When a job closes, the buddy looks back at what happened: your revision notes, reviewer notes, things you typed into its job chat, an undo, a failed check. It turns repeats into a short lesson ("in web, always run `pnpm typecheck` before task_done"; "this user wants small PRs").
2. **Daily look-back.** Once a day (after the last job, or at the morning brief), each buddy reviews the day and proposes at most 3 lessons. The morning brief lists them: **Keep · Edit · Skip**. Kept lessons become memory notes (per project) or a line in the buddy's instructions (for every project). Nothing changes without your click, so there is no hidden drift.
3. **Auto's track record** (4.14) updates after every job, so model and buddy picks improve on their own without asking.

The buddy's Profile shows a **Learned** list with the date and the job each lesson came from, and the stats over time (success rate, revisions per job) so you can see it getting better. Lessons that stop helping (the same mistake happens anyway) are flagged for removal in the next look-back. Memory stays capped (40 notes, 4 KB per project), so the buddy also proposes merging or dropping old notes.

Architecture: `task.closed` → `TaskReactor` queues a lesson pass on the buddy's model with the job's revisions, review notes, user messages and outcome → `buddy.memory.propose {source:{taskId}}`. The daily look-back is a built-in routine per buddy (`builtin: "daily_lookback"`, quiet, budget $0.20) that groups proposals. Phase 4, with memory with consent.

### 4.15 First run

A welcome card in the empty buddies list:

> **Meet your team.** Primary plans and keeps you posted, Builder writes code, Tester checks it.
> [Create my team]   [Start from scratch]

One click creates the three buddies, the morning brief, the handoff "When Builder finishes → Tester checks it", and the starter skills. Then the composer suggests a first job: "@Builder …".

---

## 5. Workflows, step by step

Each step names who acts and what the system does underneath. "→" means a command dispatched to the engine.

### W1 · Give one buddy a job

| # | You see | System |
|---|---|---|
| 1 | Type `@Tester fix the flaky checkout test` in a chat, Enter | web → `task.assign {taskId, buddyId, projectId, goal, origin:{chat threadId}, baseRef}` |
| 2 | Job card under your message: Tester · Queued | decider checks buddy, limits, budget → `task.assigned`. If Tester is busy, it stays Queued |
| 3 | Card turns Preparing | `TaskReactor` → `worktree.create {branch: tester/checkout-flake, baseRef}` |
| 4 | Tester's face starts working; its row says "Reading checkout.test.ts" | `TaskReactor` → `thread.start {…, startedBy: task}` with the job brief (6.4) → `task.started` |
| 5 | The row's line updates | existing `thread.activity.updated`; the web shows the latest step |
| 6 | Card turns Ready with the result, in your chat and in Tester's chat | `task_done {summary}` → `task.finished`; `TaskReactor` collects stats → `task.result.recorded`; notify if you're elsewhere |

No `task_done` at the end of a turn: the reactor nudges once; idle again → Ready with "No summary given" and the diff as it stands.

### W2 · Ask the Primary buddy for something bigger

| # | You see | System |
|---|---|---|
| 1 | "Fix checkout and update the README" | normal turn on the Primary thread |
| 2 | A plan card: 2 jobs. Enter approves, or edit a line | `list_buddies`, then `propose_plan` |
| 3 | Two job cards, both Working | one `task.assign` per line, `origin: {primary, planId}` |
| 4 | Primary stays quiet | woken only by `task.finished / question.asked / failed` for its jobs |
| 5 | "Both ready" with both cards | Primary summarizes |

### W3 · A buddy needs you

| Kind | Trigger | What you get | After you answer |
|---|---|---|---|
| Question | `ask_person {question, options[]}` | amber card with buttons + free text | `task.question.answered` → the answer becomes the buddy's next message |
| Approval | a command outside the permission level | existing request card | existing `thread.request.resolved` |
| Budget | job or routine run hits its cap | "Tester used $2.00. Allow $2 more?" | `task.budget.raised`, or Ready with what it has |
| Stuck | 3 turns with no file changes and no tool success | "Tester seems stuck. Look, revise or stop?" | revise or cancel |

All four set the job to **Needs you** and go into the Needs you queue (4.3).

### W4 · Review, revise, ship

1. **Review changes** opens the diff. Nothing changes state.
2. **Revise…** → `task.revise {note}`: same thread, same branch. Status back to Working, "Revision 2".
3. **Ask another buddy to review** → a `kind: review` job with `parentTaskId`, read-only, same branch; notes attach to the card.
4. **Open PR** → `task.ship` → push + `pr create` via `PullRequestService`, job summary as PR body → `task.shipped {prUrl}`.
5. PR merges or closes (existing PR polling) → job closes; its card collapses in the buddy chat.

### W5 · Handoff chain

| # | You see | System |
|---|---|---|
| 1 | Builder's card turns Ready | `task.resultRecorded` for Builder's job |
| 2 | The card shows "Tester is checking…" | `TaskReactor` matches the rule "Builder finishes → Tester checks it" → `task.assign {kind: review, parentTaskId, origin:{handoff, ruleId}, round: 1}` |
| 3 | Tester leaves 2 notes; the card shows them | review job finishes → `task.reviewAttached {parentTaskId, verdict, notes}` |
| 4 | Card shows "Builder is fixing notes (round 1 of 2)" | rule "Reviewer leaves notes → Builder fixes them" → `task.revise` on the parent with the notes |
| 5 | Card turns Ready, "Tester: looks good" | second review passes; chain stops |
| 6 | You click Open PR | as W4 |

If the round limit is reached with notes still open, the card goes to Needs you: "Builder and Tester disagree after 2 rounds. Take a look?"

### W6 · A routine fires

| # | You see | System |
|---|---|---|
| 1 | Nothing (it's 9:00 and you're asleep) | `RoutineReactor` tick finds a due routine → `routine.fire {routineId, at}` |
| 2 | — | decider checks paused, budget, buddy → `routine.fired` → `task.assign {origin:{routine, routineId}}` |
| 3 | Tester's chat: "9:00 · Routine: e2e suite" job card | normal job (W1 steps 3–6) |
| 4a | Nothing failed: one quiet line "e2e: 212 passed" | result has `quiet: true`; no notification |
| 4b | Something failed: result card + Needs you push + line in the morning brief | normal notify |

Event routines (CI fails, review requested, issue labeled) are the same, with the trigger coming from the GitHub poll instead of the clock. Each trigger event is fired once (`routine:<id>:<eventKey>` commandId), so a restart never runs it twice. Missed schedule runs while the computer slept run once on wake.

### W7 · Several buddies on one goal (huddle)

1. The Primary decides the jobs depend on each other and opens a huddle (existing `huddle.create`, `huddle.lead`).
2. Each job carries `huddleId`; buddies post `done` and `blocked` there with the existing huddle tools.
3. Your messages are plain text; the Primary turns answers into decisions (`huddle.decide`).
4. Loop guard unchanged: 8 buddy-to-buddy turns, then it pauses for you.
5. Closes when every job in it is Ready or Shipped.

### W8 · Check progress by asking

| # | You see | System |
|---|---|---|
| 1 | "What's everyone doing?" to Primary | normal turn |
| 2 | A short answer per buddy, with links to cards | Primary calls `task_status()` and `routine_runs({since})`; answers only from what they return |
| 3 | "Tell Tester to also cover Safari" | Primary calls `task_revise {taskId, note}` (asks you first if the job is in another project and settings require it) |

### W9 · From what you're looking at

- **Failing check:** "Fix with a buddy" → goal from the check log (`PullRequestService.checkLog`), starts from the PR's branch.
- **PR review comments:** "Address with a buddy" → one job with all open comments; replies are drafted, not posted.
- **A file:** right-click → skills that fit ("Write tests for this", "Explain this").

### W10 · Things go wrong

| Case | What happens | What you see |
|---|---|---|
| App restarts mid-job | `TaskReactor` replays and re-attaches; dead threads → Stopped | Stopped · Resume |
| Agent crashes | `task.failed {reason}` | red dot, reason, Retry |
| Worktree setup fails | existing worktree failure states | existing fixes |
| Two jobs change the same files | overlap check on Ready | "Overlaps with Docs on README.md" on both cards |
| Buddy loops | stuck detection (W3) | Needs you |
| Handoff ping-pong | round limit (4.7) | Needs you |
| Routine fails 3 runs in a row | routine auto-pauses | "Paused after 3 failures" in the buddy's Routines tab and the brief |
| Disk or git trouble | checkpoints skip ignored and huge files (Phase 0) | none |

---

## 6. Architecture

### 6.1 Where each piece lives (existing packages)

```
apps/web (React)                apps/desktop (Electron main)           apps/server (local runtime)
 buddies/BuddyFace               agent-tool/mcp.ts  ◄── agents call     orchestration/
 buddies/BuddiesList              + buddy tools (6.3)   `zli mcp`        buddyDecider.ts      (new)
 buddies/NeedsYouQueue                │ HTTP 127.0.0.1 + token           taskDecider.ts       (new)
 buddies/BuddyChat (timeline)         ▼                                  routineDecider.ts    (new)
 buddies/JobBox, ResultCard      agents/AgentControlActions.ts          projector.ts         (+ buddy, task, routine)
 buddies/HandoffEditor            + buddy actions                        tasks/TaskReactor.ts       (new)
 buddies/RoutineEditor           browser-tool/ (existing browser_*)      tasks/taskStats.ts         (new)
 buddies/Profile, Export         tray/TrayController.ts (new)            routines/RoutineReactor.ts (new)
 chat/ChatView (@mention → job)       │ RuntimeClient (WebSocket)        routines/githubTriggers.ts (new)
 prompts/ (saved prompts = skills)    ▼                                  huddles/HuddleReactor.ts   (existing)
        │ window.zli (IPC) ──────► runtime dispatch ────────────────►   checkpoints/TurnCheckpoints.ts (fix)
        ▲                                                               db: SQLite events + projection
        └──── projection events ◄─────────────────────────────────────
packages/contracts: buddies.ts, tasks.ts, routines.ts
packages/remote-protocol: PHONE_COMMANDS += task.assign, task.question.answer, task.revise, task.ship, task.cancel, routine.setPaused
apps/mobile: Buddies screen, Needs you queue, job card
```

Nothing new crosses a process boundary except the tray, which lives in Electron main. Buddies use the same paths as chats, worktrees and huddles today.

### 6.2 Data (contracts)

```ts
// packages/contracts/src/buddies.ts
type BuddyColor = "sky"|"indigo"|"orchid"|"rose"|"tomato"|"tangerine"|"butter"|"lime"|"jade"|"clay"|"paper"|"slate";
type Buddy = {
  id: string; name: string; color: BuddyColor; title?: string;   // "Tester"
  role: "primary" | "buddy"; order: number;                       // fixed list order, set by drag
  engine: { mode: "auto" }                                        // ZLI picks agent, model, effort
        | { mode: "prefer"; provider: ProviderKind }              // ZLI picks model, effort
        | { mode: "locked"; provider: ProviderKind; model: string; effort?: string };
  instructions?: string; permissionMode: PermissionMode;          // permission = ceiling; Auto may go lower
  limits: { maxActiveJobs: number /* 2 */; jobBudgetUsd?: number; dailyBudgetUsd?: number };
  handoffs: HandoffRule[];
  memory: Record<ProjectId, MemoryNote[]>;   // ≤ 40 notes, ≤ 4 KB per project
  pendingMemory: MemoryNote[];               // proposed by the buddy, waiting for you
  lastLine?: { text: string; at: string; taskId?: string };  // projected, drives the list row
  archived: boolean; createdAt: string;
};
type HandoffRule = {
  id: string; when: "finished" | "notes" | "bug_found"; to: string /* buddyId */;
  action: "check" | "fix" | "tests" | "docs" | { goal: string };
  projects: "any" | ProjectId[]; maxRounds: number /* 2 */; enabled: boolean;
};

// packages/contracts/src/tasks.ts
type TaskStatus = "queued"|"preparing"|"working"|"needs_you"|"ready"|"shipped"|"closed"|"failed"|"stopped"|"cancelled";
type Task = {
  id: string; buddyId: string; projectId: string; kind: "job" | "review";
  goal: string; skill?: string;
  origin: { kind: "chat"|"buddy_chat"|"primary"|"palette"|"context"|"huddle"|"routine"|"handoff";
            threadId?: string; planId?: string; routineId?: string; ruleId?: string };
  parentTaskId?: string; round?: number; huddleId?: string; baseRef: string;
  threadId?: string; worktreeId?: string; branch?: string;
  pick?: EnginePick; picks: EnginePick[];   // current setup + history (step-ups, rate-limit switches)
  handoffDepth: number;                     // 0 for jobs you gave; ≤ 3
  status: TaskStatus; needs?: { kind: "question"|"approval"|"budget"|"stuck"|"handoff_limit"; questionId?: string };
  questions: Question[]; revisions: number;
  reviews: { taskId: string; buddyId: string; verdict: "ok" | "notes"; notes: string[] }[];
  result?: { summary: string; files: number; insertions: number; deletions: number;
             checks: "passed"|"failed"|"none"; screenshots: string[]; costUsd?: number; durationMs: number;
             overlaps: { taskId: string; paths: string[] }[]; quiet?: boolean; prUrl?: string };
  createdAt: string; updatedAt: string;
};

// packages/contracts/src/routines.ts
type Routine = {
  id: string; buddyId: string; projectId: string | null; goal: string; skill?: string;
  trigger: { kind: "schedule"; cron: string; tz: string }
         | { kind: "ci_failed"; branch: string }
         | { kind: "review_requested" }
         | { kind: "issue_labeled"; label: string };
  budgetUsd: number /* 1 */; paused: boolean; failuresInRow: number;
  lastRunAt?: string; nextRunAt?: string; builtin?: "morning_brief";
};
```

Screenshots are files under `<userData>/buddies/shots/<taskId>/`, deleted when the job closes plus 30 days.

### 6.3 Commands, events and agent tools

| Command (dispatched by) | Event(s) | Notes |
|---|---|---|
| `buddy.create / update / archive / setPrimary / reorder` (web) | `buddy.created / updated / archived / primaryChanged / reordered` | exactly one Primary |
| `buddy.handoff.set / remove` (web, Primary) | `buddy.handoffSet / Removed` | |
| `buddy.memory.propose` (agent) / `accept / remove` (web) | `buddy.memory.*` | |
| `buddy.import` (web) | `buddy.created` + `routine.created`… | from `.buddy.json`, validated by schema |
| `task.assign` (web, Primary, routine, handoff) | `task.assigned` | decider enforces limits |
| `task.start` (TaskReactor) | `task.started` | thread, worktree, branch |
| `task.status.set` (TaskReactor) | `task.statusChanged` | derived from thread status and requests |
| `task.question.ask` (agent) / `answer` (web, phone) | `task.question.asked / answered` | |
| `task.finish` (agent `task_done`) | `task.finished` | |
| `task.result.record` (TaskReactor) | `task.resultRecorded` | stats, cost, overlaps, screenshots |
| `task.review.attach` (TaskReactor) | `task.reviewAttached` | from a finished review job |
| `task.revise / ship / cancel / retry / resume / undo` (web, Primary, handoff) | matching events | |
| `routine.create / update / remove / setPaused` (web, Primary) | `routine.*` | |
| `routine.fire` (RoutineReactor) | `routine.fired` → `task.assign` | commandId `routine:<id>:<slotOrEventKey>` |
| `buddies.pauseAll / resumeAll` (web, tray, phone) | `buddies.paused / resumed` | also pauses routines |

**New MCP tools** in `agent-tool/mcp.ts`, through `AgentControlActions`, caller identified by worktree:

| Tool | For | Does |
|---|---|---|
| `task_done({summary, screenshots?})` | every buddy | finish the job; screenshots are paths from `browser_screenshot` |
| `ask_person({question, options?})` | every buddy | raise a question |
| `remember({note})` | every buddy | propose a memory note |
| `review_verdict({verdict, notes[]})` | review jobs | report ok or notes |
| `list_buddies()` | Primary | buddies with title, status, current jobs |
| `propose_plan({jobs})` | Primary | plan card, returns approved jobs |
| `assign_task({buddy, project, goal, baseRef?})` | Primary | start a job |
| `task_status({taskId?})` / `routine_runs({since})` | Primary | progress answers |
| `task_revise({taskId, note})` | Primary | steer a running or ready job |
| `set_routine({buddy, trigger, goal})` | Primary | create a routine from a sentence; shows a confirm card |
| `hand_off({buddy?, goal, project?})` | every buddy | start a job for another buddy (Auto picks the buddy when omitted); its result card returns to the caller's job; depth ≤ 3 |

The existing `browser_*` tools are already exposed to agents; the job brief tells buddies to use them for UI changes. All new tools obey the existing agent-control settings (off / read / full, project / all).

### 6.4 The job brief

```
You are Tester, a buddy in ZLI. Title: Tester.
Job: Fix the flaky checkout test.
Project: web · branch tester/checkout-flake (from main) · your own worktree.
Your instructions: <buddy instructions>
What you know about this project: <accepted memory notes>
Skills you can use: /write-tests, /review (full text sent when used)
If you change UI, open it with the browser tools and attach screenshots to task_done.
When you're done, call task_done with a 2–3 sentence summary.
If you need a decision, call ask_person with options. Don't guess on product choices.
```

### 6.5 TaskReactor

Subscribes like `HuddleReactor`:

- **`task.assigned`:** under the limit → create worktree, start thread, `task.started`. Otherwise queue (oldest first).
- **Thread events for a job thread:** `working` → working; pending request → needs_you; `failed` → failed; idle without `task_done` → nudge once, then ready.
- **`task.finished`:** collect diff stats (`GitChangesService`), checks, cost (usage projection), screenshots, overlaps → `task.result.record`. Notify unless `quiet`. Post the card into the origin chat and the buddy chat. Wake the Primary if it assigned the job.
- **Handoffs:** after `task.resultRecorded`, match the buddy's rules → `task.assign` (review) or `task.revise`, respecting `maxRounds`.
- **`task.revise` / `task.ship`:** queue the note; push and create the PR.
- **`lastLine`:** on step, message and result events, project a one-sentence line for the buddy's row.
- **Start-up:** re-attach to open jobs or mark them stopped.
- **Idempotency:** deterministic commandIds (`task:<id>:start`, `task:<id>:handoff:<ruleId>:<round>`).

### 6.6 RoutineReactor

- A 30-second tick computes due schedule routines from `nextRunAt` (cron parsed with a small dependency, e.g. `cron-parser`).
- `githubTriggers.ts` polls through `gh` every 2 minutes, only for projects that have event routines: failed checks on the branch, review requests for the user, newly labeled issues. Each event has a stable key (`check:<sha>:<name>`, `issue:<n>:<label>`).
- Fires `routine.fire` with a deterministic commandId, so restarts and overlapping ticks fire once.
- After 3 failed runs in a row it dispatches `routine.setPaused`.
- On wake from sleep, missed schedule slots collapse into one run.

### 6.7 Tray and background running (Electron main)

- `TrayController` creates the tray icon when "Keep buddies working when ZLI is closed" is on. `electronWindow.on("close")` hides instead of quitting; `window-all-closed` no longer quits in that mode (today `main.ts:918` always quits).
- Icon dot mirrors the Needs you count (same source as the app badge). Menu: Open ZLI, Needs you (n), Pause all, Quit.
- The local runtime keeps running as it does while the window is open; nothing new runs in the background.

### 6.8 Where the Primary runs

In a small workspace ZLI owns (`<userData>/primary`), read-only, with the Primary tools reaching every project through agent control. It never edits files; it plans, assigns, answers and summarizes, so it can run on a smaller model.

### 6.9 The orchestrator (Auto)

A new server module, `orchestration/autopick/`, with no side effects of its own: given a job, it returns a pick and a reason. `TaskReactor` calls it before `worktree.create` (and again on step-up or rate-limit switch); the Primary calls it through `propose_plan`.

```ts
// packages/contracts/src/autopick.ts
type JobProfile = {
  kind: "bugfix"|"feature"|"refactor"|"tests"|"docs"|"ui"|"review"|"question"|"chore";
  size: "s"|"m"|"l";        // likely files touched: s ≤ 2, m ≤ 8, l > 8
  risk: "low"|"high";       // auth, payments, migrations, CI config, > 8 files, no tests nearby
  needsBrowser: boolean;
};
type EnginePick = {
  buddyId: string; provider: ProviderKind; accountId: string; model: string; effort?: string;
  permissionMode: PermissionMode; run: "single" | "split" | "huddle" | "best_of_2";
  reason: string;           // one line shown on the card
  source: "auto" | "prefer" | "locked" | "user_override";
  at: string;
};
```

**Pipeline** (each step a pure function, unit-tested with fixtures):

1. **Profile** the job. A rules pass reads the goal, skill and origin (a failing check is a `bugfix`; `/write-tests` is `tests`; review jobs are `review`) and a quick `git grep` for names in the goal estimates size. Only when rules can't tell does it ask the Primary's model for a one-line classification (cheap, cached per goal hash).
2. **Candidates:** every installed and signed-in agent (`discoverCliProviders`) × its models (`readModels`) × logins, filtered by the buddy's engine mode and the user's provider settings.
3. **Score** each candidate, 0–1:
   - `fit`: the starting table (`autopick/table.ts`, shipped with ZLI) gives each model tier a score per job kind and size.
   - `record`: local track record for this model × job kind, blended with `fit` by sample size (`n / (n + 5)`), so 5 jobs give it half the weight.
   - `headroom`: from `PlanLimits` readings; a login above 80% of any window scores near 0, and above 95% is excluded.
   - `cost` and `speed`: estimated from past jobs of this kind; weighed by the global slider (Save money · Balanced · Best quality) and the remaining budget.
   - `preference`: small boost for what the user picked by hand for this job kind before.
4. **Choose** the top score. Ties go to the agent the buddy used last, so buddies feel consistent. `run` is `split` when the Primary's plan has independent parts, `huddle` when they depend on each other, `best_of_2` only for `risk: high` with "Try two ways on risky jobs" on (off by default, uses the existing Best of N).
5. **Explain:** the reason names the top one or two factors ("big refactor (14 files); Claude near its 5-hour limit").

**Track record** (`autopick_outcomes` projection, built from task events, local only):

| Signal | Counts as |
|---|---|
| Ready without failing | +1 |
| Each revision needed | −0.2 |
| Undo job | −1 |
| PR merged | +0.5 |
| Failed, or stepped up to another model | −1 for the first model |
| Cost, duration | stored, used for the cost and speed scores |

**During the job** (`TaskReactor`):
- **Step up:** on `stuck` or `failed`, if the pick was `auto` and a stronger tier is available, restart once on it, on the same branch, with a short brief of what was tried. The card shows "Stepped up to Claude Opus · was stuck on Sonnet".
- **Rate limit:** when the agent reports a usage limit, the job continues on the next best candidate on the same branch. Card: "Switched to Codex · Claude hit its 5-hour limit".
- Both are logged in `task.picks` and dispatch `task.engine.changed`. Neither happens for `locked` buddies; they go to Needs you instead.

**Permission:** Auto never goes above the buddy's permission level; it may go lower (review and question jobs run read-only).

**Updating the table:** `table.ts` ships with ZLI, so new models get sensible starting scores in releases. Models the table doesn't know start at their provider's default tier and learn from the track record.

### 6.10 Migration

On first launch, one `buddy.create` per saved teammate from localStorage, animal → color:
fox → tangerine, owl → paper, otter → jade, cat → sky, panda → slate, penguin → indigo, bear → clay, rabbit → rose, frog → lime, chick → butter.
`settings.teammates` is then removed. If no teammates existed, the welcome card (4.15) shows. Otherwise the first teammate becomes Primary unless the user picks another. `AnimalAvatar.tsx` and the animal SVGs are deleted. Saved prompts stay where they are and show as skills.

---

## 7. Features

| # | Feature | What it gives the user | Phase |
|---|---|---|---|
| 1 | **Rows that say what each buddy did** | The list reads like a team update | 1 |
| 2 | **One ongoing chat per buddy** | Come back to the same Tester; it remembers | 2 |
| 3 | **Titles + templates** | Builder, Tester, Reviewer, Docs, Release, Bug triage with good instructions | 1 |
| 4 | **Routines** | Morning tests, CI-fail fixes, Friday release notes, without asking | 4 |
| 5 | **Handoffs** | Builder → Tester → Builder, no dispatching by you | 3 |
| 6 | **Keep working when closed + phone** | Routines run from the tray; answer from your phone | 4 |
| 7 | **Ask the Primary about progress** | "What's everyone doing?" answered from real state | 3 |
| 8 | **Needs you queue** | Every question and approval in one place, answered in a row | 2 |
| 9 | **Buddy profile + stats** | Jobs done, success rate, cost, memory | 3 |
| 10 | **Screenshots from the browser panel** | Proof on the card for UI changes | 2 |
| 11 | **Skills** | Saved prompts any buddy can use | 2 |
| 12 | **Export / import a buddy** | Share a good buddy; move your team | 5 |
| 13 | **Job chats you can join** | Every handed-off job is a chat you can open and type into | 2 |
| 14 | **Buddy-to-buddy handoff tool** | Builder asks Docs for docs mid-job, without you | 3 |
| 15 | **Auto pick (rules + limits)** | Right buddy, agent, model, effort and account, with a reason | 2 |
| 16 | **Auto learns + steps up** | Track record, step up when stuck, switch on rate limit | 3 |
| — | Starter team, result card, Revise, Undo, queue, budgets, Pause all | The core loop (from v1) | 1–2 |
| — | Morning brief, plans, huddles, overlap and stuck checks | Coordination (from v1) | 3 |
| — | Context jobs, memory with consent | Less typing, smarter buddies (from v1) | 4 |
| — | Focus mode | Only Needs you notifies | 5 |

---

## 8. Safety and cost limits

- **Concurrency:** 2 jobs per buddy, 6 in total. Extra jobs queue. Routine runs count toward the same limits.
- **Budgets:** optional per-job and daily caps per buddy; every routine has a per-run cap (default $1). Hitting a cap means Needs you, not a silent stop.
- **Permissions:** each buddy keeps its mode. Review jobs always run read-only.
- **Shipping:** only a click opens a PR. Handoffs and routines never push, open PRs, post comments or merge.
- **Loops:** handoff round limit (2), huddle limit (8 turns), stuck detection, routine auto-pause after 3 failures.
- **Scope:** a job only touches its project's worktree. Cross-project assignment asks the user, as agent control does today.
- **Background:** the tray mode is opt-in through a visible setting, and Quit in the tray menu always stops everything.
- **Privacy:** no new network calls beyond `gh` polling for projects with event routines. Exports never include tokens or chat history.

---

## 9. Rollout

| Phase | Ships | Why this order |
|---|---|---|
| **0 · Checkpoint fix** | `TurnCheckpoints` skips ignored files, untracked files over 50 MB and untracked trees over 5,000 files; time limit; temp cleanup. `src-tauri/` and `dist/` in `.gitignore` | Buddies multiply agent turns; today each turn can copy GBs (116 GB on D:) |
| **1 · The team appears** | Face tile in 12 colors replaces animals; buddies on the server with migration; fixed-order list with sentence rows; titles and templates; welcome card and starter team; Pause all | Visible value with no workflow change |
| **2 · Jobs** | `task` aggregate, `TaskReactor`, `@Name` → job, buddy chat timeline, result card (Review, Try it, Revise, Open PR, Undo), screenshots, Needs you queue, skills, cost and budgets, job chats in the project list, Auto pick v1 (profile + starting table + plan limits + reason + Change) | The core loop |
| **3 · The team works together** | Primary workspace and tools, plans, progress answers, morning brief, handoffs and the `hand_off` tool, Auto v2 (track record, step up, rate-limit switch, slider), second look, profile and stats, overlap and stuck checks, huddles | Coordination on a solid loop |
| **4 · Work that starts itself** | `RoutineReactor`, schedule and GitHub triggers, tray mode, phone Buddies screen and push, context jobs, memory with consent | Routines need jobs, handoffs and Needs you to be solid first |
| **5 · Polish** | Export / import, focus mode | Nice to have once people have teams worth sharing |

Each phase is one plan, built and reviewed on its own branch.

---

## 10. Testing

- **Contracts:** schemas for buddy, task, routine, `.buddy.json`; the color migration table.
- **Deciders:** limits, budgets, one Primary, reorder, status transitions, routine pause.
- **TaskReactor:** mock provider: assign → start → finish → result; restart mid-job; failure; nudge; duplicate command ids; handoff chain with round limit.
- **RoutineReactor:** fake clock: due runs, missed runs on wake collapse to one, duplicate ticks fire once, 3 failures pause; GitHub trigger keys dedupe.
- **MCP tools:** `zli.test.ts` cases per new tool and caller-by-worktree; `hand_off` depth and self-handoff limits.
- **Auto pick:** fixture jobs → expected profile; scoring with fake limits (login at 85% loses, 96% excluded); track record outweighs the table after enough jobs; locked buddies never change; step up happens once; permission never rises above the buddy's level.
- **Web:** fixed list order (status never reorders), sentence rows, Needs you queue walk-through, result card actions, `@mention` → job, handoff and routine editors produce valid rules.
- **Desktop:** tray mode hides on close and quits from the tray menu.
- **E2E:** one spec each for W1, W4, W5, W6 with the mock provider.
- **Checkpoints:** large untracked file and ignored build folder skipped; no temp objects after a killed snapshot.

---

## 11. Open questions for you

1. Morning brief time: 9:00 on weekdays, on by default. OK?
2. Starter handoff "When Builder finishes → Tester checks it": on by default, or offered but off?
3. Tray mode: turn on automatically when the first routine is created (with a one-time notice), or always ask?
4. Auto's slider default: Balanced. And "Try two ways on risky jobs" (best of 2, costs double): off by default?
