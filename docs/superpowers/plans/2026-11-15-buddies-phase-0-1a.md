# Buddies Phase 0 + 1a Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop turn checkpoints from hashing huge untracked build folders (Phase 0), and replace the animal avatars with the one buddy face tile in 12 colors everywhere in the web app (Phase 1a).

**Architecture:** Phase 0 changes only `apps/server/src/checkpoints/`: before `git add --all` into the temporary index, list untracked paths and exclude oversized files and folders with literal exclude pathspecs, and sweep stale `tmp_objdir*` folders a killed `git add` leaves behind. Phase 1a is web-only: the `Animal` type becomes `BuddyColor` (12 values, legacy animal names map to colors), `AnimalAvatar` becomes `BuddyFace` with the same props and moods, and every call site swaps over. Server-side buddies, the sidebar buddies list, titles and the welcome card are Phase 1b (separate plan).

**Tech Stack:** TypeScript, React 19, Vitest (jsdom for web), Git CLI via `GitProcess`, Biome, pnpm workspace in `v2/`.

**Spec:** `docs/superpowers/specs/2026-11-15-buddies-system-design.md` (sections 1 decision 3, 6.10 Migration, 9 Phase 0 and 1). Look reference: `docs/superpowers/specs/2026-11-15-buddies-overview.html` section 1.

## Global Constraints

- Work in a worktree from `main`: `D:\Taxzy_CLI\.worktrees\buddies`, branch `feat/buddies-phase-0-1a`. Never touch the `fix/permission-defaults` checkout (it has unrelated uncommitted edits to `ChatView.tsx` and `TeammatesSection.tsx`; expect a merge conflict there later, resolve by keeping both).
- Verify from `v2/` with `pnpm run verify` before the last commit of Tasks 1, 2 and 6 (boundaries, format, lint, test, typecheck). Tasks 3–5 change types that the call sites only catch up with in Task 6, so they run their own test files plus `pnpm run lint` and `pnpm run format:check`; Task 6 must restore a fully green `verify`.
- Checkpoint limits: skip untracked files over **50 MB** (`52_428_800` bytes) and untracked folders with more than **5,000** files. Sweep `tmp_objdir*` folders older than **10 minutes**.
- The 12 buddy colors, in this order, with these hex values: Sky `#4aa8ff`, Indigo `#6f6cf6`, Orchid `#c56ff0`, Rose `#ff7aa8`, Tomato `#ef5a47`, Tangerine `#ff8a3d`, Butter `#f2cf5b`, Lime `#a6d44f`, Jade `#2fbf8f`, Clay `#c9825b`, Paper `#ece8df`, Slate `#8a93a3`. Eyes are always `#16151a`.
- Animal → color: fox→tangerine, owl→paper, otter→jade, cat→sky, panda→slate, penguin→indigo, bear→clay, rabbit→rose, frog→lime, chick→butter. Unknown or missing → tangerine.
- UI copy says "buddy" for teammates only where this plan names it; the Settings section title stays "Teammates" until Phase 1b renames the feature.
- Motion: keep the existing rules: moods animate only while the agent does something, the `animateTeammates` setting and `prefers-reduced-motion` stop all motion, and the eyes still show the mood with motion off.
- No commits to `main`; commit per task on the feature branch with the attribution trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A folder crosses the size limit during a turn** (2 files at start, 4 at end with limit 3): restoring the start checkpoint must not delete or change any file in that folder. Test in Task 1.
2. **Untracked folder names with spaces, a leading colon or non-ASCII** (`big dir`, `:odd`, `ünï`) are excluded exactly, not treated as pathspec magic. Test in Task 1.
3. **Saved teammates from before the upgrade** (`animal: "owl"`, or a body such as `buddy: "squircle"`) show Paper. Test in Task 3.
4. **Chat looks saved as bodies** (`"cloud/jade"`, `"squircle"`) become their colors, and corrupt storage does not throw. Test in Task 3.
5. **Motion off** (`animateTeammates: false`) still renders the waiting eyes and the amber flag. Test in Task 4.

---

### Task 1: Checkpoints skip oversized untracked paths

