import type { GameNode, NodeId, Tree } from '../engine/types'
import { entryNodes } from './entry'
import { lifecycleNodes } from './lifecycle'

/**
 * Indexes node arrays into a `Tree`, refusing a colliding id.
 *
 * Content modules export arrays rather than pre-built `Tree` objects on
 * purpose: a `Record` collapses two nodes sharing an id into one entry, and the
 * loser disappears without a trace before `validateTree` ever sees it. The
 * merge site is the only place where a real duplicate is still observable, so
 * the check lives here.
 */
export function buildTree(...groups: GameNode[][]): Tree {
  const tree: Tree = {}
  for (const node of groups.flat()) {
    if (tree[node.id]) {
      throw new Error(`duplicate node id "${node.id}" while assembling the tree`)
    }
    tree[node.id] = node
  }
  return tree
}

export const startId: NodeId = 'entry-long'

/** The whole game tree: entry routing plus the two lifecycle subtrees. */
export const tree: Tree = buildTree(entryNodes, lifecycleNodes)
