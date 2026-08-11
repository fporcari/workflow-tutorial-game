import { beforeEach, describe, expect, it } from 'vitest'
import { startId, tree } from '../src/content'
import { createGame } from '../src/engine/engine'
import type { Game, PanelEffect } from '../src/engine/types'
import { createPanel, renderPanelBody } from '../src/panel/panel'
import { EMPTY_PANEL, applyEffect, replay } from '../src/panel/state'
import type { PanelState } from '../src/panel/state'
import { createRouter } from '../src/ui/router'

/** Follows the choice that leads to each named node; throws when there is none. */
function walk(game: Game, ...targets: string[]): void {
  for (const target of targets) {
    const node = game.current()
    if (node.kind !== 'question') throw new Error(`"${node.id}" is a leaf, cannot reach "${target}"`)
    const index = node.choices.findIndex((choice) => choice.next === target)
    if (index < 0) throw new Error(`"${node.id}" has no choice leading to "${target}"`)
    game.choose(index)
  }
}

/** The road a plan actually takes unattended: plan, a green phase, a failed one, its repair, the close. */
const AUTONOMOUS_WALK = [
  'entry-notes',
  'entry-focus',
  'scope-workflow',
  'write-workflow',
  'entry-mode',
  'run-workflow',
  'execute-phase-agent',
  'run-workflow',
  'execute-phase-agent',
  'repair-phase',
  'run-workflow',
  'finalize-workflow',
]

beforeEach(() => {
  document.body.replaceChildren()
  window.location.hash = ''
})

describe('applyEffect', () => {
  it('records the plan file, with the slug the effect names', () => {
    expect(applyEffect(EMPTY_PANEL, { kind: 'planCreated', slug: 'demo' }).planSlug).toBe('demo')
  })

  it('falls back to a placeholder slug when the effect omits it', () => {
    expect(applyEffect(EMPTY_PANEL, { kind: 'planCreated' }).planSlug).toBeTruthy()
  })

  it('appends a phase as pending', () => {
    const state = applyEffect(EMPTY_PANEL, { kind: 'phaseAdded', title: 'Scaffold' })
    expect(state.phases).toEqual([{ title: 'Scaffold', state: ' ' }])
  })

  it('sets the state of an existing phase and leaves the others alone', () => {
    const two = [
      { kind: 'phaseAdded', title: 'One' },
      { kind: 'phaseAdded', title: 'Two' },
    ] satisfies PanelEffect[]
    const seeded = two.reduce(applyEffect, EMPTY_PANEL)
    const after = applyEffect(seeded, { kind: 'phaseState', index: 1, state: '!' })
    expect(after.phases.map((phase) => phase.state)).toEqual([' ', '!'])
  })

  it('ignores a phase index nothing carries', () => {
    const state = applyEffect(EMPTY_PANEL, { kind: 'phaseState', index: 3, state: 'x' })
    expect(state).toEqual(EMPTY_PANEL)
  })

  it('appends commits in order', () => {
    const commits = [
      { kind: 'commit', message: 'wf: plan' },
      { kind: 'commit', message: 'wf(phase 1): a' },
    ] satisfies PanelEffect[]
    const state = commits.reduce<PanelState>(applyEffect, EMPTY_PANEL)
    expect(state.commits).toEqual(['wf: plan', 'wf(phase 1): a'])
  })

  it('never mutates the state it is given', () => {
    const before = applyEffect(EMPTY_PANEL, { kind: 'phaseAdded', title: 'One' })
    const snapshot = JSON.stringify(before)
    applyEffect(before, { kind: 'phaseState', index: 0, state: 'x' })
    applyEffect(before, { kind: 'commit', message: 'wf: something' })
    expect(JSON.stringify(before)).toBe(snapshot)
  })
})