**Files:**
- Create: `v2/apps/server/src/checkpoints/untrackedLimits.ts`
- Modify: `v2/apps/server/src/checkpoints/TurnCheckpoints.ts` (constructor options; `snapshot()` at lines 255–267)
- Test: `v2/apps/server/src/checkpoints/untrackedLimits.test.ts`, `v2/apps/server/src/checkpoints/TurnCheckpoints.test.ts`

**Interfaces:**
- Produces:
  - `export type UntrackedLimits = { maxFileBytes: number; maxFolderFiles: number }`
  - `export const DEFAULT_UNTRACKED_LIMITS: UntrackedLimits = { maxFileBytes: 52_428_800, maxFolderFiles: 5_000 }`
  - `export async function oversizedUntracked(git: Pick<GitProcess, "run">, cwd: string, limits: UntrackedLimits): Promise<string[]>`: repo-relative paths (forward slashes, no trailing slash) to leave out.
  - `export function excludePathspecs(paths: readonly string[]): string[]`: each path as `:(exclude,literal)<path>`.
  - `TurnCheckpoints` constructor gains a third optional argument `options?: { limits?: UntrackedLimits }`.

- [ ] **Step 1: Write failing unit tests** in `untrackedLimits.test.ts` (real temp git repo, same setup style as `TurnCheckpoints.test.ts`, limits `{ maxFileBytes: 1024, maxFolderFiles: 3 }`):
  - `leaves out an untracked file over the size limit`: write `big.bin` (2048 bytes) and `small.txt` (10 bytes) → result equals `["big.bin"]`.
  - `leaves out an untracked folder with too many files`: `build/` with 4 files → `["build"]`; `few/` with 3 files → not listed.
  - `lists a big file inside an untracked folder under the folder limit`: `few/a.bin` 2048 bytes → `["few/a.bin"]`.
  - `ignores files git already ignores`: `.gitignore` with `out/`, `out/` with 10 files → `[]`.
  - `handles odd folder names`: folders `big dir`, `:odd`, `ünï`, each with 4 files → all three listed, sorted.
  - `excludePathspecs(["big dir"])` equals `[":(exclude,literal)big dir"]`.
- [ ] **Step 2: Run** `pnpm --filter @zli-v2/server exec vitest run src/checkpoints/untrackedLimits.test.ts` → FAIL (module not found).
- [ ] **Step 3: Implement `oversizedUntracked`.** Run `git ls-files --others --exclude-standard --directory -z` (one call, `timeoutMs: 20_000`). Entries ending in `/` are wholly untracked folders: walk each with `fs.opendir` recursively without following symlinks, stop counting at `maxFolderFiles + 1`; over the limit → list the folder; otherwise list any file in it over `maxFileBytes`. Plain entries: `fs.stat` and list if over `maxFileBytes`. Return sorted. Any fs error on one entry skips that entry (never throws for one bad path).
- [ ] **Step 4: Run the unit tests** → PASS.
- [ ] **Step 5: Write failing integration tests** in `TurnCheckpoints.test.ts`, constructing `new TurnCheckpoints(engine, git, { limits: { maxFileBytes: 1024, maxFolderFiles: 3 } })`:
  - `snapshots leave out oversized untracked paths`: add `huge.bin` (2048 bytes) and `target/` (4 files), `capture()` → `git ls-tree -r --name-only <tree>` contains neither `huge.bin` nor any `target/` path, and still contains `README.md`.
  - `restore never touches a folder that grew past the limit` (Review Focus 1): `gen/` with 2 files at `capture()`, agent adds 2 more, `record()`, then `restore(checkpointId)` → all 4 files in `gen/` exist with unchanged contents.
- [ ] **Step 6: Run** `pnpm --filter @zli-v2/server exec vitest run src/checkpoints` → the two new tests FAIL.
- [ ] **Step 7: Wire it in.** In `snapshot()`, call `oversizedUntracked(this.git, cwd, this.limits)` before `add` and pass `["add", "--all", "--", ".", ...excludePathspecs(paths)]`. `this.limits` defaults to `DEFAULT_UNTRACKED_LIMITS`. If `oversizedUntracked` throws, snapshot with no exclusions (old behavior).
- [ ] **Step 8: Run** the checkpoint tests → PASS, then `pnpm run verify` from `v2/` → PASS.
- [ ] **Step 9: Commit** `fix(checkpoints): leave oversized untracked files and folders out of turn snapshots`.

