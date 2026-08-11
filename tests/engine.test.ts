import { describe, expect, it } from 'vitest'
import { createGame } from '../src/engine/engine'
import { validateTree } from '../src/engine/validate'
import type { LeafNode, QuestionNode, Tree } from '../src/engine/types'

const l10n = (text: string) => ({ it: text, en: text })

const question = (
  id: string,
  choices: { label: string; next: string }[],
): QuestionNode => ({
  kind: 'question',
  id,
  question: l10n(`${id}?`),
  choices: choices.map((c) => ({
    label: l10n(c.label),
    comment: l10n(`${c.label} consequence`),
    next: c.next,
  })),
})

const leaf = (id: string, skill: string): LeafNode => ({
  kind: 'leaf',
  id,
  skill,
  title: l10n(skill),
})

/** start → (yes) mid → (go) end, (no) other */
const validTree = (): Tree => ({
  start: question('start', [
    { label: 'yes', next: 'mid' },
    { label: 'no', next: 'other' },
  ]),
  mid: question('mid', [{ label: 'go', next: 'end' }]),
  end: leaf('end', 'run-workflow'),
  other: leaf('other', 'free-claude'),
})

describe('createGame', () => {
  it('starts at the start node', () => {
    const game = createGame(validTree(), 'start')
    expect(game.current().id).toBe('start')
    expect(game.path()).toEqual([])
  })

  it('rejects an unknown start node', () => {
    expect(() => createGame(validTree(), 'nope')).toThrow(/unknown start node/)
  })

  it('walks forward and records the path', () => {
    const game = createGame(validTree(), 'start')
    game.choose(0)
    expect(game.current().id).toBe('mid')
    game.choose(0)
    expect(game.current().id).toBe('end')
    expect(game.path()).toEqual([
      { nodeId: 'start', choiceIndex: 0 },
      { nodeId: 'mid', choiceIndex: 0 },
    ])
  })

  it('ignores an out-of-range choice', () => {
    const game = createGame(validTree(), 'start')
    game.choose(7)
    expect(game.current().id).toBe('start')
    expect(game.path()).toEqual([])
  })

  it('throws on a choice whose target does not exist', () => {
    const tree = validTree()
    ;(tree.mid as QuestionNode).choices[0]!.next = 'ghost'
    const game = createGame(tree, 'start')
    game.choose(0)
    expect(() => game.choose(0)).toThrow(/unknown node "ghost"/)
  })

  it('ignores a choice made on a leaf', () => {
    const game = createGame(validTree(), 'start')
    game.choose(1)
    expect(game.current().kind).toBe('leaf')
    game.choose(0)
    expect(game.current().id).toBe('other')
    expect(game.path()).toHaveLength(1)
  })

  it('goes back one step, and is a no-op at the start', () => {
    const game = createGame(validTree(), 'start')
    game.choose(0)
    game.choose(0)
    game.back()
    expect(game.current().id).toBe('mid')
    game.back()
    expect(game.current().id).toBe('start')
    game.back()
    expect(game.current().id).toBe('start')
    expect(game.path()).toEqual([])
  })

  it('restarts from anywhere', () => {
    const game = createGame(validTree(), 'start')
    game.choose(0)
    game.choose(0)
    game.restart()
    expect(game.current().id).toBe('start')
    expect(game.path()).toEqual([])
  })

  it('hands out a copy of the path', () => {
    const game = createGame(validTree(), 'start')
    game.choose(0)
    const stolen = game.path()
    stolen.push({ nodeId: 'mid', choiceIndex: 0 })
    expect(game.path()).toHaveLength(1)
  })
})

describe('validateTree', () => {
  it('passes a valid tree', () => {
    expect(validateTree(validTree(), 'start')).toEqual([])
  })

  it('catches a dangling next', () => {
    const tree = validTree()
    ;(tree.mid as QuestionNode).choices[0]!.next = 'ghost'
    const kinds = validateTree(tree, 'start').map((v) => v.kind)
    expect(kinds).toContain('unknown-target')
  })

  it('catches an orphan node', () => {
    const tree = validTree()
    tree.orphan = leaf('orphan', 'issue')
    const violations = validateTree(tree, 'start')
    expect(violations).toEqual([
      { kind: 'unreachable', nodeId: 'orphan', detail: expect.any(String) },
    ])
  })

  it('catches a question node with no choices', () => {
    const tree = validTree()
    ;(tree.mid as QuestionNode).choices = []
    const kinds = validateTree(tree, 'start').map((v) => v.kind)
    expect(kinds).toContain('no-choices')
    // `end` is only reachable through `mid`
    expect(kinds).toContain('unreachable')
  })

  it('names a missing start node instead of flooding with unreachables', () => {
    const violations = validateTree(validTree(), 'nope')
    expect(violations.map((v) => v.kind)).toEqual(['unknown-start'])
  })

  it('catches an id that disagrees with its index', () => {
    const tree = validTree()
    tree.duplicate = leaf('end', 'issue')
    ;(tree.start as QuestionNode).choices.push({
      label: l10n('dup'),
      comment: l10n('dup'),
      next: 'duplicate',
    })
    const kinds = validateTree(tree, 'start').map((v) => v.kind)
    expect(kinds).toEqual(['duplicate-id'])
  })
})
