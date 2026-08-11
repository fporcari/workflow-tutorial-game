import { explainerFor } from '../content/explainers'
import { createGame } from '../engine/engine'
import type { Game, Lang, NodeId, PathStep, Tree } from '../engine/types'
import { replay, type PanelState } from '../panel/state'
import { safeStorage, type PreferenceStorage } from './dom'
import { EXPLAINER_ACTION, SCENE_ACTION, renderExplainerPage } from './explainer'
import {
  ACTION_ATTR,
  CHOICE_ATTR,
  LANG_ATTR,
  pageTitle,
  renderControls,
  renderHeader,
  renderScene,
} from './scene'

/**
 * Hash routing over the engine. The URL names a node, which of its two views
 * is open — `#/n/<id>` the scene, `#/e/<id>` its explainer, `#/` the start —
 * and the road that led there: `?p=<choice indices>` is the walked path, so a
 * reopened link or a jump through browser history restores the exact walk the
 * mirror panel replays, not an approximation. The two are kept in sync in one
 * direction only: whatever the hash says, the router makes the engine agree
 * with. A URL with no `?p` (or one whose steps do not lead to its node) falls
 * back to the shortest walk there.
 *
 * The explainer is a view over the *current* node, never a step of the walk:
 * opening and closing it leaves the engine's path untouched, so the road the
 * player took survives a detour through "come funziona?".
 *
 * Navigation renders synchronously rather than waiting for `hashchange`, and
 * the `hashchange` handler returns early when the engine and the URL already
 * agree — so a click and the event it triggers cannot render twice or race.
 */

const LANG_KEY = 'lang'
/** English by default; the stored preference, once set, always wins over it. */
const DEFAULT_LANG: Lang = 'en'

export type View = 'node' | 'explainer'

/** `?p=1,0,2` — the choice indices of the walked path, empty for the start. */
function pathQuery(path: PathStep[] | undefined): string {
  return path?.length ? `?p=${path.map((step) => step.choiceIndex).join(',')}` : ''
}

export function hashForNode(id: NodeId, path?: PathStep[]): string {
  return `#/n/${encodeURIComponent(id)}${pathQuery(path)}`
}

export function hashForExplainer(id: NodeId, path?: PathStep[]): string {
  return `#/e/${encodeURIComponent(id)}${pathQuery(path)}`
}

export function hashFor(view: View, id: NodeId, path?: PathStep[]): string {
  return view === 'explainer' ? hashForExplainer(id, path) : hashForNode(id, path)
}

export interface Route {
  view: View
  id: NodeId
  /** Choice indices from `?p=`, when the URL carries the walk. */
  steps?: number[]
}

/** `#/n/<id>` and `#/e/<id>`, `?p=` optional; anything else (including `#/` and an empty hash) → the start scene. */
export function routeFromHash(hash: string, startId: NodeId): Route {
  const match = /^#\/([ne])\/([^?]+)(?:\?p=([\d,]*))?$/.exec(hash)
  if (!match?.[2]) return { view: 'node', id: startId }
  const route: Route = {
    view: match[1] === 'e' ? 'explainer' : 'node',
    id: decodeURIComponent(match[2]),
  }
  if (match[3] !== undefined) {
    route.steps = match[3] === '' ? [] : match[3].split(',').map(Number)
  }
  return route
}

/** The node a hash names, whichever of its views it points at. */
export function nodeIdFromHash(hash: string, startId: NodeId): NodeId {
  return routeFromHash(hash, startId).id
}

/**
 * Shortest walk from the start to `targetId`, or null when the node is not
 * reachable. Used to rebuild the engine's path behind a deep link: the URL
 * carries a node, never the road that led to it.
 */
export function findPath(tree: Tree, startId: NodeId, targetId: NodeId): PathStep[] | null {
  if (!tree[targetId]) return null
  if (startId === targetId) return []

  const seen = new Set<NodeId>([startId])
  const queue: { id: NodeId; path: PathStep[] }[] = [{ id: startId, path: [] }]

  while (queue.length > 0) {
    const { id, path } = queue.shift()!
    const node = tree[id]
    if (!node || node.kind !== 'question') continue

    for (const [choiceIndex, choice] of node.choices.entries()) {
      if (!tree[choice.next] || seen.has(choice.next)) continue
      const next = [...path, { nodeId: id, choiceIndex }]
      if (choice.next === targetId) return next
      seen.add(choice.next)
      queue.push({ id: choice.next, path: next })
    }
  }
  return null
}

export interface Router {
  /** Renders the node the current hash names, and starts listening. */
  start(): void
  stop(): void
  /** Exposed for the panel and the tests; the router owns navigation. */
  game: Game
  lang(): Lang
}