### Task 2: Sweep temp objects left by killed snapshots, ignore root build output

**Files:**
- Modify: `v2/apps/server/src/checkpoints/untrackedLimits.ts`, `v2/apps/server/src/checkpoints/TurnCheckpoints.ts`
- Modify: `.gitignore` (repo root)
- Test: `v2/apps/server/src/checkpoints/untrackedLimits.test.ts`

**Interfaces:**
- Consumes: Task 1's `untrackedLimits.ts`.
- Produces: `export async function sweepTempObjects(objectsDir: string, now: number, minAgeMs?: number): Promise<number>`: removes direct children of `objectsDir` whose name starts with `tmp_objdir` and whose mtime is older than `minAgeMs` (default `600_000`); returns how many it removed; never throws.

- [ ] **Step 1: Write failing tests:**
  - `sweepTempObjects removes only old temp folders`: in a temp dir create `tmp_objdir-bulk-fsync-old` (mtime set 11 minutes back with `utimes`), `tmp_objdir-bulk-fsync-new` (now), `pack/` (old) → returns `1`; `-old` gone; `-new` and `pack` remain.
  - `sweepTempObjects returns 0 for a missing folder`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `sweepTempObjects` with `readdir` + `stat` + `rm({recursive:true, force:true})`.
- [ ] **Step 4: Call it from `TurnCheckpoints`.** The objects folder is `git rev-parse --git-path objects` resolved against `cwd`. Sweep once per objects folder per process (a `Set<string>` on the instance) on the first `snapshot()` for it, and again whenever the `add` call throws (then rethrow).
- [ ] **Step 5: Run** checkpoint tests → PASS.
- [ ] **Step 6: Add to root `.gitignore`** under the build section: `/src-tauri/target/` and `/dist/`. Check with `git check-ignore -v src-tauri/target dist` → both report the new lines.
- [ ] **Step 7:** `pnpm run verify` → PASS. **Commit** `fix(checkpoints): clean temp objects from killed snapshots; ignore root build output`.

> **Revised 2026-11-15 during execution.** `main` already replaced the animals with 12 buddy bodies × 12 colors (`teammates/buddies.ts`, `BuddyAvatar.tsx`, commit `54c84e98`), with a face tile below 40 px. Tasks 3–5 below replace the original Tasks 3–6: they make the face tile the only look and the color the only choice. The `Buddy` type becomes the color, so most call sites keep compiling.

### Task 3: A buddy is a color

**Files:**
- Modify: `v2/apps/web/src/teammates/buddies.ts`, `v2/apps/web/src/teammates/teammates.ts`, `v2/apps/web/src/teammates/chatBuddies.ts`
- Test: `v2/apps/web/src/teammates/buddies.test.ts`, `teammates.test.ts`, `chatBuddies.test.ts`

**Interfaces:**
- Produces (`buddies.ts`):
  - `BUDDY_COLORS` keeps its labels and hex values; `export type BuddyColor`; `export type Buddy = BuddyColor`; `BUDDY_COLOR_NAMES` in the Global Constraints order (sky, indigo, orchid, rose, tomato, tangerine, butter, lime, jade, clay, paper, slate).
  - `export function isBuddyColor(value: unknown): value is BuddyColor`
  - `export function parseBuddy(value: unknown): Buddy | undefined`: a color as is; `"body/color"` → the color; a body alone → its old signature color (gumdrop→tangerine, capsule→lime, plus→rose, cloud→sky, mushroom→indigo, peanut→clay, jelly→jade, wedge→butter, squircle→paper, bulb→orchid, house→tomato, bean→slate); an old animal → the Global Constraints table; else `undefined`.
  - `buddyHex(buddy): string`, `buddyName(buddy): string` (the color label, "Sky").
  - Removed: `BUDDY_BODIES`, `BuddyBody`, `SIGNATURE`, `bodyLabel`, `isBuddyBody`, `makeBuddy`, `buddyBody`, `buddyColor`.
