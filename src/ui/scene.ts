import type { Explainer } from '../content/explainers'
import type { GameNode, Lang, QuestionNode, LeafNode } from '../engine/types'
import { el } from './dom'
import { formatInline, renderExplainerBody, renderExplainerLink } from './explainer'

/**
 * Rendering is pure: a node plus a language in, a detached element out. No
 * engine, no history, no listeners — the router owns all three and reaches the
 * interactive parts through the `data-*` hooks declared here.
 *
 * Text always goes in through `textContent`: the content is ours and trusted,
 * but a single `innerHTML` would make that a promise instead of a guarantee.
 * Card labels, comments, questions and titles share the explainer's inline
 * formatter, so the content's one authoring convention (backticks, `**`)
 * renders the same on every surface.
 */

/** Card labels, controls and language buttons carry these hooks for the router. */
export const CHOICE_ATTR = 'data-choice'
export const ACTION_ATTR = 'data-action'
export const LANG_ATTR = 'data-lang'

const UI_TEXT = {
  back: { it: 'Indietro', en: 'Back' },
  restart: { it: 'Ricomincia', en: 'Restart' },
  leadsTo: { it: 'Skill', en: 'Skill' },
} as const

/** The IT/EN switch; the active language is marked, not hidden. */
export function renderHeader(lang: Lang): HTMLElement {
  const header = el('header', 'header')
  header.append(el('span', 'header__title', 'workflow-tutorial-game'))

  const langs = el('div', 'langs')
  for (const code of ['it', 'en'] as Lang[]) {
    const button = el('button', 'lang', code.toUpperCase())
    button.type = 'button'
    button.setAttribute(LANG_ATTR, code)
    if (code === lang) {
      button.classList.add('lang--active')
      button.setAttribute('aria-current', 'true')
    }
    langs.append(button)
  }
  header.append(langs)
  return header
}

/** One choice: a card showing its label, with the consequence underneath. */
function renderCard(choice: QuestionNode['choices'][number], index: number, lang: Lang): HTMLElement {
  const card = el('button', 'card')
  card.type = 'button'
  card.setAttribute(CHOICE_ATTR, String(index))
  const label = el('span', 'card__label')
  label.append(formatInline(choice.label[lang]))
  const comment = el('span', 'card__comment')
  comment.append(formatInline(choice.comment[lang]))
  card.append(label, comment)
  return card
}

function renderQuestion(node: QuestionNode, lang: Lang, explainer: Explainer | undefined): HTMLElement {
  const scene = el('section', 'scene scene--question')
  scene.setAttribute('data-node', node.id)
  const question = el('h2', 'scene__question')
  question.append(formatInline(node.question[lang]))
  scene.append(question)

  const cards = el('div', 'cards')
  node.choices.forEach((choice, index) => cards.append(renderCard(choice, index, lang)))
  scene.append(cards)
  // A question links to its explainer; a leaf, which ends the walk, gets it inline.
  if (explainer) scene.append(renderExplainerLink(lang))
  return scene
}

function renderLeaf(node: LeafNode, lang: Lang, explainer: Explainer | undefined): HTMLElement {
  const scene = el('section', 'scene scene--leaf')
  scene.setAttribute('data-node', node.id)
  const title = el('h2', 'scene__title')
  title.append(formatInline(node.title[lang]))
  scene.append(title)
  scene.append(el('p', 'scene__skill', `${UI_TEXT.leadsTo[lang]}: ${node.skill}`))
  if (explainer) scene.append(renderExplainerBody(explainer, lang))
  return scene
}

/** Back/restart; `canGoBack` is false at the start node, where back is a no-op. */
export function renderControls(lang: Lang, canGoBack: boolean): HTMLElement {
  const controls = el('nav', 'controls')

  const back = el('button', 'control control--back', UI_TEXT.back[lang])
  back.type = 'button'
  back.setAttribute(ACTION_ATTR, 'back')
  back.disabled = !canGoBack

  const restart = el('button', 'control control--restart', UI_TEXT.restart[lang])
  restart.type = 'button'
  restart.setAttribute(ACTION_ATTR, 'restart')

  controls.append(back, restart)
  return controls
}

/**
 * The scene of a node: its question and cards, or its leaf card. The explainer
 * is a required argument — pass `undefined` on purpose, never by omission: a
 * forgotten explainer silently drops a whole explanation from the page.
 */
export function renderScene(node: GameNode, lang: Lang, explainer: Explainer | undefined): HTMLElement {
  return node.kind === 'question'
    ? renderQuestion(node, lang, explainer)
    : renderLeaf(node, lang, explainer)
}
