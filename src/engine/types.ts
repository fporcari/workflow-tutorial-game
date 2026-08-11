/** Every user-visible string exists in both languages; parity is a type error away. */
export interface L10n {
  it: string
  en: string
}

export type Lang = keyof L10n

export type NodeId = string

/**
 * A visible effect on the mirror panel, applied while walking a choice.
 *
 * The plan the mirror shows is not fixed: the two execution modes create two
 * different example plans, with different phases and a different number of
 * them. So every effect a *shared* node carries must be plan-relative — an
 * index and a state, never a phase title spelled out — or the mirror ends up
 * committing a phase that belongs to the other road's plan.
 */
export type PanelEffect =
  // `slug` is optional: the spec defines the effect as bare, Phase 7's panel
  // state keeps an optional `planSlug` to display.
  /**
   * The branch the workflow lives on, and the branch it was cut from. Both
   * matter: the whole per-phase history stays on the first, and exactly one
   * commit ever reaches the second.
   */
  | { kind: 'branchCreated'; name: string; parent: string }
  | { kind: 'planCreated'; slug?: string }
  | { kind: 'phaseAdded'; title: string }
  | { kind: 'phaseState'; index: number; state: PhaseState }
  | { kind: 'commit'; message: string }
  /** `wf(phase N): <the plan's own title>`, or `FAILED — <title>`. */
  | { kind: 'phaseCommit'; index: number; failed?: boolean }
  /**
   * The loop of the lifecycle, and the reason these three are relative to the
   * *state* and not to an index: the roads through `/execute-phase` and
   * `/run-workflow` are walked over and over, one phase per pass. An effect
   * pinned to phase 2 would play the same pass forever.
   *
   * `phaseAdvance` closes the running phase, with the commit it owes, and opens
   * the next one — and does nothing at all when there is no next one, so the
   * mirror never claims a plan is finished while the card says otherwise.
   */
  | { kind: 'phaseAdvance' }
  /** The running phase closes `[!]`, its broken code committed with it. */
  | { kind: 'phaseFail' }
  /** The first `[!]` phase closes `[x]`, and the work moves to the next one. */
  | { kind: 'phaseRepair' }
  /** Closes every phase still open, each with the commit it owes. */
  | { kind: 'phasesAllDone' }
  /** The consolidation commit: `<slug> (squashed, .phased/ dropped)`. */
  | { kind: 'squashCommit' }

export type PhaseState = ' ' | '>' | 'x' | '!' | '~'

/**
 * What the mirror must hold for a choice to be walkable. A road that would be
 * a lie at this point of the plan is shown disabled, with its reason, rather
 * than hidden or — worse — clickable and inert: "it passed, and more remain"
 * has to stop being an option once no phase remains.
 */
export type ChoiceRequirement = 'nextPhase'

export interface Choice {
  label: L10n
  /** Why this road — the consequence of picking it. */
  comment: L10n
  /**
   * The case that makes the road recognisable: one concrete situation, in the
   * reader's own working life. Forks carry it; a node with a single choice is
   * a passage, not a decision, and does not.
   *
   * `{phaseN}` in the text is replaced at render time by the title of phase N
   * of the plan currently in the mirror, so a shared node can name a phase
   * without knowing which of the two example plans is running.
   */
  example?: L10n
  /** Walkable only while the mirror satisfies this; see `ChoiceRequirement`. */
  needs?: ChoiceRequirement
  next: NodeId
  effects?: PanelEffect[]
}

export interface QuestionNode {
  kind: 'question'
  id: NodeId
  question: L10n
  choices: Choice[]
}

export interface LeafNode {
  kind: 'leaf'
  id: NodeId
  /** The plugin skill this leaf routes to, e.g. `run-workflow`. */
  skill: string
  title: L10n
}

export type GameNode = QuestionNode | LeafNode

/** A tree is its nodes indexed by id; edges are the choices' `next`. */
export type Tree = Record<NodeId, GameNode>

/** One walked step: the node left behind and the choice taken out of it. */
export interface PathStep {
  nodeId: NodeId
  choiceIndex: number
}

export interface Game {
  current(): GameNode
  /**
   * Follows a choice of the current node; a leaf or an out-of-range index is a
   * no-op, a choice whose target does not exist throws.
   */
  choose(choiceIndex: number): void
  /** Undoes the last step; a no-op at the start node. */
  back(): void
  restart(): void
  /** The steps walked so far, oldest first. */
  path(): PathStep[]
}