- Produces (`teammates.ts`): `defaultBuddy(provider)` returns colors: claude-code→tangerine, codex→paper, droid→jade, cursor-agent→sky, gemini→indigo, opencode→slate, copilot→clay, kimi→rose, qwen→slate, else tangerine. `freeBuddy(provider, taken)` returns the default unless taken, then the first free color in `BUDDY_COLOR_NAMES`. `parseTeammates` default is `"tangerine"`.
- Produces (`chatBuddies.ts`): `hashedBuddy` hashes into the 12 colors; `assignChatBuddies` counts colors. Stored values go through `parseBuddy`, so old `"cloud/jade"` and `"cloud"` entries become colors on read; the storage key stays.

- [ ] **Step 1: Rewrite the tests first:**
  - `buddies.test.ts` `reads every saved look as a color`: `parseBuddy("sky") === "sky"`, `parseBuddy("cloud") === "sky"`, `parseBuddy("cloud/jade") === "jade"`, `parseBuddy("owl") === "paper"`, `parseBuddy("fox") === "tangerine"`, `parseBuddy("dragon") === undefined`, `parseBuddy(3) === undefined`; `buddyName("sky") === "Sky"`; `buddyHex("sky") === "#4aa8ff"`.
  - `teammates.test.ts`: the room test becomes `roomBuddies` with members a, b (claude-code), c (codex, name "reviewer"), d (cursor-agent) and saved Reviewer `buddy: "jade"` → `{ a: "tangerine", b: "sky", c: "jade", d: "indigo" }` (b: tangerine taken, so the first free color in order, sky; d: its default sky is taken, so the next free, indigo). The parse test expects `buddy: "jade"` for `"cloud/jade"` input and `"tangerine"` for `animal: "dragon"`; `animal: "owl"` → `"paper"` (Review Focus 3); `buddy: "squircle"` → `"paper"`.
  - `chatBuddies.test.ts` `turns saved bodies into colors` (Review Focus 4): storage `{"c1":"cloud/jade","c2":"squircle"}` → `storedChatBuddy("c1") === "jade"`, `"c2" → "paper"`; corrupt storage → no throw, `hashedBuddy("c1")` is in `BUDDY_COLOR_NAMES`; 12 new chats through `assignChatBuddies` get 12 different colors.
- [ ] **Step 2: Run** `pnpm --filter @zli-v2/web exec vitest run src/teammates` → FAIL on the new expectations.
- [ ] **Step 3: Implement** the three modules.
- [ ] **Step 4: Run** → PASS (call sites may not typecheck until Task 5). `pnpm run lint` from `v2/` → PASS. **Commit** `feat(web): a buddy is one of 12 colors; saved bodies and animals map to their color`.

### Task 4: The face tile is the only look

**Files:**
- Modify: `v2/apps/web/src/teammates/BuddyAvatar.tsx`, `v2/apps/web/src/teammates/buddy.css`, `v2/apps/web/src/teammates/buddyIcon.ts`
- Test: `v2/apps/web/src/teammates/tile.test.tsx`, `v2/apps/web/src/teammates/BuddyAvatar.test.tsx`

**Interfaces:**
- Consumes: Task 3's `Buddy` (= color), `buddyHex`, `buddyName`.
- Produces: `BuddyAvatar({ buddy, mood, size, provider, name, className })`. The `full` prop is removed, and so are `BuddyArt`, the body drawings, `Face`, `Shine`, `shade` and `softPolygon`. `TileArt({ buddy, mood, size })` is the only drawing and is exported for `buddyIcon`. The title is `"<name>, <mood text>"`. `is-large` stays at 40 px and up (it gates the resting motion).
- Tile eyes, matching the reference image (two dark bars): ink `#16151a` on every color (drop `inkFor`); no glint; bar width 3.6, rx 1.2, left x 10.4, gap 7.6 (right x 18):

  | Mood | Eyes |
  |---|---|
  | idle, ack | bars y 10.4, height 10 |
  | thinking | bars y 7.6, height 7.8, shifted +0.9 |
  | waiting | bars y 8.2, height 12.9, plus the amber flag (existing) |
  | working | bars y 10.4, height 10, shifted +1.3 |
  | done | the existing chevrons (`^ ^`), spanning x..x+3.6, plus a green flag |
  | failed | the existing `x x`, plus a red flag; tile greyed by the existing `is-failed` rule |
  | stopped | the existing flat lines |

  Flags: `.buddy-avatar-flag` gains `is-done` (`var(--zli-green)`) and `is-failed` (`var(--zli-red)`); waiting stays `var(--zli-amber)`.
