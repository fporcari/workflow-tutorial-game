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

  it('takes the phase commit message from the plan it is given', () => {
    const seeded = [
      { kind: 'phaseAdded', title: 'One' },
      { kind: 'phaseAdded', title: 'Two' },
    ] satisfies PanelEffect[]
    const state = seeded.reduce<PanelState>(applyEffect, EMPTY_PANEL)

    expect(applyEffect(state, { kind: 'phaseCommit', index: 0 }).commits).toEqual([
      'wf(phase 1): One',
    ])
    expect(applyEffect(state, { kind: 'phaseCommit', index: 1, failed: true }).commits).toEqual([
      'wf(phase 2): FAILED — Two',
    ])
    expect(applyEffect(state, { kind: 'phaseCommit', index: 7 })).toEqual(state)
  })

  it('closes every phase still open, whatever the plan holds', () => {
    const seeded = [
      { kind: 'phaseAdded', title: 'One' },
      { kind: 'phaseAdded', title: 'Two' },
      { kind: 'phaseAdded', title: 'Three' },
      { kind: 'phaseState', index: 0, state: 'x' },
      { kind: 'phaseCommit', index: 0 },
      { kind: 'phaseState', index: 1, state: '!' },
    ] satisfies PanelEffect[]
    const state = applyEffect(seeded.reduce<PanelState>(applyEffect, EMPTY_PANEL), {
      kind: 'phasesAllDone',
    })

    expect(state.phases.map((phase) => phase.state)).toEqual(['x', 'x', 'x'])
    // The phase already done does not commit twice; the other two owe one each.
    expect(state.commits).toEqual([
      'wf(phase 1): One',
      'wf(phase 2): Two',
      'wf(phase 3): Three',
    ])
  })

  it('names the squash commit after the plan in the mirror, and marks it delivered', () => {
    const state = applyEffect({ ...EMPTY_PANEL, planSlug: 'demo' }, { kind: 'squashCommit' })
    expect(state.commits).toEqual(['demo (squashed, .phased/ dropped)'])
    expect(state.delivered).toBe(true)
  })

  it('records the workflow branch and the parent it was cut from', () => {
    const state = applyEffect(EMPTY_PANEL, {
      kind: 'branchCreated',
      name: 'wf/demo',
      parent: 'develop',
    })
    expect(state.branch).toEqual({ name: 'wf/demo', parent: 'develop' })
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

  it('has nothing on disk until the mode question is answered', () => {
    const game = createGame(tree, startId)
    walk(game, 'entry-notes', 'entry-focus', 'scope-workflow', 'write-workflow', 'entry-mode')

    expect(replay(tree, game.path())).toEqual(EMPTY_PANEL)
  })

  it('creates a different plan on each side of the mode fork', () => {
    const toMode = () => {
      const game = createGame(tree, startId)
      walk(game, 'entry-notes', 'entry-focus', 'scope-workflow', 'write-workflow', 'entry-mode')
      return game
    }

    const interactive = toMode()
    walk(interactive, 'execute-phase')
    const byHand = replay(tree, interactive.path())

    const autonomous = toMode()
    walk(autonomous, 'run-workflow')
    const unattended = replay(tree, autonomous.path())

    expect(byHand.planSlug).toBe('sales-storefront')
    expect(byHand.commits).toContain('wf: plan for sales-storefront')
    expect(unattended.planSlug).toBe('sales-backoffice')
    expect(unattended.commits).toContain('wf: plan for sales-backoffice')

    // The branch, and the parent it was cut from, exist from the first moment.
    expect(byHand.branch).toEqual({ name: 'wf/sales-storefront', parent: 'main' })
    expect(unattended.branch).toEqual({ name: 'wf/sales-backoffice', parent: 'develop' })

    // Few large phases against many small ones: the fork's own lesson, mirrored.
    expect(byHand.phases.length).toBeLessThan(unattended.phases.length)
    expect(byHand.phases.map((phase) => phase.title)).not.toEqual(
      unattended.phases.map((phase) => phase.title),
    )
    // Whichever plan it is, the first phase is the one running.
    expect(byHand.phases[0]?.state).toBe('>')
    expect(unattended.phases[0]?.state).toBe('>')
  })

  it('never shows a phase of the tutorial project itself', () => {
    const game = createGame(tree, startId)
    walk(game, ...AUTONOMOUS_WALK)
    const titles = replay(tree, game.path()).phases.map((phase) => phase.title)

    expect(titles).not.toContain('Decision-tree engine')
    expect(replay(tree, game.path()).planSlug).not.toBe('workflow-tutorial-game')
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

    expect(state.phases.map((phase) => phase.state)).toEqual(state.phases.map(() => 'x'))
    state.phases.forEach((phase, index) => {
      // The commit names the phase of this plan, not a title written by hand.
      expect(state.commits).toContain(`wf(phase ${index + 1}): ${phase.title}`)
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

    expect(state.phases.every((phase) => phase.state === 'x')).toBe(true)
    expect(state.commits.filter((message) => message.startsWith('wf(phase'))).toHaveLength(
      state.phases.length,
    )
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

    expect(state.phases.every((phase) => phase.state === 'x')).toBe(true)
    expect(state.commits.some((message) => message.startsWith('wf(phase 1):'))).toBe(true)
  })

  it('walks one phase per pass through the launcher, and never repeats a commit', () => {
    const game = createGame(tree, startId)
    walk(game, 'entry-notes', 'entry-focus', 'scope-workflow', 'write-workflow', 'entry-mode')
    walk(game, 'run-workflow', 'execute-phase-agent', 'run-workflow')
    expect(replay(tree, game.path()).phases.map((phase) => phase.state).slice(0, 3)).toEqual([
      'x',
      '>',
      ' ',
    ])

    walk(game, 'execute-phase-agent', 'run-workflow')
    const twice = replay(tree, game.path())
    expect(twice.phases.map((phase) => phase.state).slice(0, 3)).toEqual(['x', 'x', '>'])
    expect(new Set(twice.commits).size, 'a commit landed twice').toBe(twice.commits.length)
  })

  it('stops advancing at the last phase instead of closing the plan behind the card', () => {
    const game = createGame(tree, startId)
    walk(game, 'entry-notes', 'entry-focus', 'scope-workflow', 'write-workflow', 'entry-mode')
    walk(game, 'execute-phase')
    // The interactive plan is three phases; the loop is walked five times.
    for (let pass = 0; pass < 5; pass += 1) walk(game, 'execute-phase')

    const state = replay(tree, game.path())
    expect(state.phases.map((phase) => phase.state)).toEqual(['x', 'x', '>'])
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
      onNavigate: (_game, lang, state) => panel.update(state, lang),
    })
    router.start()

    expect(host.querySelector('.panel__empty')).not.toBeNull()

    // Down to the plan: long work, no notes, focus first, the plan, and the
    // mode answer that decides which plan gets written.
    const walkThroughCards = (...indexes: number[]) => {
      for (const index of indexes) {
        mount.querySelectorAll<HTMLButtonElement>('.card')[index]?.click()
      }
    }
    walkThroughCards(1, 1, 0, 0, 0, 0)

    expect(host.querySelector('.panel__file')?.textContent).toBe(
      '.phased/active/sales-storefront/plan.md',
    )
    expect(host.querySelector('.panel__branch-name')?.textContent).toBe('wf/sales-storefront')
    expect(host.querySelector('.panel__branch-parent')?.textContent).toContain('main')
    expect(host.querySelectorAll('.panel__phase')).toHaveLength(3)

    // The card the player is looking at names the phase the mirror shows.
    expect(mount.querySelector('.card__example')?.textContent).toContain('Catalogue page')

    router.stop()
    panel.stop()
  })
})
