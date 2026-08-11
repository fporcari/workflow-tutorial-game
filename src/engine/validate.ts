import type { NodeId, Tree } from './types'

export type ViolationKind =
  | 'unknown-start'
  | 'unknown-target'
  | 'unreachable'
  | 'no-choices'
  | 'duplicate-id'

export interface Violation {
  kind: ViolationKind
  nodeId: NodeId
  detail: string
}

/**
 * Structural check of a tree, run by the content tests: every content phase must
 * leave the tree walkable at every commit.
 */
export function validateTree(tree: Tree, startId: NodeId): Violation[] {
  const violations: Violation[] = []

  // Name the real fault: without this, a missing start would surface as every
  // single node being "unreachable" and bury the cause under the symptoms.
  if (!tree[startId]) {
    violations.push({
      kind: 'unknown-start',
      nodeId: startId,
      detail: `start node "${startId}" does not exist in the tree`,
    })
  }

  for (const [key, node] of Object.entries(tree)) {
    // The index is the id by construction; a mismatch means two ids collided
    // into one entry while authoring the content module.
    if (node.id !== key) {
      violations.push({
        kind: 'duplicate-id',
        nodeId: key,
        detail: `node indexed as "${key}" declares id "${node.id}"`,
      })
    }
    if (node.kind !== 'question') continue
    if (node.choices.length === 0) {
      violations.push({
        kind: 'no-choices',
        nodeId: key,
        detail: 'question node has no choices',
      })
    }
    for (const choice of node.choices) {
      if (!tree[choice.next]) {
        violations.push({
          kind: 'unknown-target',
          nodeId: key,
          detail: `choice "${choice.label.en}" points at unknown node "${choice.next}"`,
        })
      }
    }
  }

  if (tree[startId]) {
    for (const id of unreachable(tree, startId)) {
      violations.push({
        kind: 'unreachable',
        nodeId: id,
        detail: `node is not reachable from start node "${startId}"`,
      })
    }
  }

  return violations
}

function unreachable(tree: Tree, startId: NodeId): NodeId[] {
  const seen = new Set<NodeId>()
  const queue: NodeId[] = tree[startId] ? [startId] : []
  while (queue.length > 0) {
    const id = queue.pop() as NodeId
    if (seen.has(id)) continue
    seen.add(id)
    const node = tree[id]
    if (!node || node.kind !== 'question') continue
    for (const choice of node.choices) {
      if (tree[choice.next] && !seen.has(choice.next)) queue.push(choice.next)
    }
  }
  return Object.keys(tree).filter((id) => !seen.has(id))
}
