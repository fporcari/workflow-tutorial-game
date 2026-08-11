import { beforeEach, describe, expect, it } from 'vitest'
import { startId, tree } from '../src/content'
import { explainerFor, explainers } from '../src/content/explainers'
import { formatInline, renderDiagram, renderExplainerPage } from '../src/ui/explainer'
import { createRouter, hashForExplainer, hashForNode, routeFromHash } from '../src/ui/router'
import { renderScene } from '../src/ui/scene'
import type { Lang } from '../src/engine/types'

const LANGS: Lang[] = ['it', 'en']
const nodeIds = Object.keys(tree)

/**
 * The topic map of the plan, enforced: each technical subtlety must be covered
 * by the explainer of the node it was assigned to, in both languages. The
 * markers are the plugin's own identifiers, so they are the same string in
 * Italian and in English — a translation that drops one loses the topic.
 */
const TOPIC_MAP: { node: string; markers: string[] }[] = [
  {
    node: 'run-workflow',
    markers: ['foreman.json', '[wf:', 'light mode', '/goal', 'auto mode', 'install'],
  },
  {
    node: 'execute-phase-agent',
    markers: ['baseline', 'done:', 'phase-verifier', 'commit'],
  },
  {
    node: 'finalize-workflow',
    markers: ['phase-verifier', 'ui-judge', 'report-judge', 'plan.md', '.phased/'],
  },
  {
    node: 'write-workflow',
    markers: ['done:', 'verify:', 'verify.md', 'review.md', 'roadmap.md', 'macro'],
  },
  {
    node: 'repair-phase',
    markers: ['> issue:', '> attempted:', '> repaired:', 'repair attempted:'],
  },
  {
    node: 'stop-work',
    markers: ['stop-work?', 'granted', 'denied'],
  },
]

function parse(markup: string): Document {
  return new DOMParser().parseFromString(markup, 'image/svg+xml')
}

beforeEach(() => {
  document.body.replaceChildren()
  window.location.hash = ''
})

describe('explainer content', () => {
  it('covers every node of the tree, and nothing else', () => {
    expect(Object.keys(explainers).sort()).toEqual([...nodeIds].sort())
  })

  it('carries a non-empty body and example in both languages', () => {
    for (const id of nodeIds) {
      const explainer = explainerFor(id)!
      for (const lang of LANGS) {
        expect(explainer.body[lang].trim().length, `${id}.body.${lang}`).toBeGreaterThan(80)
        expect(explainer.example[lang].trim().length, `${id}.example.${lang}`).toBeGreaterThan(20)
      }
      expect(explainer.body.it, `${id} is not translated`).not.toBe(explainer.body.en)
    }
  })

  it('has a diagram that parses as SVG', () => {
    for (const id of nodeIds) {
      const doc = parse(explainerFor(id)!.diagram)
      expect(doc.querySelector('parsererror'), `${id} diagram does not parse`).toBeNull()
      expect(doc.documentElement.nodeName.toLowerCase(), `${id} diagram root`).toBe('svg')
      expect(doc.querySelectorAll('rect').length, `${id} diagram is empty`).toBeGreaterThan(0)
    }
  })

  it.each(TOPIC_MAP)('covers its assigned topics in the $node explainer', ({ node, markers }) => {
    const explainer = explainerFor(node)!
    for (const lang of LANGS) {
      const text = `${explainer.body[lang]}\n${explainer.example[lang]}`.toLowerCase()
      for (const marker of markers) {
        expect(text, `${node}.${lang} is missing "${marker}"`).toContain(marker)
      }
    }
  })
})

describe('explainer rendering', () => {
  it('renders the diagram, the explanation and the example', () => {
    const node = tree['run-workflow']!
    const page = renderExplainerPage(node, explainerFor('run-workflow')!, 'it')

    expect(page.querySelector('.explainer__diagram svg')).not.toBeNull()
    expect(page.querySelectorAll('.explainer__text').length).toBeGreaterThan(1)
    expect(page.querySelector('.explainer__example')?.textContent).toBe(
      explainerFor('run-workflow')!.example.it,
    )
    expect(page.querySelector('[data-action="scene"]')).not.toBeNull()
  })

  it('turns the content markers into elements instead of showing them', () => {
    const fragment = formatInline('il gate su **`Done:`** vale sempre')
    const host = document.createElement('p')
    host.append(fragment)

    expect(host.textContent).toBe('il gate su Done: vale sempre')
    expect(host.querySelector('strong code')?.textContent).toBe('Done:')
    expect(host.textContent).not.toContain('`')
  })

  it('yields nothing for markup that is not SVG', () => {
    expect(renderDiagram('<svg><rect></svg>')).toBeNull()
  })

  it('links a question to its explainer and shows a leaf its own inline', () => {
    const question = renderScene(tree[startId]!, 'it', explainerFor(startId), [])
    expect(question.querySelector('[data-action="explainer"]')).not.toBeNull()

    const leaf = renderScene(tree['free-claude']!, 'it', explainerFor('free-claude'), [])
    expect(leaf.querySelector('.explainer__example')).not.toBeNull()
  })
})

describe('explainer route', () => {
  function mountRouter() {
    const mount = document.createElement('div')
    document.body.append(mount)
    const storage = new Map<string, string>()
    const router = createRouter({
      tree,
      startId,
      mount,
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => void storage.set(key, value),
      },
    })
    router.start()
    return { mount, router }
  }

  it('reads both views out of the hash', () => {
    expect(routeFromHash('#/e/run-workflow', startId)).toEqual({
      view: 'explainer',
      id: 'run-workflow',
    })
    expect(routeFromHash('#/n/run-workflow', startId)).toEqual({ view: 'node', id: 'run-workflow' })
    expect(routeFromHash('#/', startId)).toEqual({ view: 'node', id: startId })
  })

  it('opens a deep link straight on the explainer page', () => {
    window.location.hash = hashForExplainer('run-workflow')
    const { mount, router } = mountRouter()

    expect(mount.querySelector('.scene--explainer')?.getAttribute('data-node')).toBe('run-workflow')
    // The router rewrites the hash with the walk it rebuilt behind the link.
    expect(window.location.hash).toBe(hashForExplainer('run-workflow', router.game.path()))
  })

  it('opens and closes the explainer without moving the walk', () => {
    const { mount, router } = mountRouter()
    // The second card of the start node leads to a question; a leaf carries its
    // explainer inline and therefore has no link to open.
    ;[...mount.querySelectorAll<HTMLButtonElement>('.card')][1]?.click()
    const walk = router.game.path()

    mount.querySelector<HTMLButtonElement>('[data-action="explainer"]')?.click()
    expect(mount.querySelector('.scene--explainer')).not.toBeNull()
    expect(window.location.hash).toBe(hashForExplainer(router.game.current().id, walk))
    expect(router.game.path()).toEqual(walk)

    mount.querySelector<HTMLButtonElement>('[data-action="scene"]')?.click()
    expect(mount.querySelector('.scene--explainer')).toBeNull()
    expect(window.location.hash).toBe(hashForNode(router.game.current().id, walk))
    expect(router.game.path()).toEqual(walk)
  })
})
