import { describe, expect, it } from 'vitest'
import { startId, tree } from '../src/content'
import { lifecycleNodes } from '../src/content/lifecycle'
import { validateTree } from '../src/engine/validate'
import { createGame } from '../src/engine/engine'

/** The plugin's twelve skills — the game must route to every one of them. */
const PLUGIN_SKILLS = [
  'scope-workflow',
  'write-workflow',
  'import-workflow',
  'execute-phase',
  'execute-phase-agent',
  'run-workflow',
  'repair-phase',
  'resume-workflow',
  'finalize-workflow',
  'finalize-workflow-agent',
  'issue',
  'pull-request',
]

/** Leaves that end the walk without naming a plugin skill. */
const NON_SKILL_LEAVES = ['free-claude', 'workflow-closed']

describe('full tree', () => {
  it('is structurally valid with the lifecycle subtrees merged in', () => {
    expect(validateTree(tree, startId)).toEqual([])
  })

  it('routes to each of the twelve plugin skills', () => {
    for (const skill of PLUGIN_SKILLS) {
      expect(tree[skill], `no node routes to "${skill}"`).toBeDefined()
    }
  })

  it('never names a skill that does not exist', () => {
    for (const node of Object.values(tree)) {
      if (node.kind !== 'leaf') continue
      expect(
        [...PLUGIN_SKILLS, ...NON_SKILL_LEAVES],
        `leaf "${node.id}" claims skill "${node.skill}"`,
      ).toContain(node.skill)
    }
  })

  it('has no temporary lifecycle leaves left', () => {
    expect(tree['life-interactive']).toBeUndefined()
    expect(tree['life-autonomous']).toBeUndefined()
  })
})

describe('entry-mode hands over to the lifecycle', () => {
  const toEntryMode = () => {
    const game = createGame(tree, startId)
    game.choose(1) // long work
    game.choose(1) // nothing to import
    game.choose(0) // bring it into focus
    game.choose(0) // write the plan
    game.choose(0) // pick the execution mode
    expect(game.current().id).toBe('entry-mode')
    return game
  }

  it('sends visual work to the interactive lifecycle', () => {
    const game = toEntryMode()
    game.choose(0)
    expect(game.current().id).toBe('execute-phase')
  })

  it('sends measurable work to the autonomous lifecycle', () => {
    const game = toEntryMode()
    game.choose(1)
    expect(game.current().id).toBe('run-workflow')
  })
})

describe('interactive lifecycle', () => {
  const atExecutePhase = () => {
    const game = createGame(tree, 'execute-phase')
    return game
  }

  it('opens the mockup gate on a ui phase and comes back to the phase', () => {
    const game = atExecutePhase()
    game.choose(0)
    expect(game.current().id).toBe('ui-mockup')
    game.choose(0) // reject: the gate loops
    expect(game.current().id).toBe('ui-mockup')
    game.choose(1) // approve
    expect(game.current().id).toBe('execute-phase')
  })

  it('routes a failed phase to the repair and a lost session to the resume', () => {
    const game = atExecutePhase()
    game.choose(2)
    expect(game.current().id).toBe('repair-phase')
    game.restart()
    game.choose(3)
    expect(game.current().id).toBe('resume-workflow')
  })

  it('closes on finalize when every phase is done', () => {
    const game = atExecutePhase()
    game.choose(4)
    expect(game.current().id).toBe('finalize-workflow')
  })
})

describe('autonomous lifecycle', () => {
  const atRun = () => createGame(tree, 'run-workflow')

  it('shows the per-phase agentic loop and returns to the launcher when green', () => {
    const game = atRun()
    game.choose(0)
    expect(game.current().id).toBe('execute-phase-agent')
    game.choose(0)
    expect(game.current().id).toBe('run-workflow')
  })

  it('sends a failed phase to the repair, and a red baseline to supervision', () => {
    const game = atRun()
    game.choose(0)
    game.choose(1)
    expect(game.current().id).toBe('repair-phase')
    game.back()
    game.choose(2)
    expect(game.current().id).toBe('resume-workflow')
  })

  it('stops for the human after one failed repair, unless the marker is deleted', () => {
    const game = atRun()
    game.choose(1)
    expect(game.current().id).toBe('repair-phase')
    game.choose(2)
    expect(game.current().id).toBe('repair-idempotency')
    game.choose(1)
    expect(game.current().id).toBe('resume-workflow')
    game.back()
    game.choose(0) // delete the marker: one more round
    expect(game.current().id).toBe('repair-phase')
  })

  it('asks stop-work, and both answers lead somewhere', () => {
    const game = atRun()
    game.choose(2)
    expect(game.current().id).toBe('stop-work')
    game.choose(0) // granted
    expect(game.current().id).toBe('resume-workflow')
    game.back()
    game.choose(1) // denied, or no reply
    expect(game.current().id).toBe('run-workflow')
  })
})

describe('side roads', () => {
  it('reaches /issue from the entry question and hands over to the plan', () => {
    const game = createGame(tree, startId)
    game.choose(1) // long work
    game.choose(2) // it starts from an issue
    expect(game.current().id).toBe('issue')
    game.choose(0)
    expect(game.current().id).toBe('write-workflow')
  })

  it('reaches the read-only finalize review, the PR and the closed workflow', () => {
    const game = createGame(tree, 'finalize-workflow')
    game.choose(0)
    expect(game.current().id).toBe('finalize-workflow-agent')
    game.restart()
    game.choose(1)
    expect(game.current().id).toBe('pull-request')
    game.restart()
    game.choose(2)
    expect(game.current().id).toBe('workflow-closed')
  })
})

describe('lifecycle content conventions', () => {
  it('gives every choice a bilingual label and comment', () => {
    for (const node of lifecycleNodes) {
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
