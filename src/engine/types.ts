/** Every user-visible string exists in both languages; parity is a type error away. */
export interface L10n {
  it: string
  en: string
}

export type Lang = keyof L10n

export type NodeId = string

/**
 * A visible effect on the mirror panel, applied while walking a choice.
 * The reducer consuming these lands in Phase 7; here only the shape is fixed.
 */
export type PanelEffect =
  // `slug` is optional: the spec defines the effect as bare, Phase 7's panel
  // state keeps an optional `planSlug` to display.
  | { kind: 'planCreated'; slug?: string }
  | { kind: 'phaseAdded'; title: string }
  | { kind: 'phaseState'; index: number; state: PhaseState }
  | { kind: 'commit'; message: string }

export type PhaseState = ' ' | '>' | 'x' | '!' | '~'

export interface Choice {
  label: L10n
  /** Why this road — the consequence of picking it. */
  comment: L10n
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