export interface RouterOptions {
  tree: Tree
  startId: NodeId
  mount: HTMLElement
  /** Injectable for tests and for environments where storage is unavailable. */
  storage?: PreferenceStorage | null
  /**
   * Called after every render — a navigation, a back step, a language switch.
   * The mirror panel subscribes here. The state is handed over rather than left
   * to the caller to recompute: the scenes need it too, because their examples
   * name the phases of the plan the mirror is holding.
   */
  onNavigate?: (game: Game, lang: Lang, panel: PanelState) => void
}

function readLang(storage: RouterOptions['storage']): Lang {
  const stored = storage?.getItem(LANG_KEY)
  return stored === 'en' || stored === 'it' ? stored : DEFAULT_LANG
}

export function createRouter(options: RouterOptions): Router {
  const { tree, startId, mount } = options
  const storage = options.storage === undefined ? safeStorage() : options.storage

  const game = createGame(tree, startId)
  let lang = readLang(storage)
  let view: View = 'node'

  const render = () => {
    const node = game.current()
    const explainer = explainerFor(node.id)
    document.documentElement.lang = lang
    // The tab carries the same name as the header, and switches with it.
    document.title = pageTitle(lang)
    // The mirror is computed here, not in the panel: the scene reads the same
    // state, so both surfaces are guaranteed to speak about one plan.
    const panel = replay(tree, game.path())
    // An explainer view without content falls back to the scene rather than to
    // an empty page; `navigate` has already written the matching hash.
    const main =
      view === 'explainer' && explainer
        ? renderExplainerPage(node, explainer, lang)
        : renderScene(node, lang, explainer, panel.phases)
    mount.replaceChildren(renderHeader(lang), main, renderControls(lang, game.path().length > 0))
    options.onNavigate?.(game, lang, panel)
  }

  /** Replays `steps` from the start; true when they land exactly on `id`. */
  const replaySteps = (id: NodeId, steps: number[]): boolean => {
    game.restart()
    for (const index of steps) {
      const node = game.current()
      if (node.kind !== 'question' || !node.choices[index]) break
      game.choose(index)
    }
    if (game.current().id === id) return true
    game.restart()
    return false
  }

  /**
   * Moves the engine onto `id`. The URL's own `?p=` walk wins when it really
   * leads there; a stale or absent one falls back to the cheapest route.
   */
  const syncTo = (id: NodeId, steps?: number[]) => {
    if (steps && replaySteps(id, steps)) return
    if (game.current().id === id) return

    const path = game.path()
    const previous = path[path.length - 1]
    if (previous?.nodeId === id) {
      game.back()
      return
    }

    const rebuilt = findPath(tree, startId, id)
    game.restart()
    for (const step of rebuilt ?? []) game.choose(step.choiceIndex)
  }

  const navigate = () => {
    const id = game.current().id
    // A node with no explainer has no explainer view: the URL must not claim one.
    if (view === 'explainer' && !explainerFor(id)) view = 'node'

    const target = hashFor(view, id, game.path())
    if (window.location.hash !== target) {
      window.location.hash = target
    }
    render()
  }

  const onHashChange = () => {
    const wanted = routeFromHash(window.location.hash, startId)
    if (
      game.current().id === wanted.id &&
      view === wanted.view &&
      window.location.hash === hashFor(wanted.view, wanted.id, game.path())
    ) {
      return
    }
    view = wanted.view
    syncTo(wanted.id, wanted.steps)
    // navigate(), not render(): an unknown or unreachable id lands the walk
    // back on a real node, and the address bar has to say so too.
    navigate()
  }

  const onClick = (event: Event) => {
    const target = event.target
    if (!(target instanceof Element)) return

    const card = target.closest(`[${CHOICE_ATTR}]`)
    if (card) {
      view = 'node'
      game.choose(Number(card.getAttribute(CHOICE_ATTR)))
      navigate()
      return
    }

    const langButton = target.closest(`[${LANG_ATTR}]`)
    if (langButton) {
      const chosen = langButton.getAttribute(LANG_ATTR)
      if (chosen === 'it' || chosen === 'en') {
        lang = chosen
        storage?.setItem(LANG_KEY, chosen)
        render()
      }
      return
    }

    const action = target.closest(`[${ACTION_ATTR}]`)?.getAttribute(ACTION_ATTR)
    if (action === EXPLAINER_ACTION || action === SCENE_ACTION) {
      // The two views of the same node: the walk does not move.
      view = action === EXPLAINER_ACTION ? 'explainer' : 'node'
      navigate()
    } else if (action === 'back') {
      view = 'node'
      game.back()
      navigate()
    } else if (action === 'restart') {
      view = 'node'
      game.restart()
      navigate()
    }
  }

  return {
    game,
    lang: () => lang,

    start() {
      const route = routeFromHash(window.location.hash, startId)
      view = route.view
      syncTo(route.id, route.steps)
      mount.addEventListener('click', onClick)
      window.addEventListener('hashchange', onHashChange)
      navigate()
    },

    stop() {
      mount.removeEventListener('click', onClick)
      window.removeEventListener('hashchange', onHashChange)
    },
  }
}

