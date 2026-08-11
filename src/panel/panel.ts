import type { Lang } from '../engine/types'
import { el, safeStorage } from '../ui/dom'
import type { PreferenceStorage } from '../ui/dom'
import type { PanelState } from './state'

/**
 * The mirror: beside the game, what the same decisions would have produced in a
 * real repository — the plan file appearing, its phases changing state, the
 * `wf` commits piling up.
 *
 * Rendering is pure like the scenes (`textContent` only, no engine); the panel
 * controller adds exactly one piece of behaviour, the narrow-screen drawer,
 * because a side column has nowhere to go under 800px.
 */

export const PANEL_TOGGLE_ATTR = 'data-panel-toggle'

const TEXT = {
  title: { it: 'Il tuo workflow', en: 'Your workflow' },
  empty: {
    it: 'Ancora niente su disco: fin qui è tutta conversazione.',
    en: 'Nothing on disk yet: so far it is all conversation.',
  },
  branch: { it: 'Branch', en: 'Branch' },
  branchedOff: { it: 'staccato da', en: 'branched off' },
  delivered: { it: 'consegnato: un commit su', en: 'delivered: one commit onto' },
  phases: { it: 'Fasi', en: 'Phases' },
  commits: { it: 'Commit', en: 'Commits' },
  show: { it: 'Mostra il workflow', en: 'Show the workflow' },
  hide: { it: 'Nascondi il workflow', en: 'Hide the workflow' },
  note: {
    it: 'Un run esemplare, non una cronaca: lo specchio racconta la storia tipica di queste scelte.',
    en: 'One exemplary run, not a chronicle: the mirror tells the typical story of these choices.',
  },
} as const

function renderFileCard(slug: string): HTMLElement {
  const file = el('p', 'panel__file')
  file.append(el('code', undefined, `.phased/active/${slug}/plan.md`))
  return file
}

/**
 * The branch, above everything else it holds. The parent is shown from the
 * first moment, not only at the close: the whole shape of a workflow — a
 * per-phase history here, a single commit over there — hangs off that word.
 */
function renderBranch(state: PanelState, lang: Lang): HTMLElement {
  const branch = state.branch!
  const section = el('section', 'panel__section panel__branch')
  section.append(el('h3', 'panel__heading', TEXT.branch[lang]))

  const line = el('p', 'panel__branch-name')
  line.append(el('code', undefined, branch.name))
  section.append(line)

  const from = el('p', 'panel__branch-parent')
  from.append(document.createTextNode(`${TEXT.branchedOff[lang]} `))
  from.append(el('code', undefined, branch.parent))
  section.append(from)

  if (state.delivered) {
    const onto = el('p', 'panel__branch-delivered')
    onto.append(document.createTextNode(`${TEXT.delivered[lang]} `))
    onto.append(el('code', undefined, branch.parent))
    section.append(onto)
  }
  return section
}

function renderPhases(state: PanelState, lang: Lang): HTMLElement {
  const section = el('section', 'panel__section')
  section.append(el('h3', 'panel__heading', TEXT.phases[lang]))

  const list = el('ul', 'panel__phases')
  state.phases.forEach((phase, index) => {
    const item = el('li', `panel__phase panel__phase--${phaseClass(phase.state)}`)
    item.append(el('span', 'panel__glyph', `[${phase.state}]`))
    item.append(el('span', 'panel__phase-title', `Phase ${index + 1}: ${phase.title}`))
    list.append(item)
  })
  section.append(list)
  return section
}

/** `[ ]`, `[>]`, `[x]`, `[!]`, `[~]` need class names a stylesheet can name. */
function phaseClass(state: PanelState['phases'][number]['state']): string {
  switch (state) {
    case '>':
      return 'running'
    case 'x':
      return 'done'
    case '!':
      return 'failed'
    case '~':
      return 'blocked'
    default:
      return 'pending'
  }
}

function renderCommits(state: PanelState, lang: Lang): HTMLElement {
  const section = el('section', 'panel__section')
  section.append(el('h3', 'panel__heading', TEXT.commits[lang]))

  const list = el('ul', 'panel__commits')
  for (const message of state.commits) {
    const item = el('li', 'panel__commit')
    item.append(el('code', undefined, message))
    list.append(item)
  }
  section.append(list)
  return section
}

/** The panel's contents for a given state; detached, like every render function here. */
export function renderPanelBody(state: PanelState, lang: Lang): HTMLElement {
  const body = el('div', 'panel__body')
  if (!state.planSlug && !state.branch && state.phases.length === 0 && state.commits.length === 0) {
    body.append(el('p', 'panel__empty', TEXT.empty[lang]))
    return body
  }

  if (state.branch) body.append(renderBranch(state, lang))
  if (state.planSlug) body.append(renderFileCard(state.planSlug))
  if (state.phases.length > 0) body.append(renderPhases(state, lang))
  if (state.commits.length > 0) body.append(renderCommits(state, lang))
  // The effects tell the typical story of the plan the mode question created,
  // not a log of this walk: say so, or a looping walk reads as a broken mirror.
  body.append(el('p', 'panel__note', TEXT.note[lang]))
  return body
}

export interface Panel {
  /** Redraws for a new state or a new language; called on every navigation. */
  update(state: PanelState, lang: Lang): void
  stop(): void
}

const OPEN_KEY = 'panelOpen'

/**
 * Owns the panel's only interactive part: under 800px the column becomes a
 * drawer, open by default and closable, so a phone screen is not two thirds
 * mirror. Above that width the toggle is hidden and the body always shows.
 *
 * The skeleton — aside, header, toggle — is built once and only the body is
 * replaced on update: a rebuild would steal the keyboard focus from the toggle
 * on every navigation. The open/closed choice persists like the language does.
 */
export function createPanel(host: HTMLElement, storage?: PreferenceStorage | null): Panel {
  const store = storage === undefined ? safeStorage() : storage
  let open = store?.getItem(OPEN_KEY) !== 'closed'
  let last: { state: PanelState; lang: Lang } | null = null

  const aside = el('aside', 'panel')
  const header = el('div', 'panel__header')
  const title = el('h2', 'panel__title')
  const toggle = el('button', 'panel__toggle')
  toggle.type = 'button'
  toggle.setAttribute(PANEL_TOGGLE_ATTR, '')
  header.append(title, toggle)
  let body: HTMLElement = el('div', 'panel__body')
  aside.append(header, body)
  host.replaceChildren(aside)

  const sync = () => {
    if (!last) return
    title.textContent = TEXT.title[last.lang]
    toggle.textContent = (open ? TEXT.hide : TEXT.show)[last.lang]
    toggle.setAttribute('aria-expanded', String(open))
    const fresh = renderPanelBody(last.state, last.lang)
    if (!open) fresh.classList.add('panel__body--collapsed')
    body.replaceWith(fresh)
    body = fresh
  }

  const onClick = (event: Event) => {
    const target = event.target
    if (target instanceof Element && target.closest(`[${PANEL_TOGGLE_ATTR}]`)) {
      open = !open
      store?.setItem(OPEN_KEY, open ? 'open' : 'closed')
      sync()
    }
  }

  host.addEventListener('click', onClick)

  return {
    update(state, lang) {
      last = { state, lang }
      sync()
    },
    stop() {
      host.removeEventListener('click', onClick)
    },
  }
}
