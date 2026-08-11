import type { Game, GameNode, NodeId, PathStep, Tree } from './types'

/**
 * Walks a decision tree. State is the walked path only: the current node is
 * derived from it, so `back()` needs no inverse operations and the mirror panel
 * can recompute itself by replaying the same path.
 */
export function createGame(tree: Tree, startId: NodeId): Game {
  const start = tree[startId]
  if (!start) {
    throw new Error(`createGame: unknown start node "${startId}"`)
  }

  let path: PathStep[] = []

  const nodeAt = (id: NodeId): GameNode => {
    const node = tree[id]
    if (!node) {
      throw new Error(`createGame: unknown node "${id}"`)
    }
    return node
  }

  const currentId = (): NodeId => {
    const last = path[path.length - 1]
    if (!last) return startId
    const node = nodeAt(last.nodeId)
    if (node.kind !== 'question') {
      throw new Error(`createGame: step out of leaf node "${last.nodeId}"`)
    }
    const choice = node.choices[last.choiceIndex]
    if (!choice) {
      throw new Error(`createGame: unknown choice ${last.choiceIndex} of "${last.nodeId}"`)
    }
    return choice.next
  }

  return {
    current: () => nodeAt(currentId()),

    choose(choiceIndex: number) {
      const node = nodeAt(currentId())
      if (node.kind !== 'question') return
      const choice = node.choices[choiceIndex]
      if (!choice) return
      // A missing target is authoring damage, not a user gesture: fail loudly
      // like every other malformed route instead of leaving a dead card.
      if (!tree[choice.next]) {
        throw new Error(`createGame: choice ${choiceIndex} of "${node.id}" points at unknown node "${choice.next}"`)
      }
      path = [...path, { nodeId: node.id, choiceIndex }]
    },

    back() {
      if (path.length === 0) return
      path = path.slice(0, -1)
    },

    restart() {
      path = []
    },

    path: () => [...path],
  }
}
