import type { PanelEffect, PathStep, PhaseState, Tree } from '../engine/types'

/**
 * The mirror panel's state: what a real run would have left on disk by this
 * point of the walk — the plan file, its phase checklist, the commits.
 *
 * There are no inverse operations. `back()` and `restart()` shorten the walked
 * path, and the state is recomputed by replaying that path from empty, so a
 * step can never be half-undone: the panel is a function of the road, exactly
 * like the engine's current node.
 */

export interface PanelPhase {
  title: string
  state: PhaseState
}

/** The workflow branch, and the branch a single commit will go back to. */
export interface PanelBranch {
  name: string
  parent: string
}

export interface PanelState {
  /** Set once the plan file exists; the panel shows its path only then. */
  planSlug?: string
  branch?: PanelBranch
  phases: PanelPhase[]
  commits: string[]
  /** True once the work has been squashed back onto the parent branch. */
  delivered?: boolean
}

/** A `planCreated` effect may omit its slug; the panel still needs a name to show. */
export const DEFAULT_SLUG = 'workflow'

export const EMPTY_PANEL: PanelState = { phases: [], commits: [] }

/** `wf(phase 2): FAILED — Row-by-row validation` — the plugin's own wording. */
export function phaseCommitMessage(index: number, title: string, failed?: boolean): string {
  return `wf(phase ${index + 1}): ${failed ? 'FAILED — ' : ''}${title}`
}

/**
 * The panel mirrors a repository, not an event log: the same commit cannot land
 * twice. Walking a loop of the tree (a phase re-run, a second pass through the
 * launcher) must not grow a duplicate line.
 */
function addCommit(state: PanelState, message: string): PanelState {
  if (state.commits.includes(message)) return state
  return { ...state, commits: [...state.commits, message] }
}

/** Pure: the input state is never mutated, the arrays are rebuilt. */
export function applyEffect(state: PanelState, effect: PanelEffect): PanelState {
  switch (effect.kind) {
    case 'branchCreated':
      return { ...state, branch: { name: effect.name, parent: effect.parent } }

    case 'planCreated':
      return { ...state, planSlug: effect.slug ?? state.planSlug ?? DEFAULT_SLUG }

    case 'phaseAdded':
      return { ...state, phases: [...state.phases, { title: effect.title, state: ' ' }] }

    case 'phaseState': {
      // An index no phase carries is ignored: content and panel can drift, and a
      // wrong effect must not blank the checklist mid-walk.
      const target = state.phases[effect.index]
      if (!target) return state
      const phases = state.phases.map((phase, index) =>
        index === effect.index ? { ...phase, state: effect.state } : phase,
      )
      return { ...state, phases }
    }

    case 'commit':
      return addCommit(state, effect.message)

    case 'phaseCommit': {
      // Same tolerance as `phaseState`, and the same reason: the shared nodes of
      // the lifecycle commit by index, against whichever plan is in the mirror.
      const target = state.phases[effect.index]
      if (!target) return state
      return addCommit(state, phaseCommitMessage(effect.index, target.title, effect.failed))
    }

    case 'phaseAdvance': {
      const running = state.phases.findIndex((phase) => phase.state === '>')
      const next = state.phases.findIndex((phase) => phase.state === ' ')
      // Past the last phase the loop keeps its scene but the plan does not move:
      // closing the last phase here would finish the plan on a card that says
      // "and more remain". Ending the plan is `phasesAllDone`'s job.
      if (next < 0) return state
      const closed =
        running < 0
          ? state
          : addCommit(applyEffect(state, { kind: 'phaseState', index: running, state: 'x' }), phaseCommitMessage(running, state.phases[running]!.title))
      return applyEffect(closed, { kind: 'phaseState', index: next, state: '>' })
    }

    case 'phaseFail': {
      const running = state.phases.findIndex((phase) => phase.state === '>')
      if (running < 0) return state
      return addCommit(
        applyEffect(state, { kind: 'phaseState', index: running, state: '!' }),
        phaseCommitMessage(running, state.phases[running]!.title, true),
      )
    }

    case 'phaseRepair': {
      const failed = state.phases.findIndex((phase) => phase.state === '!')
      if (failed < 0) return state
      const repaired = addCommit(
        applyEffect(state, { kind: 'phaseState', index: failed, state: 'x' }),
        phaseCommitMessage(failed, state.phases[failed]!.title),
      )
      // The work resumes at the next phase, exactly as the run does.
      const next = repaired.phases.findIndex((phase) => phase.state === ' ')
      return next < 0 ? repaired : applyEffect(repaired, { kind: 'phaseState', index: next, state: '>' })
    }

    case 'phasesAllDone':
      // "Every phase is `[x]`" has to be true of the mirror too, whatever the
      // road and however many phases this plan has — including the phase that
      // is `[!]` on the way in, which closes here with the commit it owes.
      return state.phases.reduce(
        (next, phase, index) =>
          phase.state === 'x'
            ? next
            : addCommit(applyEffect(next, { kind: 'phaseState', index, state: 'x' }), phaseCommitMessage(index, phase.title)),
        state,
      )

    case 'squashCommit':
      // The one commit that leaves the workflow branch: from here on the mirror
      // also says where it landed, because that is the point of the parent.
      return {
        ...addCommit(state, `${state.planSlug ?? DEFAULT_SLUG} (squashed, .phased/ dropped)`),
        delivered: true,
      }
  }
}

/** Every effect the walked path carries, oldest first. */
export function effectsOf(tree: Tree, path: PathStep[]): PanelEffect[] {
  const effects: PanelEffect[] = []
  for (const step of path) {
    const node = tree[step.nodeId]
    if (node?.kind !== 'question') continue
    const choice = node.choices[step.choiceIndex]
    if (choice?.effects) effects.push(...choice.effects)
  }
  return effects
}

/** The panel state a walk produces: replay from empty, never patch in place. */
export function replay(tree: Tree, path: PathStep[]): PanelState {
  return effectsOf(tree, path).reduce(applyEffect, EMPTY_PANEL)
}
