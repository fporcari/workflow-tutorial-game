import './style.css'
import { startId, tree } from './content'
import { createPanel } from './panel/panel'
import { replay } from './panel/state'
import { createRouter } from './ui/router'

const app = document.querySelector<HTMLDivElement>('#app')
if (app) {
  // Two columns, two owners: the router replaces the whole game column on every
  // render, so the panel lives in a host of its own rather than inside it.
  const game = document.createElement('div')
  game.className = 'game'
  const mirror = document.createElement('div')
  mirror.className = 'mirror'
  app.replaceChildren(game, mirror)

  const panel = createPanel(mirror)
  createRouter({
    tree,
    startId,
    mount: game,
    onNavigate: (engine, lang) => panel.update(replay(tree, engine.path()), lang),
  }).start()
}