describe('replay', () => {
  it('is empty before anything is walked', () => {
    expect(replay(tree, [])).toEqual(EMPTY_PANEL)
  })

  it('shows the plan on disk once /write-workflow has run', () => {
    const game = createGame(tree, startId)
    walk(game, 'entry-notes', 'entry-focus', 'scope-workflow', 'write-workflow', 'entry-mode')

    const state = replay(tree, game.path())
    expect(state.planSlug).toBe('workflow-tutorial-game')
    expect(state.phases).toHaveLength(3)
    expect(state.commits).toContain('wf: plan for workflow-tutorial-game')
  })

  it('undoes a step by recomputing, not by inverting it', () => {
    const game = createGame(tree, startId)
    walk(game, ...AUTONOMOUS_WALK)
    const full = replay(tree, game.path())

    game.back()
    const stepped = replay(tree, game.path())

    const shortened = createGame(tree, startId)
    walk(shortened, ...AUTONOMOUS_WALK.slice(0, -1))
    expect(stepped).toEqual(replay(tree, shortened.path()))
    expect(stepped).not.toEqual(full)
  })

  it('is empty again after restart', () => {
    const game = createGame(tree, startId)
    walk(game, ...AUTONOMOUS_WALK)
    game.restart()
    expect(replay(tree, game.path())).toEqual(EMPTY_PANEL)
  })

  it('mirrors a whole unattended run: every phase done, with a commit each', () => {
    const game = createGame(tree, startId)
    walk(game, ...AUTONOMOUS_WALK)
    const state = replay(tree, game.path())

    expect(state.phases.map((phase) => phase.state)).toEqual(['x', 'x', 'x'])
    state.phases.forEach((_phase, index) => {
      const commits = state.commits.filter(
        (message) => message.startsWith(`wf(phase ${index + 1}):`) && !message.includes('FAILED'),
      )
      expect(commits.length).toBeGreaterThanOrEqual(1)
    })
  })

  it('closes every phase on a run where nothing fails', () => {
    const game = createGame(tree, startId)
    walk(
      game,
      'entry-notes',
      'entry-focus',
      'scope-workflow',
      'write-workflow',
      'entry-mode',
      'run-workflow',
      'execute-phase-agent',
      'run-workflow',
      'finalize-workflow',
    )
    const state = replay(tree, game.path())

    expect(state.phases.map((phase) => phase.state)).toEqual(['x', 'x', 'x'])
    expect(state.commits.filter((message) => message.startsWith('wf(phase'))).toHaveLength(3)
  })

  it('closes phase 1 too on the direct road where every phase is [x]', () => {
    const game = createGame(tree, startId)
    walk(
      game,
      'entry-notes',
      'entry-focus',
      'scope-workflow',
      'write-workflow',
      'entry-mode',
      'run-workflow',
      'finalize-workflow',
    )
    const state = replay(tree, game.path())

    expect(state.phases.map((phase) => phase.state)).toEqual(['x', 'x', 'x'])
    expect(state.commits.some((message) => message.startsWith('wf(phase 1):'))).toBe(true)
  })

  it('does not grow a duplicate commit when the walk loops', () => {
    const game = createGame(tree, startId)
    walk(game, 'entry-notes', 'entry-focus', 'scope-workflow', 'write-workflow', 'entry-mode')
    walk(game, 'run-workflow', 'execute-phase-agent', 'run-workflow')
    const once = replay(tree, game.path()).commits

    walk(game, 'execute-phase-agent', 'run-workflow')
    expect(replay(tree, game.path()).commits).toEqual(once)
  })

  it('walks a phase through `[!]` before the repair closes it `[x]`', () => {
    const game = createGame(tree, startId)
    walk(game, ...AUTONOMOUS_WALK.slice(0, AUTONOMOUS_WALK.indexOf('repair-phase') + 1))

    const failed = replay(tree, game.path())
    expect(failed.phases[1]?.state).toBe('!')
    expect(failed.commits.some((message) => message.includes('FAILED'))).toBe(true)

    walk(game, 'run-workflow')
    expect(replay(tree, game.path()).phases[1]?.state).toBe('x')
  })
})

describe('renderPanelBody', () => {
  it('says nothing is on disk yet at the start', () => {
    const body = renderPanelBody(EMPTY_PANEL, 'it')
    expect(body.querySelector('.panel__empty')?.textContent).toBeTruthy()
    expect(body.querySelector('.panel__phases')).toBeNull()
  })

  it('shows the plan path, the phase glyphs and the commits', () => {
    const state: PanelState = {
      planSlug: 'demo',
      phases: [
        { title: 'One', state: 'x' },
        { title: 'Two', state: '!' },
      ],
      commits: ['wf: plan for demo'],
    }
    const body = renderPanelBody(state, 'en')

    expect(body.querySelector('.panel__file')?.textContent).toBe('.phased/active/demo/plan.md')
    expect([...body.querySelectorAll('.panel__glyph')].map((el) => el.textContent)).toEqual([
      '[x]',
      '[!]',
    ])
    expect(body.querySelector('.panel__phase-title')?.textContent).toBe('Phase 1: One')
    expect(body.querySelector('.panel__commit')?.textContent).toBe('wf: plan for demo')
  })

  it('renders its headings in the chosen language', () => {
    const state: PanelState = { planSlug: 'demo', phases: [], commits: ['wf: plan for demo'] }
    const it = renderPanelBody(state, 'it').querySelector('.panel__heading')?.textContent
    const en = renderPanelBody(state, 'en').querySelector('.panel__heading')?.textContent
    expect(it).toBe('Commit')
    expect(en).toBe('Commits')
  })
})

describe('createPanel', () => {
  it('collapses and reopens the drawer on its toggle', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const panel = createPanel(host)
    panel.update(EMPTY_PANEL, 'it')

    const toggle = () => host.querySelector<HTMLButtonElement>('.panel__toggle')
    expect(host.querySelector('.panel__body--collapsed')).toBeNull()
    expect(toggle()?.getAttribute('aria-expanded')).toBe('true')

    toggle()?.click()
    expect(host.querySelector('.panel__body--collapsed')).not.toBeNull()
    expect(toggle()?.getAttribute('aria-expanded')).toBe('false')

    toggle()?.click()
    expect(host.querySelector('.panel__body--collapsed')).toBeNull()

    panel.stop()
  })

  it('stops answering its toggle once stopped', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const panel = createPanel(host)
    panel.update(EMPTY_PANEL, 'it')
    panel.stop()

    host.querySelector<HTMLButtonElement>('.panel__toggle')?.click()
    expect(host.querySelector('.panel__body--collapsed')).toBeNull()
  })
})

describe('the panel beside the game', () => {
  it('follows the walk through the router, in the current language', () => {
    const mount = document.createElement('div')
    const host = document.createElement('div')
    document.body.append(mount, host)

    const panel = createPanel(host)
    const router = createRouter({
      tree,
      startId,
      mount,
      storage: null,
      onNavigate: (game, lang) => panel.update(replay(tree, game.path()), lang),
    })
    router.start()

    expect(host.querySelector('.panel__empty')).not.toBeNull()

    // Down to the plan: long work, no notes, focus first, then the plan itself.
    const walkThroughCards = (...indexes: number[]) => {
      for (const index of indexes) {
        mount.querySelectorAll<HTMLButtonElement>('.card')[index]?.click()
      }
    }
    walkThroughCards(1, 1, 0, 0, 0)

    expect(host.querySelector('.panel__file')?.textContent).toBe(
      '.phased/active/workflow-tutorial-game/plan.md',
    )
    expect(host.querySelectorAll('.panel__phase')).toHaveLength(3)

    router.stop()
    panel.stop()
  })
})
