import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startId, tree } from '../src/content'
import { createRouter, findPath, hashForNode, nodeIdFromHash, routeFromHash } from '../src/ui/router'
import type { Router } from '../src/ui/router'
import { renderScene } from '../src/ui/scene'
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
    const scene = renderScene(start, 'it', undefined)

    expect(scene.querySelector('.scene__question')?.textContent).toBe(plain(start.question.it))
    expect(scene.querySelectorAll('.card')).toHaveLength(start.choices.length)
    expect(scene.querySelector('.card__label')?.textContent).toBe(plain(start.choices[0]!.label.it))
    expect(scene.querySelector('.card__comment')?.textContent).toBe(plain(start.choices[0]!.comment.it))
  })

  it('renders markers as elements, never as literal characters', () => {
    const node = tree['entry-notes'] as QuestionNode
    const scene = renderScene(node, 'it', undefined)

    expect(scene.textContent).not.toContain('`')
    expect(scene.textContent).not.toContain('**')
    expect(scene.querySelector('.card__comment code')).not.toBeNull()
  })

  it('renders a leaf with its title and skill', () => {
    const leaf = tree['free-claude']
    if (leaf?.kind !== 'leaf') throw new Error('free-claude must be a leaf')

    const scene = renderScene(leaf, 'en', undefined)
    expect(scene.querySelector('.scene__title')?.textContent).toBe(plain(leaf.title.en))
    expect(scene.querySelector('.scene__skill')?.textContent).toContain(leaf.skill)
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

  it('swaps the visible strings when the language is toggled', () => {
    const { mount, storage } = mountRouter()

    mount.querySelector<HTMLButtonElement>('[data-lang="en"]')?.click()

    expect(mount.querySelector('.scene__question')?.textContent).toBe(plain(start.question.en))
    expect(document.documentElement.lang).toBe('en')
    expect(storage.get('lang')).toBe('en')
  })

  it('starts in the language read from storage', () => {
    const { mount } = mountRouter(new Map([['lang', 'en']]))

    expect(mount.querySelector('.scene__question')?.textContent).toBe(plain(start.question.en))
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
