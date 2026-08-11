import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startId, tree } from '../src/content'
import { createRouter, findPath, hashForNode, nodeIdFromHash, routeFromHash } from '../src/ui/router'
import type { Router } from '../src/ui/router'
import { renderScene } from '../src/ui/scene'
import type { ScenePhase } from '../src/ui/scene'
import type { QuestionNode } from '../src/engine/types'

const start = tree[startId] as QuestionNode

/** What the formatter leaves visible: the text without its `**`/backtick markers. */
function plain(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1')
}

/** Routers left listening leak `hashchange` handlers onto the shared window. */
const active: Router[] = []

function mountRouter(storage: Map<string, string> = new Map()) {
  const mount = document.createElement('div')
  document.body.append(mount)
  const router = createRouter({
    tree,
    startId,
    mount,
    storage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => void storage.set(key, value),
    },
  })
  active.push(router)
  router.start()
  return { mount, router, storage }
}

function cards(mount: HTMLElement): HTMLButtonElement[] {
  return [...mount.querySelectorAll<HTMLButtonElement>('.card')]
}

function sceneNodeId(mount: HTMLElement): string | null {
  return mount.querySelector('.scene')?.getAttribute('data-node') ?? null
}

/** The router listens for real `hashchange` events; the tests fire them by hand. */
function browserGoesTo(hash: string): void {
  window.location.hash = hash
  window.dispatchEvent(new Event('hashchange'))
}

beforeEach(() => {
  document.body.replaceChildren()
  window.location.hash = ''
})

afterEach(() => {
  while (active.length > 0) active.pop()?.stop()
})

describe('renderScene', () => {
  it('shows the question and one card per choice', () => {
    const scene = renderScene(start, 'it', undefined, [])

    expect(scene.querySelector('.scene__question')?.textContent).toBe(plain(start.question.it))
    expect(scene.querySelectorAll('.card')).toHaveLength(start.choices.length)
    expect(scene.querySelector('.card__label')?.textContent).toBe(plain(start.choices[0]!.label.it))
    expect(scene.querySelector('.card__comment')?.textContent).toBe(plain(start.choices[0]!.comment.it))
  })

  it('renders markers as elements, never as literal characters', () => {
    const node = tree['entry-notes'] as QuestionNode
    const scene = renderScene(node, 'it', undefined, [])

    expect(scene.textContent).not.toContain('`')
    expect(scene.textContent).not.toContain('**')
    expect(scene.querySelector('.card__comment code')).not.toBeNull()
  })

  it('renders a leaf with its title and skill', () => {
    const leaf = tree['free-claude']
    if (leaf?.kind !== 'leaf') throw new Error('free-claude must be a leaf')

    const scene = renderScene(leaf, 'en', undefined, [])
    expect(scene.querySelector('.scene__title')?.textContent).toBe(plain(leaf.title.en))
    expect(scene.querySelector('.scene__skill')?.textContent).toContain(leaf.skill)
  })
})