- `buddy.css`: remove rules that target only the body art (feet, cheeks, shine, accessories, body-only keyframes); keep tile, flag, mark, mood motion on `.buddy-root`, `is-still` and reduced-motion rules.
- `buddyIcon.ts` renders `TileArt` at 96 px.

- [ ] **Step 1: Rewrite the tests first:**
  - `tile.test.tsx` `always draws the face tile`: sizes 22, 44 and 92 each render `.is-tile`, no `.buddy-foot`; `renderToStaticMarkup(<TileArt buddy="sky" size={32} />)` contains `fill="#4aa8ff"` and exactly two `fill="#16151a"` rects.
  - `BuddyAvatar.test.tsx`: `<BuddyAvatar buddy="sky" name="Tester" mood="waiting" />` → `aria-label="Tester, needs you"`, `title="Tester, needs you"`, a `.buddy-avatar-flag`; `mood="done"` → `.buddy-avatar-flag.is-done`; with `animateTeammates: false`, waiting renders `.is-still`, the flag and an eye rect with `height="12.9"` (Review Focus 5).
- [ ] **Step 2: Run** `pnpm --filter @zli-v2/web exec vitest run src/teammates` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS. **Commit** `feat(web): the face tile is every buddy's only look`.

### Task 5: Pick a color, not a body

**Files:**
- Modify: `v2/apps/web/src/settings/TeammatesSection.tsx`, `v2/apps/web/src/teammates/teammates.css`, and every other file `pnpm run typecheck` flags after Tasks 3–4 (expected: none beyond `TeammatesSection.tsx`, since `Buddy` kept its name)
- Test: existing suites (`TeammatesSection` has no test file; add `v2/apps/web/src/settings/TeammatesSection.test.tsx`)

**Interfaces:**
- Consumes: Task 3's `BUDDY_COLOR_NAMES`, `BUDDY_COLORS`, `buddyName`; Task 4's `BuddyAvatar`.

- [ ] **Step 1: Write the failing test** `TeammatesSection.test.tsx` (`// @vitest-environment jsdom`), `picks a color for a new teammate`: open the add form → there is no "Body" group; there are 12 buttons with accessible names `Sky` … `Slate`; the first color no saved teammate uses is `aria-pressed="true"` (with settings holding a teammate `buddy: "sky"`, Indigo is pressed); clicking `Rose` presses it and the name field placeholder becomes `Rose`.
- [ ] **Step 2: Run** `pnpm --filter @zli-v2/web exec vitest run src/settings/TeammatesSection.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** Remove the body grid and its heading; the color row stays, each swatch a 30 px `BuddyAvatar` in that color with the accent ring when picked (as `DESIGN.md` asks for selected choices). A new teammate starts with the first color in `BUDDY_COLOR_NAMES` no saved teammate uses (else `"tangerine"`). Drop now-unused body rules from `teammates.css`.
- [ ] **Step 4: Check nothing is left:** `rg -n "BUDDY_BODIES|buddyBody|makeBuddy|bodyLabel|BuddyArt|full />|SIGNATURE" v2/apps/web/src` → no matches.
- [ ] **Step 5: Run** `pnpm run verify` from `v2/` → PASS.
- [ ] **Step 6: Look at it.** Use the `run` skill to start the desktop app; screenshot the sidebar, a chat header, the empty chat, the mention picker and Settings › Teammates. Every buddy is a face tile; Settings shows only colors.
- [ ] **Step 7: Commit** `feat(web): teammates pick a color; bodies are gone`.

---

## After this plan

Phase 1b (separate plan, written once this lands): `buddy` aggregate on the server with migration from `settings.teammates`, the fixed-order sidebar buddies list with sentence rows, titles and templates, the welcome card with the starter team, and renaming Teammates to Buddies in the UI. Pause all moves to Phase 2, since it pauses jobs.
