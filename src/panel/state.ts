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

export interface PanelState {
  /** Set once the plan file exists; the panel shows its path only then. */
  planSlug?: string
  phases: PanelPhase[]
  commits: string[]
}

/** A `planCreated` effect may omit its slug; the panel still needs a name to show. */
export const DEFAULT_SLUG = 'workflow'

export const EMPTY_PANEL: PanelState = { phases: [], commits: [] }

/** Pure: the input state is never mutated, the arrays are rebuilt. */
export function applyEffect(state: PanelState, effect: PanelEffect): PanelState {
  switch (effect.kind) {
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
      // The panel mirrors a repository, not an event log: the same commit
      // cannot land twice. Walking a loop of the tree (a phase re-run, a
      // second pass through the launcher) must not grow a duplicate line.
      if (state.commits.includes(effect.message)) return state
      return { ...state, commits: [...state.commits, effect.message] }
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
