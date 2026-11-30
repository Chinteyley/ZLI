import type { GoalProjection, RuntimeProjection, TaskProjection } from "@zli-v2/contracts";

/** Where a goal is planned from: a project, or the web, from the lead's home. */
const _WEB = "web";

/** The project id of the buddies' homes, read from a buddy's home folder. The app lists no such project. */
export function homeProjectId(projection: RuntimeProjection): string | undefined {
  for (const buddy of projection.buddies ?? []) {
    const home = projection.worktrees.find((entry) => entry.worktreeId === buddy.home?.worktreeId);
    if (home) return home.projectId;
  }
  return undefined;
}

/** Whether a job runs on the web, in a buddy's home, rather than in a project. */
export function isWebTask(task: TaskProjection, projection: RuntimeProjection): boolean {
  return task.profile?.kind === "web" || task.projectId === homeProjectId(projection);
}

/** Whether a job is a lead's own planning turn on its goal, which the goal card shows as "Planning". */
export function isPlanTurn(task: TaskProjection, goals: readonly GoalProjection[] | undefined): boolean {
  if (task.origin.kind !== "goal") return false;
  return (goals ?? []).some((goal) => goal.goalId === task.origin.goalId && goal.buddyId === task.buddyId);
}
