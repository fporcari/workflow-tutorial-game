import type { Explainer } from '../content/explainers'
import type { GameNode, Lang } from '../engine/types'
import { el } from './dom'

/**
 * The explainer view: the diagram, the explanation, and a mock transcript.
 *
 * Rendering stays pure, like `scene.ts`: node plus explainer plus language in, a
 * detached element out, and the router owns the listeners through the same
 * `data-action` hooks.
 *
 * Two things need more than `textContent` here. The diagram is SVG markup, so it
 * goes through `DOMParser` and `importNode` rather than `innerHTML` — a parse
 * that fails yields nothing instead of injecting a string into the document. And
 * the bodies mark identifiers with backticks and emphasis with `**`, which the
 * inline formatter below turns into real `<code>`/`<strong>` elements, still one
 * `textContent` at a time.
 */

export const EXPLAINER_ACTION = 'explainer'
export const SCENE_ACTION = 'scene'

const TEXT = {
  open: { it: 'Come funziona?', en: 'How does it work?' },
  back: { it: 'Torna alla domanda', en: 'Back to the question' },
  example: { it: 'Cosa vedresti', en: 'What you would see' },
} as const

/** `**bold**` and `` `code` `` become elements; everything else stays plain text. */
export function formatInline(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`/g
  let last = 0

  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0
    if (at > last) fragment.append(document.createTextNode(text.slice(last, at)))
    const [, bold, code] = match
    if (bold !== undefined) {
      // Recurse so nested markers like **`Done:`** yield <code> inside <strong>.
      const strong = el('strong')
      strong.append(formatInline(bold))
      fragment.append(strong)
    } else {
      fragment.append(el('code', undefined, code ?? ''))
    }
    last = at + match[0].length
  }

  if (last < text.length) fragment.append(document.createTextNode(text.slice(last)))
  return fragment
}

/** The SVG of a diagram, or null when the markup does not parse. */
export function renderDiagram(markup: string): Element | null {
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
  const root = doc.documentElement
  if (!root || root.nodeName === 'parsererror' || root.querySelector('parsererror')) return null
  return document.importNode(root, true)
}

/** Diagram, explanation, example — shared by the explainer page and leaf scenes. */
export function renderExplainerBody(explainer: Explainer, lang: Lang): HTMLElement {
  const body = el('div', 'explainer__body')

  const diagram = renderDiagram(explainer.diagram)
  if (diagram) {
    const figure = el('figure', 'explainer__diagram')
    figure.append(diagram)
    body.append(figure)
  }

  for (const paragraph of explainer.body[lang].split('\n\n')) {
    const text = el('p', 'explainer__text')
    text.append(formatInline(paragraph))
    body.append(text)
  }

  body.append(el('h3', 'explainer__example-title', TEXT.example[lang]))
  body.append(el('pre', 'explainer__example', explainer.example[lang]))
  return body
}

/** The full page reached at `#/e/<id>`: the node's own heading, then the body. */
export function renderExplainerPage(node: GameNode, explainer: Explainer, lang: Lang): HTMLElement {
  const page = el('section', 'scene scene--explainer')
  page.setAttribute('data-node', node.id)
  page.setAttribute('data-view', 'explainer')
  const title = el('h2', 'scene__title')
  title.append(formatInline(node.kind === 'question' ? node.question[lang] : node.title[lang]))
  page.append(title)
  page.append(renderExplainerBody(explainer, lang))

  const back = el('button', 'control control--scene', TEXT.back[lang])
  back.type = 'button'
  back.setAttribute('data-action', SCENE_ACTION)
  page.append(back)
  return page
}

/** The link a scene shows towards its own explainer. */
export function renderExplainerLink(lang: Lang): HTMLElement {
  const link = el('button', 'control control--explainer', TEXT.open[lang])
  link.type = 'button'
  link.setAttribute('data-action', EXPLAINER_ACTION)
  return link
}
