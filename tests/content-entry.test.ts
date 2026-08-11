import { describe, expect, it } from 'vitest'
import { buildTree, startId, tree } from '../src/content'
import { entryNodes } from '../src/content/entry'
import { validateTree } from '../src/engine/validate'
import { createGame } from '../src/engine/engine'
import type { GameNode } from '../src/engine/types'

describe('entry tree', () => {
  it('is structurally valid', () => {
    expect(validateTree(tree, startId)).toEqual([])
  })

  it('starts at the "is this long work?" question', () => {
    expect(startId).toBe('entry-long')
    expect(tree[startId]?.kind).toBe('question')
  })

  it('carries the four entry destinations', () => {
    for (const id of ['free-claude', 'import-workflow', 'scope-workflow', 'write-workflow']) {
      expect(tree[id], `missing entry destination "${id}"`).toBeDefined()
    }
    expect(tree['free-claude']?.kind).toBe('leaf')
    expect(tree['import-workflow']?.kind).toBe('leaf')
  })

  it('hands the two execution modes over to the lifecycle subtrees', () => {
    expect(tree['execute-phase']?.kind).toBe('question')
    expect(tree['run-workflow']?.kind).toBe('question')
  })

  it('routes short work straight out of the workflow', () => {
    const game = createGame(tree, startId)
    game.choose(0)
    expect(game.current().id).toBe('free-claude')
  })

  it('walks the full scope → write → mode road', () => {
    const game = createGame(tree, startId)
    game.choose(1) // long work
    game.choose(1) // no notes to import
    game.choose(0) // bring it into focus
    expect(game.current().id).toBe('scope-workflow')
    game.choose(0)
    expect(game.current().id).toBe('write-workflow')
    game.choose(0)
    expect(game.current().id).toBe('entry-mode')
    game.choose(0)
    expect(game.current().id).toBe('execute-phase')
  })

  it('sends a vague free chat back to scoping, a sharp one to the plan', () => {
    const game = createGame(tree, startId)
    game.choose(1)
    game.choose(1)
    game.choose(1) // talk it through first
    expect(game.current().id).toBe('free-chat-then')
    game.choose(0)
    expect(game.current().id).toBe('scope-workflow')
    game.back()
    game.choose(1)
    expect(game.current().id).toBe('write-workflow')
  })

  it('gives every choice a bilingual label and comment', () => {
    for (const node of entryNodes) {
      if (node.kind !== 'question') continue
      for (const choice of node.choices) {
        expect(choice.label.it.length, `${node.id} label it`).toBeGreaterThan(0)
        expect(choice.label.en.length, `${node.id} label en`).toBeGreaterThan(0)
        expect(choice.comment.it.length, `${node.id} comment it`).toBeGreaterThan(0)
        expect(choice.comment.en.length, `${node.id} comment en`).toBeGreaterThan(0)
      }
    }
  })

})

describe('buildTree', () => {
  const stub = (id: string): GameNode => ({
    kind: 'leaf',
    id,
    skill: id,
    title: { it: id, en: id },
  })

  it('merges several node groups', () => {
    expect(Object.keys(buildTree([stub('a')], [stub('b')]))).toEqual(['a', 'b'])
  })

  it('refuses a duplicate id instead of silently dropping a node', () => {
    expect(() => buildTree([stub('a')], [stub('a')])).toThrow(/duplicate node id "a"/)
  })
})