describe('the example on a card', () => {
  /** A plan mid-run: one phase done, one running, one still to come. */
  const PLAN: ScenePhase[] = [
    { title: 'Catalogue page', state: 'x' },
    { title: 'Cart and checkout', state: '>' },
    { title: 'Order confirmation', state: ' ' },
  ]

  it('shows the case under the comment, behind its own tag', () => {
    const scene = renderScene(start, 'it', undefined, [])
    const example = scene.querySelector('.card__example')

    expect(example?.querySelector('.card__example-tag')?.textContent).toBe('es.')
    expect(example?.textContent).toContain(plain(start.choices[0]!.example!.it))
  })

  it('names the phase the mirror has running, not a position', () => {
    const node = tree['run-workflow'] as QuestionNode
    const scene = renderScene(node, 'it', undefined, PLAN)

    expect(scene.textContent).toContain('Cart and checkout')
    expect(scene.textContent).not.toContain('{running')
  })

  it('follows the run: the same card names the next phase on the next pass', () => {
    const node = tree['execute-phase'] as QuestionNode
    const advanced: ScenePhase[] = [
      { title: 'Catalogue page', state: 'x' },
      { title: 'Cart and checkout', state: 'x' },
      { title: 'Order confirmation', state: '>' },
    ]

    expect(renderScene(node, 'it', undefined, PLAN).textContent).toContain('Cart and checkout')
    expect(renderScene(node, 'it', undefined, advanced).textContent).toContain('Order confirmation')
  })

  it('names the red phase where the card is about a failure', () => {
    const node = tree['repair-phase'] as QuestionNode
    const failed: ScenePhase[] = [
      { title: 'Catalogue page', state: 'x' },
      { title: 'Cart and checkout', state: '!' },
      { title: 'Order confirmation', state: ' ' },
    ]

    expect(renderScene(node, 'it', undefined, failed).textContent).toContain('Cart and checkout')
  })

  it('degrades to a readable phrase when no plan is in the mirror', () => {
    const node = tree['repair-phase'] as QuestionNode

    expect(renderScene(node, 'it', undefined, []).textContent).toContain('la fase rossa')
    expect(renderScene(node, 'en', undefined, []).textContent).toContain('the red phase')
    expect(renderScene(tree['finalize-workflow']!, 'it', undefined, []).textContent).toContain('fase 1')
  })

  it('closes the "and more remain" road when the plan is on its last phase', () => {
    const node = tree['execute-phase'] as QuestionNode
    const lastPhase: ScenePhase[] = [
      { title: 'Catalogue page', state: 'x' },
      { title: 'Cart and checkout', state: 'x' },
      { title: 'Order confirmation', state: '>' },
    ]

    const blocked = renderScene(node, 'it', undefined, lastPhase).querySelector('.card--blocked')
    expect(blocked).not.toBeNull()
    expect((blocked as HTMLButtonElement).disabled).toBe(true)
    expect(blocked?.textContent).toContain("l'ultima")
    // Mid-plan the same card is a road like any other.
    expect(renderScene(node, 'it', undefined, PLAN).querySelector('.card--blocked')).toBeNull()
  })

  it('leaves a passage without one: a single choice is not a fork', () => {
    const node = tree['scope-workflow'] as QuestionNode

    expect(node.choices).toHaveLength(1)
    expect(renderScene(node, 'it', undefined, PLAN).querySelector('.card__example')).toBeNull()
  })
})

