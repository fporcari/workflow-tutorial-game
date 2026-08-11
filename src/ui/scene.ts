import type { Explainer } from '../content/explainers'
import type { GameNode, Lang, PhaseState, QuestionNode, LeafNode } from '../engine/types'
import { el } from './dom'
import { formatInline, renderDiagram, renderExplainerBody, renderExplainerLink } from './explainer'
import { LOGO_EYEBROW, LOGO_MARK } from './logo'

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
  /**
   * The page's own name, and it is prose on purpose: a lowercase slug up there,
   * next to a mirror full of branches and plan paths, reads as the workflow the
   * player is walking rather than as the tutorial they are walking it in.
   */
  title: { it: 'Workflow a fasi — tutorial', en: 'The phased workflow — tutorial' },
  back: { it: 'Indietro', en: 'Back' },
  restart: { it: 'Ricomincia', en: 'Restart' },
  leadsTo: { it: 'Skill', en: 'Skill' },
  /** The tag in front of a card's example; the content never spells it out. */
  example: { it: 'es.', en: 'e.g.' },
  /** What a token becomes when the mirror holds no phase to answer it. */
  phase: { it: 'fase', en: 'phase' },
  running: { it: 'la fase in corso', en: 'the running phase' },
  next: { it: 'la fase dopo', en: 'the next phase' },
  failed: { it: 'la fase rossa', en: 'the red phase' },
  /** Why a road is closed right now — one line per requirement. */
  blocked: {
    nextPhase: {
      it: 'Non ci sono altre fasi: questa è l\'ultima del piano.',
      en: 'There are no phases left: this is the last one in the plan.',
    },
  },
} as const

const TOKEN = /\{(running|next|failed|phase(\d+))\}/g

/** What the scene needs of the mirror: which phase is which, and how it stands. */
export interface ScenePhase {
  title: string
  state: PhaseState
}

/**
 * The examples of the lifecycle nodes are written for two different plans and
 * for a card that is clicked once per phase, so they name a phase by its role
 * in the run — `{running}`, `{next}`, `{failed}` — and the mirror's state says
 * which one that is. `{phaseN}` is the positional escape hatch, for the lines
 * that really do mean "the first" and "the third".
 *
 * Every token degrades to a readable phrase instead of disappearing: a walk
 * always reaches these nodes with a plan in the mirror, but a hand-written deep
 * link does not have to.
 */
export function resolvePhases(text: string, phases: ScenePhase[], lang: Lang): string {
  const titleOf = (index: number): string | undefined => phases[index]?.title
  const firstIn = (...states: PhaseState[]): string | undefined =>
    titleOf(phases.findIndex((phase) => states.includes(phase.state)))

  return text.replace(TOKEN, (_token, name: string, position?: string) => {
    if (position) return titleOf(Number(position) - 1) ?? `${UI_TEXT.phase[lang]} ${position}`
    if (name === 'running') return firstIn('>') ?? firstIn(' ', '!') ?? UI_TEXT.running[lang]
    if (name === 'next') return firstIn(' ') ?? UI_TEXT.next[lang]
    return firstIn('!') ?? UI_TEXT.failed[lang]
  })
}

/** The page's name in the current language — the header's and the tab's. */
export function pageTitle(lang: Lang): string {
  return UI_TEXT.title[lang]
}

/**
 * The lockup — mark, eyebrow, name — and the IT/EN switch; the active language
 * is marked, not hidden. The mark goes through the same guarded SVG parser as
 * the explainer diagrams: markup that fails to parse yields nothing rather than
 * being injected as a string.
 */
export function renderHeader(lang: Lang): HTMLElement {
  const header = el('header', 'header')

  const brand = el('div', 'brand')
  const mark = renderDiagram(LOGO_MARK)
  if (mark) brand.append(mark)
  const words = el('span', 'brand__words')
  words.append(el('span', 'brand__eyebrow', LOGO_EYEBROW))
  words.append(el('span', 'header__title', pageTitle(lang)))
  brand.append(words)
  header.append(brand)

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

/** Whether the mirror lets a choice be walked right now. */
function isBlocked(choice: QuestionNode['choices'][number], phases: ScenePhase[]): boolean {
  return choice.needs === 'nextPhase' && !phases.some((phase) => phase.state === ' ')
}

/**
 * One choice: a card showing its label, the consequence underneath, and — on a
 * fork — the case that makes the road recognisable, set apart because it is the
 * line the reader matches against their own week.
 *
 * A card whose road the plan no longer allows is disabled and says why, in
 * place of its example: at the last phase, "and more remain" is not a road.
 */
function renderCard(
  choice: QuestionNode['choices'][number],
  index: number,
  lang: Lang,
  phases: ScenePhase[],
): HTMLElement {
  const card = el('button', 'card')
  card.type = 'button'
  card.setAttribute(CHOICE_ATTR, String(index))
  const label = el('span', 'card__label')
  label.append(formatInline(choice.label[lang]))
  const comment = el('span', 'card__comment')
  comment.append(formatInline(choice.comment[lang]))
  card.append(label, comment)

  const blocked = isBlocked(choice, phases)
  if (blocked && choice.needs) {
    card.disabled = true
    card.classList.add('card--blocked')
    card.append(el('span', 'card__blocked', UI_TEXT.blocked[choice.needs][lang]))
  } else if (choice.example) {
    const example = el('span', 'card__example')
    example.append(el('span', 'card__example-tag', UI_TEXT.example[lang]))
    example.append(formatInline(resolvePhases(choice.example[lang], phases, lang)))
    card.append(example)
  }
  return card
}

function renderQuestion(
  node: QuestionNode,
  lang: Lang,
  explainer: Explainer | undefined,
  phases: ScenePhase[],
): HTMLElement {
  const scene = el('section', 'scene scene--question')
  scene.setAttribute('data-node', node.id)
  const question = el('h2', 'scene__question')
  question.append(formatInline(node.question[lang]))
  scene.append(question)

  const cards = el('div', 'cards')
  node.choices.forEach((choice, index) => cards.append(renderCard(choice, index, lang, phases)))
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
 *
 * `phases` are the mirror's own phases, in plan order and with their state:
 * what the examples' tokens resolve against. An empty array is the honest value
 * before a plan exists.
 */
export function renderScene(
  node: GameNode,
  lang: Lang,
  explainer: Explainer | undefined,
  phases: ScenePhase[],
): HTMLElement {
  return node.kind === 'question'
    ? renderQuestion(node, lang, explainer, phases)
    : renderLeaf(node, lang, explainer)
}