describe('router', () => {
  it('renders the start node and disables back there', () => {
    const { mount } = mountRouter()

    expect(sceneNodeId(mount)).toBe(startId)
    expect(mount.querySelector<HTMLButtonElement>('[data-action="back"]')?.disabled).toBe(true)
    expect(window.location.hash).toBe(hashForNode(startId))
  })

  it('navigates when a card is clicked, and the URL carries the walk', () => {
    const { mount } = mountRouter()
    const target = start.choices[1]?.next

    cards(mount)[1]?.click()

    expect(sceneNodeId(mount)).toBe(target)
    expect(window.location.hash).toBe(hashForNode(target!, [{ nodeId: startId, choiceIndex: 1 }]))
  })

  it('goes back and restarts', () => {
    const { mount } = mountRouter()

    cards(mount)[1]?.click()
    cards(mount)[0]?.click()
    mount.querySelector<HTMLButtonElement>('[data-action="back"]')?.click()
    expect(sceneNodeId(mount)).toBe(start.choices[1]?.next)

    mount.querySelector<HTMLButtonElement>('[data-action="restart"]')?.click()
    expect(sceneNodeId(mount)).toBe(startId)
  })

  it('wears the plugin mark, with its two brand colours', () => {
    const { mount } = mountRouter()
    const logo = mount.querySelector('.brand .logo')

    expect(logo).not.toBeNull()
    expect(mount.querySelector('.brand__eyebrow')?.textContent).toBe('CLAUDE CODE')
    // Both halves of the mark answer the theme instead of being baked in.
    const fills = [...logo!.querySelectorAll('rect')].map((rect) => rect.getAttribute('fill'))
    expect(fills).toContain('var(--logo-ink)')
    expect(fills).toContain('var(--accent)')
  })

  it('names the page in prose, in the header and in the tab', () => {
    const { mount } = mountRouter()

    const title = mount.querySelector('.header__title')?.textContent
    expect(title).toBe('The phased workflow — tutorial')
    // Never a slug: up there it would read as the workflow being walked.
    expect(title).not.toMatch(/^[a-z0-9-]+$/)
    expect(document.title).toBe(title)

    mount.querySelector<HTMLButtonElement>('[data-lang="it"]')?.click()
    expect(mount.querySelector('.header__title')?.textContent).toBe('Workflow a fasi — tutorial')
    expect(document.title).toBe('Workflow a fasi — tutorial')
  })

  it('opens in English, and swaps every visible string when toggled', () => {
    const { mount, storage } = mountRouter()

    expect(mount.querySelector('.scene__question')?.textContent).toBe(plain(start.question.en))
    expect(document.documentElement.lang).toBe('en')

    mount.querySelector<HTMLButtonElement>('[data-lang="it"]')?.click()

    expect(mount.querySelector('.scene__question')?.textContent).toBe(plain(start.question.it))
    expect(document.documentElement.lang).toBe('it')
    expect(storage.get('lang')).toBe('it')
  })

  it('starts in the language read from storage, over the default', () => {
    const { mount } = mountRouter(new Map([['lang', 'it']]))

    expect(mount.querySelector('.scene__question')?.textContent).toBe(plain(start.question.it))
  })

  it('opens a deep link on the node its hash names', () => {
    window.location.hash = hashForNode('entry-notes')
    const { mount, router } = mountRouter()

    expect(sceneNodeId(mount)).toBe('entry-notes')
    expect(router.game.path().length).toBeGreaterThan(0)
  })

  it('restores the exact walk a deep link carries in ?p=', () => {
    window.location.hash = '#/n/write-workflow?p=1,1,0,0'
    const { mount, router } = mountRouter()

    expect(sceneNodeId(mount)).toBe('write-workflow')
    expect(router.game.path().map((step) => step.choiceIndex)).toEqual([1, 1, 0, 0])
  })

  it('falls back to the shortest walk when ?p= does not lead to the node', () => {
    window.location.hash = '#/n/write-workflow?p=0,0'
    const { mount, router } = mountRouter()

    expect(sceneNodeId(mount)).toBe('write-workflow')
    expect(router.game.path()).toEqual(findPath(tree, startId, 'write-workflow'))
  })

  it('follows a browser back to the previous node by undoing one step', () => {
    const { mount, router } = mountRouter()
    cards(mount)[1]?.click() // entry-notes
    cards(mount)[1]?.click() // entry-focus

    browserGoesTo(hashForNode('entry-notes'))

    expect(sceneNodeId(mount)).toBe('entry-notes')
    expect(router.game.path()).toHaveLength(1)
  })

  it('follows an external hash change onto any node', () => {
    const { mount } = mountRouter()

    browserGoesTo(hashForNode('run-workflow'))

    expect(sceneNodeId(mount)).toBe('run-workflow')
  })

  it('stops reacting to clicks and hash changes once stopped', () => {
    const { mount, router } = mountRouter()
    router.stop()

    cards(mount)[1]?.click()
    expect(sceneNodeId(mount)).toBe(startId)

    browserGoesTo(hashForNode('run-workflow'))
    expect(sceneNodeId(mount)).toBe(startId)
  })
})

describe('hash helpers', () => {
  it('reads a node id out of the hash and falls back to the start', () => {
    expect(nodeIdFromHash('#/n/entry-notes', startId)).toBe('entry-notes')
    expect(nodeIdFromHash('#/', startId)).toBe(startId)
    expect(nodeIdFromHash('', startId)).toBe(startId)
  })

  it('round-trips the walked path through ?p=', () => {
    const path = [
      { nodeId: 'a', choiceIndex: 1 },
      { nodeId: 'b', choiceIndex: 0 },
    ]
    const route = routeFromHash(hashForNode('c', path), startId)
    expect(route.id).toBe('c')
    expect(route.steps).toEqual([1, 0])
    expect(routeFromHash(hashForNode('c'), startId).steps).toBeUndefined()
  })

  it('finds a walk to any reachable node, and none to an unknown one', () => {
    const path = findPath(tree, startId, 'run-workflow')
    expect(path).not.toBeNull()
    expect(path!.length).toBeGreaterThan(0)
    expect(findPath(tree, startId, 'nope')).toBeNull()
    expect(findPath(tree, startId, startId)).toEqual([])
  })
})
