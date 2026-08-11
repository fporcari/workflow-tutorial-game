import type { L10n, NodeId } from '../engine/types'

/**
 * One explainer page per node: a diagram placing the node in the plugin flow, a
 * plain explanation, and a mock transcript of what the skill actually prints.
 *
 * Everything asserted here comes from the plugin's own sources — skills/<name>/
 * SKILL.md, refs/common.md, refs/phase-execution.md,
 * refs/write-workflow-autonomous.md, refs/auto-mode-scope.md — never from
 * invention, exactly as in the content modules of Phases 3 and 4.
 *
 * Diagrams are inline SVG built by the two small composers below rather than
 * written out 22 times by hand: no library is involved, the markup stays ours,
 * and every diagram ends up drawn on the same grid. Their labels are English
 * identifiers (skill names, file names, plan markers) and therefore need no
 * translation — the bilingual half of the page is the prose around them.
 */

export interface Explainer {
  /** Inline SVG markup; stroke and fill go through the theme's CSS variables. */
  diagram: string
  /** Why this node exists and what the plugin really does here. */
  body: L10n
  /** A mock transcript of the skill running — rendered verbatim in a `<pre>`. */
  example: L10n
}

const BOX_W = 132
const BOX_H = 40
const GAP_X = 34
const GAP_Y = 14
const PAD = 10
const FONT = 11

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function svg(width: number, height: number, label: string, body: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"` +
    ` role="img" aria-label="${esc(label)}" class="diagram">${body}</svg>`
  )
}

/**
 * A box, highlighted when it is the node the reader is standing on — outlined
 * in the accent rather than filled with it, the way the logo marks the row
 * being worked on, and the way an 11px label stays legible.
 */
function box(x: number, y: number, label: string, current: boolean): string {
  const stroke = current ? 'var(--accent)' : 'var(--line)'
  const fill = 'var(--surface)'
  const ink = current ? 'var(--accent-text)' : 'var(--ink)'
  return (
    `<rect x="${x}" y="${y}" width="${BOX_W}" height="${BOX_H}" rx="8"` +
    ` fill="${fill}" stroke="${stroke}" stroke-width="${current ? 2.5 : 1.5}"/>` +
    `<text x="${x + BOX_W / 2}" y="${y + BOX_H / 2}" fill="${ink}" font-size="${FONT}"` +
    ` font-family="ui-monospace, SFMono-Regular, Menlo, monospace"` +
    ` text-anchor="middle" dominant-baseline="middle">${esc(label)}</text>`
  )
}

function arrowHead(x: number, y: number): string {
  return `<polygon points="${x},${y} ${x - 6},${y - 3.5} ${x - 6},${y + 3.5}" fill="var(--ink-soft)"/>`
}

function straightArrow(x1: number, y: number, x2: number): string {
  return (
    `<line x1="${x1}" y1="${y}" x2="${x2 - 6}" y2="${y}"` +
    ` stroke="var(--ink-soft)" stroke-width="1.2"/>${arrowHead(x2, y)}`
  )
}

function curvedArrow(x1: number, y1: number, x2: number, y2: number): string {
  const mid = Math.round((x1 + x2) / 2)
  return (
    `<path d="M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2 - 6} ${y2}"` +
    ` fill="none" stroke="var(--ink-soft)" stroke-width="1.2"/>${arrowHead(x2, y2)}`
  )
}

/** A left-to-right chain of steps; `current` is the one this page is about. */
export function strip(steps: string[], current: number): string {
  const width = PAD * 2 + steps.length * BOX_W + (steps.length - 1) * GAP_X
  const height = PAD * 2 + BOX_H
  const parts = steps.map((label, index) => {
    const x = PAD + index * (BOX_W + GAP_X)
    const link = index === 0 ? '' : straightArrow(x - GAP_X, PAD + BOX_H / 2, x)
    return link + box(x, PAD, label, index === current)
  })
  return svg(width, height, steps.join(' -> '), parts.join(''))
}

/** One question fanning out into its answers; `current` < 0 highlights the root. */
export function fan(root: string, branches: string[], current: number): string {
  const height = PAD * 2 + branches.length * BOX_H + (branches.length - 1) * GAP_Y
  const width = PAD * 2 + BOX_W * 2 + GAP_X
  const rootY = Math.round((height - BOX_H) / 2)
  const rootX = PAD + BOX_W
  const parts = branches.map((label, index) => {
    const y = PAD + index * (BOX_H + GAP_Y)
    const link = curvedArrow(rootX, rootY + BOX_H / 2, rootX + GAP_X, y + BOX_H / 2)
    return link + box(rootX + GAP_X, y, label, index === current)
  })
  return svg(width, height, `${root} -> ${branches.join(' | ')}`, box(PAD, rootY, root, current < 0) + parts.join(''))
}

export const explainers: Record<NodeId, Explainer> = {
  'entry-long': {
    diagram: fan('long work?', ['plain chat', 'phased plan'], -1),
    body: {
      it: "È la prima domanda perché è l'unica che può farti uscire subito. Il plugin non è un modo migliore di parlare con Claude: è un piano su disco, un branch dedicato e un commit per fase, e tutto questo costa una sessione di pianificazione prima che venga scritta una riga. Rende quando il lavoro non entra in una sessione sola — perché la chat muore e il piano no.",
      en: 'It comes first because it is the only question that can send you home immediately. The plugin is not a better way of talking to Claude: it is a plan on disk, a dedicated branch and one commit per phase, and all of that costs a planning session before a single line is written. It pays off when the work does not fit in one session — because the chat dies and the plan does not.',
    },
    example: {
      it: `> Devo tirare su il back office del servizio di vendita: modello dati, CRUD, ruoli, giacenze.
Quattro pezzi che si passano dati e nessuno entra in una sessione sola.
Prossimo passo: /scope-workflow per chiudere le decisioni, poi /write-workflow.`,
      en: `> I need to stand up the back office of the sales service: data model, CRUD, roles, stock.
Four pieces that feed each other, and none fits in a single session.
Next step: /scope-workflow to settle the decisions, then /write-workflow.`,
    },
  },

  'free-claude': {
    diagram: fan('long work?', ['plain chat', 'phased plan'], 0),
    body: {
      it: "Nessuna skill: è la chat normale. Il plugin è progettato per non essere invocato da solo — ogni skill è user-invoked, solo tu digitando il suo nome la raggiungi (l'unica eccezione è `/resume-workflow`). Per una correzione, una domanda, un file da leggere, aprire un piano è puro sovraccarico: un file `plan.md`, un branch e un rituale di chiusura per un lavoro da dieci minuti.",
      en: 'No skill at all: this is plain chat. The plugin is built not to invoke itself — every skill is user-invoked, only you typing its name reaches it (`/resume-workflow` is the single exception). For a fix, a question, a file to read, opening a plan is pure overhead: a `plan.md`, a branch and a closing ritual for ten minutes of work.',
    },
    example: {
      it: `> Perché questo test fallisce solo in CI?
La fixture usa il fuso locale; in CI TZ=UTC. Sposto il confronto su UTC.
(nessun piano, nessun branch: una chat e via)`,
      en: `> Why does this test only fail in CI?
The fixture uses local time; CI runs with TZ=UTC. I move the comparison to UTC.
(no plan, no branch: one chat and done)`,
    },
  },

  'entry-notes': {
    diagram: fan('notes exist?', ['/import-workflow', '/scope-workflow', '/issue'], -1),
    body: {
      it: 'Prima di pianificare, il plugin guarda cosa esiste già. Un vecchio `MEMORY.md`, un handoff scritto da un\'altra sessione, una issue su GitHub sono materiale: buttarli e ripartire da zero è il modo più veloce di perdere decisioni già prese. Le tre strade portano a tre skill diverse — adattare, mettere a fuoco, analizzare — e nessuna delle tre scrive codice.',
      en: 'Before planning anything, the plugin looks at what already exists. An old `MEMORY.md`, a handoff written by another session, a GitHub issue are all material: throwing them away and starting over is the fastest way to lose decisions already made. The three roads lead to three different skills — adapt, focus, analyse — and none of them writes code.',
    },
    example: {
      it: `> /import-workflow
Sorgente: .claude/MEMORY.md (8 fasi, 3 gia' [x]).
Import mid-run: le fasi [x] restano [x], la storia non viene riscritta.
Manca il criterio Done: sulle fasi 5 e 7 — le segnalo, non le invento.`,
      en: `> /import-workflow
Source: .claude/MEMORY.md (8 phases, 3 already [x]).
Mid-run import: the [x] phases stay [x], history is not rewritten.
Phases 5 and 7 have no Done: criterion — reported, not invented.`,
    },
  },

  'import-workflow': {
    diagram: strip(['source doc', '/import-workflow', '.phased/plan.md'], 1),
    body: {
      it: '`/import-workflow` è un adattatore, non un pianificatore: mappa quello che il documento già dice sul formato del piano, e riporta i buchi invece di riempirli. La sua unica decisione seria è se la sorgente contiene fasi già `[x]`, e non la prende a occhio: gira lo stesso parser delle fasi. Se ne trova, è un import mid-run e la storia esistente resta intoccata — è l\'unico modo in cui questa skill potrebbe distruggere lavoro.',
      en: '`/import-workflow` is an adapter, not a planner: it maps what the document already says onto the plan format and reports the gaps instead of filling them. Its one serious decision is whether the source contains phases already marked `[x]`, and it never eyeballs that: it runs the same phase parser the rest of the plugin uses. If it finds any, this is a mid-run import and the existing history stays untouched — the one way this skill could destroy work.',
    },
    example: {
      it: `> /import-workflow docs/handoff-2026-05.md
Documento di handoff: nessuna fase marcata, import fresh.
Scritto .phased/active/sales-backoffice/plan.md (5 fasi), branch wf/sales-backoffice da develop.
Buchi riportati: Fase 3 senza Pattern:, Fase 4 senza Done: misurabile.`,
      en: `> /import-workflow docs/handoff-2026-05.md
Handoff document: no phase markers, fresh import.
Wrote .phased/active/sales-backoffice/plan.md (5 phases), branch wf/sales-backoffice off develop.
Gaps reported: Phase 3 has no Pattern:, Phase 4 has no measurable Done:.`,
    },
  },

  'entry-focus': {
    diagram: fan('in focus?', ['/scope-workflow', 'free chat'], -1),
    body: {
      it: '`/write-workflow` non intervista: prende le decisioni **leggendo la conversazione**. Da qui la domanda. Se in testa hai già tutto, una chiacchierata basta e diventa lei il materiale; se no, `/scope-workflow` esiste apposta per non arrivare al piano con decisioni aperte — perché un piano con fasi "da decidere poi" è vietato dalle regole di `/write-workflow`, non solo sconsigliato.',
      en: '`/write-workflow` does not interview you: it settles decisions by **reading the conversation**. Hence the question. If it is all already in your head, a discussion is enough and becomes the material; if not, `/scope-workflow` exists precisely so the plan is not reached with open decisions — a plan with "decide later" phases is forbidden by `/write-workflow` own rules, not merely discouraged.',
    },
    example: {
      it: `> /scope-workflow carrello
Domanda 1/n: il carrello vive in sessione o su tabella?
> Su tabella: deve sopravvivere al logout.
Domanda 2/n: un articolo esaurito sparisce dal carrello, o resta segnalato?`,
      en: `> /scope-workflow cart
Question 1/n: does the cart live in the session or in a table?
> In a table: it has to survive a logout.
Question 2/n: does an out-of-stock item disappear from the cart, or stay flagged?`,
    },
  },

  'free-chat-then': {
    diagram: fan('precise?', ['/scope-workflow', '/write-workflow'], -1),
    body: {
      it: "Il controllo onesto dopo una chiacchierata libera: la conversazione contiene decisioni, o solo intenzioni? La differenza si vede su una fase — se non riesci a scrivere il suo `Done:` come un comando che qualcuno può rilanciare, la decisione non c'è ancora. Tornare a `/scope-workflow` qui costa una sessione; scoprirlo a metà esecuzione costa la fase.",
      en: 'The honest check after a free conversation: does it contain decisions, or only intentions? The difference shows up on a single phase — if you cannot write its `Done:` as a command someone else can re-run, the decision is not there yet. Going back to `/scope-workflow` here costs one session; discovering it mid-execution costs the phase.',
    },
    example: {
      it: `> Ok, direi che ci siamo. Scrivi il piano.
Prima una verifica: la Fase 3 "gestione errori" come la chiudo?
Non ho un criterio riproducibile da questa conversazione — torniamo a /scope-workflow.`,
      en: `> Right, I think we are there. Write the plan.
One check first: how do I close Phase 3, "error handling"?
This conversation gives me no re-runnable criterion — back to /scope-workflow.`,
    },
  },

  'scope-workflow': {
    diagram: strip(['/scope-workflow', 'decisions', '/write-workflow'], 0),
    body: {
      it: "Una domanda alla volta, finché ogni decisione che servirà al piano è chiusa. Due regole lo rendono sopportabile: **un fatto si cerca, non si chiede** — cosa esiste, dove sta, chi lo chiama lo trova da solo con Grep e `git log` — e non costruisce niente: nessun file, nessun branch, nessun piano. Il deliverable è la conversazione stessa, che `/write-workflow` poi legge.",
      en: 'One question at a time, until every decision the plan will need is settled. Two rules make it bearable: **a fact is looked up, never asked** — what exists, where it lives, who calls it, it finds itself with Grep and `git log` — and it builds nothing: no file, no branch, no plan. The deliverable is the conversation itself, which `/write-workflow` then reads.',
    },
    example: {
      it: `> /scope-workflow scheda prodotto
Ho letto io: il catalogo sta in app/shop/catalogue.py, chiamato solo da views.py:88.
Domanda: la scheda mostra le varianti disponibili o solo il prezzo base?
> Le varianti.
Deciso. Nessun file scritto: le decisioni vivono qui, il piano le legge da questa chat.`,
      en: `> /scope-workflow product page
Looked it up myself: the catalogue is app/shop/catalogue.py, called only from views.py:88.
Question: does the page show the available variants or only the base price?
> The variants.
Settled. No file written: the decisions live here, and the plan reads them from this chat.`,
    },
  },

  'write-workflow': {
    diagram: strip(['/write-workflow', 'plan.md', 'Done: / Verify:'], 0),
    body: {
      it: "Scrive il piano e lo committa per primo (`wf: plan for <slug>`) sul branch `wf/…`: quel commit è la **base** del workflow, non il punto di stacco del branch. Il cuore del formato sono due campi con due destinatari diversi. **`Done:`** è la condizione d'uscita della macchina — un test che passa, un lint a zero errori, un output che compare — e viene rilanciato alla lettera prima di chiudere la fase. **`Verify:`** sono passi che fa una **persona**, ognuno col suo *quando* (`now`, oppure `deferred: needs Phase M`); quelli rimandati si accumulano in `verify.md` e la QA finale li presenta in blocco. Non è un `Done:` debole travestito: quello che un test poteva coprire non si scarica sull'umano. E `verify.md` non è `review.md`: il primo dice *cosa devi provare*, il secondo *cosa ho notato e non decido io*. Se servissero più di ~8-10 fasi, il piano si spezza in **macro-fasi**: solo la prima viene dettagliata, il resto va in `roadmap.md` — un file un livello sopra, così sopravvive all'archiviazione del piano corrente — e tra una macro e l'altra c'è un checkpoint umano, deliberatamente manuale.",
      en: 'It writes the plan and commits it first (`wf: plan for <slug>`) on the `wf/…` branch: that commit is the workflow **base**, not the branch point. The heart of the format is two fields with two different audiences. **`Done:`** is the machine exit condition — a test that passes, a linter at zero, a named output — and it is re-run literally before the phase closes. **`Verify:`** are steps a **person** performs, each carrying its *when* (`now`, or `deferred: needs Phase M`); deferred ones accumulate in `verify.md` and the closing QA presents them as one list. It is never a weak `Done:` in disguise: what a test could have covered does not get pushed onto the human. And `verify.md` is not `review.md`: the first says *what you must exercise*, the second *what I noticed and will not decide for you*. If more than ~8-10 phases would be needed, the plan splits into **macro-phases**: only the first is detailed, the rest go to `roadmap.md` — one level above, so it outlives the current plan\'s archiving — with a deliberately manual human checkpoint between waves.',
    },
    example: {
      it: `> /write-workflow
- [ ] **Phase 3**: Auth and roles
  - Done: \`pytest tests/test_roles.py -q\` esce 0; \`flake8 app/sales/\` zero errori
  - Verify: deferred: needs Phase 5 — un magazziniere non vede i prezzi d'acquisto

Piano: 5 fasi + review finale. Branch wf/sales-backoffice staccato da develop,
primo commit: wf: plan for sales-backoffice.`,
      en: `> /write-workflow
- [ ] **Phase 3**: Auth and roles
  - Done: \`pytest tests/test_roles.py -q\` exits 0; \`flake8 app/sales/\` zero errors
  - Verify: deferred: needs Phase 5 — a warehouse role cannot see purchase prices

Plan: 5 phases + final review. Branch wf/sales-backoffice cut off develop,
first commit: wf: plan for sales-backoffice.`,
    },
  },

  'entry-mode': {
    diagram: fan('judged by eye?', ['/execute-phase', '/run-workflow'], -1),
    body: {
      it: 'La biforcazione vera del plugin, e `/write-workflow` la pone una volta sola perché cambia il formato del piano. Il criterio non è la difficoltà: è se il "fatto" è **misurabile**. Lavoro visivo, estetico, dichiarativo — "lo capisco quando lo vedo" — vuole un umano nel giro a ogni fase. Refactor, migrazioni, avvio progetto hanno un criterio verificabile e girano da soli. Il piano autonomo deve passare una pre-flight senza una sola domanda: decisioni pre-fatte, file nominati, `Done:` rilanciabile.',
      en: 'The plugin\'s real fork, and `/write-workflow` asks it exactly once because it changes the plan format. The criterion is not difficulty but whether "done" is **measurable**. Visual, aesthetic, declarative work — "I will know it when I see it" — needs a human in the loop every phase. Refactors, migrations, project startups have a checkable criterion and run themselves. The autonomous plan has to pass a pre-flight without a single question: decisions pre-made, files named, `Done:` re-runnable.',
    },
    example: {
      it: `> /write-workflow
Il risultato lo riconosci solo a vista?
> No, ogni fase ha i suoi test.
Mode: autonomous. Ogni fase avra' Pattern:, Files:, Decisions: e un Done: rilanciabile,
piu' la tabella di configurazione (effort/modello) che il launcher legge per colonna.`,
      en: `> /write-workflow
Will you only recognise the result by looking at it?
> No, every phase has its own tests.
Mode: autonomous. Each phase gets Pattern:, Files:, Decisions: and a re-runnable Done:,
plus the execution config table (effort/model) the launcher reads by column.`,
    },
  },

  'execute-phase': {
    diagram: strip(['gate', 'implement', 'test+lint', 'commit'], 0),
    body: {
      it: "Una chat per fase, ed è il cuore del modo interattivo, non un `/run-workflow` minore: **un solo gate di approvazione in testa** — piano e domande tutte insieme — poi esecuzione. Un dubbio vero si chiede qui e ora, perché c'è qualcuno che può rispondere; chiedere all'utente di *provare* qualcosa a metà fase invece non è una domanda, è il sintomo di una fase tagliata troppo stretta, e la cura è il dimensionamento. L'esecuzione resta su un modello forte (`opus` è il pavimento, mai `sonnet` su UI o lavoro dichiarativo). Alla fine: una fase, un commit, un albero pulito per la successiva.",
      en: 'One chat per phase, and this is the heart of interactive mode, not a lesser `/run-workflow`: **one approval gate up front** — plan and every question batched — then execution. A genuine doubt is asked live, because there is somebody who can answer; asking the user to *try* something mid-phase is not a question but the symptom of a phase cut too small, and the cure is sizing. Execution stays on a strong model (`opus` is the floor, never `sonnet` on UI or declarative work). At the end: one phase, one commit, a clean tree for the next.',
    },
    // The interactive road's own example job — the storefront the mirror shows
    // on this side of the fork — rather than the back office of the others.
    example: {
      it: `> /execute-phase
Phase 3: Order confirmation — Run: opus / medium
Tocco: app/shop/confirm.py (nuovo), app/shop/cart.py, tests/test_checkout.py
Pattern: app/shop/catalogue.py (stessa impaginazione, stessi componenti)
Procedo? Al tuo ok implemento la fase e la chiudo con un commit.`,
      en: `> /execute-phase
Phase 3: Order confirmation — Run: opus / medium
Touching: app/shop/confirm.py (new), app/shop/cart.py, tests/test_checkout.py
Pattern: app/shop/catalogue.py (same layout, same components)
Shall I go ahead? On your ok I implement the phase and close it with one commit.`,
    },
  },

  'ui-mockup': {
    diagram: strip(['mockup', 'approval', 'phase-N.html', 'ui-judge'], 0),
    body: {
      it: "Una fase taggata `ui` non si approva a parole: prima del gate `/execute-phase` costruisce un mockup HTML statico e te lo mostra renderizzato. Il ciclo mockup → feedback → mockup è l'unica interruzione legittima per costruzione, perché l'estetica è tutta decisione. Approvare la fase approva il mockup, che viene salvato in `mockups/phase-N.html` e committato con la fase: da lì in poi è il **contratto visivo**. A fine fase il browser fotografa la pagina vera e un giudice a contesto fresco (`ui-judge`) confronta i due — l'autore di una UI è il peggior giudice della sua fedeltà.",
      en: 'A `ui`-tagged phase is not approved in words: before the gate, `/execute-phase` builds a throwaway static HTML mockup and shows it rendered. The mockup → feedback → mockup loop is the one interruption that is legitimate by design, because aesthetics is all decision. Approving the phase approves the mockup, which is saved as `mockups/phase-N.html` and committed with the phase: from then on it is the **visual contract**. At the end the browser screenshots the real page and a fresh-context judge (`ui-judge`) compares the two — the author of a UI is the worst judge of its own fidelity.',
    },
    example: {
      it: `> /execute-phase
Phase 1 [ui]: Catalogue page.
Mockup pronto: mockups/phase-1.html (aperto nel browser).
> Le card dei prodotti sono troppo strette, e i filtri li vorrei in alto, non a lato.
Rifatto. Approvi? All'ok il mockup diventa il contratto e ui-judge ci confronta gli screenshot.`,
      en: `> /execute-phase
Phase 1 [ui]: Catalogue page.
Mockup ready: mockups/phase-1.html (opened in the browser).
> The product cards are too narrow, and I want the filters on top, not on the side.
Redone. Do you approve? On your ok the mockup becomes the contract and ui-judge compares the screenshots against it.`,
    },
  },

  'run-workflow': {
    diagram: strip(['pre-flight', 'run-workflow.sh', 'session/phase', 'foreman'], 1),
    body: {
      it: "Lancia uno script che apre **una sessione `claude` nuova per ogni fase rimasta** — `/execute-phase-agent` sotto un contratto `/goal`, `--permission-mode auto`, modello ed effort letti dalla tabella del piano *per posizione di colonna*. Prima però c'è una pre-flight obbligatoria: ogni fase `[ ]` deve essere concreta, con file nominati, decisioni pre-fatte e `Done:` misurabile; una che non passa si rifinisce a mano, non si lancia.\n\n**Light mode.** Le fasi a effort `low` girano su un contratto `/goal` snello, senza la skill completa: per questo il loro `Details:`/`Done:` deve bastare da solo — quello che la skill non racconta più, lo deve dire la fase.\n\n**Permessi.** Auto mode concede le operazioni locali di progetto (git status/log/diff, modifiche nella working dir, push sul branch di lavoro, install guidati dal manifest) e blocca il resto: `npm install <pkg>` scelto dall'agente, `rm -rf`, `git reset --hard`, push su main, deploy in produzione, `curl | bash`, scritture su sistemi esterni. Una fase che ne ha bisogno va riscritta o fatta a mano — mai nascosta.\n\n**Il capocantiere.** Una chat comanda il workflow e le chat di fase le riportano. La sua identità sta in `foreman.json` e il suo **indirizzo è il titolo della chat**: una sessione non può leggere il proprio id né rinominarsi, ma tutte le altre vedono titolo e id — ecco perché rinominare la chat è l'unico gesto manuale del protocollo. I figli mandano una riga sola (`[wf:<slug>] phase N done — …`), best-effort: niente `foreman.json`, nessuno strumento di messaggistica, consegna rifiutata → si salta in silenzio, e una notifica non fa mai fallire una fase.",
      en: 'It launches a script that opens **a fresh `claude` session for every remaining phase** — `/execute-phase-agent` under a `/goal` contract, `--permission-mode auto`, model and effort read from the plan\'s table *by column position*. First comes a mandatory pre-flight: every `[ ]` phase must be concrete, with named files, pre-made decisions and a measurable `Done:`; one that fails is refined by hand, not launched.\n\n**Light mode.** Phases at `low` effort run on a slim `/goal` contract without the full skill: that is why their `Details:`/`Done:` must be self-contained — whatever the skill no longer spells out, the phase must.\n\n**Permissions.** Auto mode concedes routine local project work (git status/log/diff, edits in the working directory, push to the working branch, manifest-driven installs) and is expected to deny the rest: an agent-chosen `npm install <pkg>`, `rm -rf`, `git reset --hard`, pushing to main, production deploys, `curl | bash`, writes to external systems. A phase that needs one gets rewritten or run by hand — never hidden.\n\n**The foreman.** One chat commands the workflow and the phase chats report to it. Its identity lives in `foreman.json` and its **address is the chat title**: a session can neither read its own id nor rename itself, but every other session sees both — which is why retitling the chat is the protocol\'s single manual step. Children send one line (`[wf:<slug>] phase N done — …`), best-effort: no `foreman.json`, no messaging tool, delivery refused → skip in silence, and a notification never fails a phase.',
    },
    example: {
      it: `> /run-workflow
Pre-flight: 5 fasi rimaste, tutte autonomous-ready.
EVENT: phase 3 start (opus / medium)
EVENT: phase 3 done — commit a1b2c3d
[wf:sales-backoffice] phase 3 done — Auth and roles. Commit a1b2c3d. Verify: 0 now, 1 deferred.`,
      en: `> /run-workflow
Pre-flight: 5 phases remaining, all autonomous-ready.
EVENT: phase 3 start (opus / medium)
EVENT: phase 3 done — commit a1b2c3d
[wf:sales-backoffice] phase 3 done — Auth and roles. Commit a1b2c3d. Verify: 0 now, 1 deferred.`,
    },
  },

  'execute-phase-agent': {
    diagram: strip(['baseline', 'implement', 'test+lint x3', 'Done: gate', 'commit'], 1),
    body: {
      it: "Il giro completo di una fase senza nessuno a cui chiedere. **Albero pulito all'inizio**: ogni fase precedente ha committato il suo lavoro, quindi un albero sporco significa che qualcosa è andato storto e la fase si ferma invece di committare roba altrui. **Baseline prima di toccare**: se test o lint sono già rossi, il guasto non è suo — lo attribuisce ai `> Files:` delle fasi `[x]` e riapre la colpevole `[x] → [!]`; se nessuna lo possiede, marca la propria `[~]` e esce. **Ciclo di convergenza**: test + lint sui file toccati, al massimo 3 tentativi, ogni tentativo cerca la causa a monte invece di rattoppare il punto che urla, e un tentativo che peggiora il segnale viene annullato invece di impilato. **Gate sul `Done:`**: il criterio si rilegge alla lettera, uno per uno — \"i test passano\" non basta se il `Done:` dice di più. Una **verifica indipendente** (`phase-verifier`, contesto fresco) gira solo dove rende: fase marcata `sonnet` o pattern nuovo. Poi **un commit solo**, codice e stato del piano insieme — e anche una fase fallita committa, lasciando il codice rotto dov'è perché la riparazione deve vederlo.",
      en: 'The full loop of a phase with nobody to ask. **Clean tree at the start**: every earlier phase committed its own work, so a dirty tree means something went wrong, and the phase stops rather than commit someone else\'s changes. **Baseline before any edit**: if tests or lint are already red the failure is not its own — it attributes the red against the `> Files:` of the `[x]` phases and reopens the culprit `[x] → [!]`; if nobody owns it, it marks its own phase `[~]` and exits. **Convergence loop**: tests + lint scoped to the touched files, at most 3 fix attempts, each one finding the root cause instead of patching the path that screams, and an attempt that leaves the signal worse is reverted rather than stacked. **The `Done:` gate**: the criterion is re-read literally, item by item — "tests pass" is not enough if `Done:` says more. An **independent verification** (`phase-verifier`, fresh context) runs only where it earns its keep: a `sonnet`-marked phase or a new pattern. Then **one commit**, code and plan status together — and a failing phase commits too, leaving the broken code in place because the repair has to see it.',
    },
    example: {
      it: `Baseline: pytest 62 passed, flake8 zero errori. Verde, procedo.
Tentativo 1: IntegrityError sul ruolo duplicato -> causa nella migrazione della fase 1,
non nel controllo dei permessi. Corretto li'.
pytest 67 passed | flake8 0
Done gate: "pytest tests/test_roles.py -q esce 0" OK; "flake8 app/sales/" OK.
[wf(phase 3)] commit a1b2c3d — Auth and roles`,
      en: `Baseline: pytest 62 passed, flake8 zero errors. Green, proceeding.
Attempt 1: IntegrityError on a duplicate role -> root cause in phase 1's migration,
not in the permission check. Fixed there.
pytest 67 passed | flake8 0
Done gate: "pytest tests/test_roles.py -q exits 0" OK; "flake8 app/sales/" OK.
[wf(phase 3)] commit a1b2c3d — Auth and roles`,
    },
  },

  'repair-phase': {
    diagram: strip(['[!] phase', '/repair-phase', '[x] + Repaired:'], 1),
    body: {
      it: "Riparte a **occhi freschi** sulla PRIMA fase `[!]` del piano, perché la diagnosi della sessione precedente può essere lei stessa il problema. Le note della fase sono il suo input, e ognuna ha un mestiere: **`> Issue:`** il sintomo e la diagnosi corrente; **`> Attempted:`** l'elenco numerato dei tentativi con la loro firma d'errore — obbligatorio, ed è ciò che la riparazione ha il **divieto** di ripetere; **`> Repaired:`**, se va bene, dice la causa vera e perché i tentativi precedenti l'avevano mancata. Se va male appende **`> Repair attempted: <timestamp> — <diagnosi>`**, che non è un appunto ma un marcatore.",
      en: 'It restarts with **fresh eyes** on the FIRST `[!]` phase in the plan, because the previous session\'s diagnosis may itself be the problem. The phase\'s notes are its input, and each has a job: **`> Issue:`** the symptom and current diagnosis; **`> Attempted:`** the numbered list of fixes tried with their error signatures — mandatory, and precisely what the repair is **forbidden** to repeat; **`> Repaired:`**, when it works, gives the real root cause and why the earlier attempts missed it. When it does not, it appends **`> Repair attempted: <timestamp> — <diagnosis>`**, which is not a record but a marker.',
    },
    example: {
      it: `> /repair-phase
Phase 4 [!] — Issue: test_orders fallisce con IntegrityError sullo stato "shipped".
Attempted: 1) vincolo allentato -> stesso errore  2) fixture riscritta -> stesso errore
Vietato ripeterli. Causa vera: quello stato e' definito nella fase 1, che ha rinominato
la colonna senza aggiornare la sua Files:. Corretto li'.
Phase 4 -> [x], nota > Repaired: aggiunta.`,
      en: `> /repair-phase
Phase 4 [!] — Issue: test_orders fails with an IntegrityError on the "shipped" state.
Attempted: 1) loosened the constraint -> same error  2) rewrote the fixture -> same error
Both off limits. Real cause: that state is defined in Phase 1, which renamed the column
without updating its Files:. Fixed there.
Phase 4 -> [x], > Repaired: note added.`,
    },
  },

  'repair-idempotency': {
    diagram: fan('Repair attempted:', ['stop for human', 'delete note'], -1),
    body: {
      it: "`> Repair attempted:` è il marcatore che rende la riparazione **idempotente**: finché quella nota c'è, `/run-workflow` non lancia una seconda riparazione e `/repair-phase` esce dicendo che serve una revisione umana. Una fase, una riparazione automatica, poi il run si ferma per te — mai un ciclo di riparazioni che brucia token su una diagnosi sbagliata. Cancellare la nota è il gesto esplicito che concede un altro giro, e ha senso solo dopo che sei intervenuto tu.",
      en: '`> Repair attempted:` is the marker that makes repair **idempotent**: while the note is there, `/run-workflow` launches no second repair and `/repair-phase` exits saying human review is required. One phase, one automatic repair, then the run stops for you — never a repair loop burning tokens on a wrong diagnosis. Deleting the note is the explicit act that grants another round, and it only makes sense after you have intervened.',
    },
    example: {
      it: `> /repair-phase
Phase 4 porta gia' > Repair attempted: 2026-05-12T09:41Z — lo stato dell'ordine legge una
colonna che non esiste piu'; la causa e' probabilmente nella fase 1, fuori dal mio raggio.
Una riparazione automatica per fase: qui serve una revisione umana. Esco senza toccare nulla.`,
      en: `> /repair-phase
Phase 4 already carries > Repair attempted: 2026-05-12T09:41Z — the order state reads a
column that no longer exists; the cause is probably in Phase 1, outside my reach.
One automatic repair per phase: this needs human review. Exiting without touching anything.`,
    },
  },

  'stop-work': {
    diagram: strip(['inspector', 'foreman', 'human', 'granted/denied'], 0),
    body: {
      it: "Mentre il run possiede l'albero di lavoro, la chat che l'ha lanciato fa da **ispettore di cantiere**: legge log e diff senza toccare niente. Quando continuare sembra spreco di token manda al capocantiere `stop-work?` — **l'unico messaggio del protocollo che è una domanda**, non un rapporto. Il capocantiere non giudica da solo: gira la domanda al suo umano e risponde `stop-work: granted` o `stop-work: denied — continue`. Nessuna risposta non mette in pausa niente: valgono le condizioni di stop del run (tutte `[x]`, una `[!]` già riparata una volta, una `[~]`, nessun progresso). Concesso lo stop, il run muore subito e una fase può restare `[>]` a metà — per questo esistono i checkpoint `> WIP:`. La ripresa lavori è umana: si corregge il piano e si rilancia `/run-workflow`.",
      en: 'While the run owns the working tree, the chat that launched it acts as the **site inspector**: it reads logs and diffs without touching anything. When continuing looks like wasted tokens it sends the foreman `stop-work?` — **the one message in the protocol that is a question**, not a report. The foreman does not judge alone: it puts the question to its human and replies `stop-work: granted` or `stop-work: denied — continue`. No reply pauses nothing: the run\'s own stop conditions govern (all `[x]`, a `[!]` already repaired once, a `[~]`, no progress). Once granted, the run dies at once and a phase may be left `[>]` mid-flight — which is why the `> WIP:` checkpoints exist. The restart is human: correct the plan, launch `/run-workflow` again.',
    },
    example: {
      it: `[wf:sales-backoffice] stop-work? — la fase 5 riscrive per la terza volta la query
delle giacenze senza far passare i test; continuare sembra spreco.
> (capocantiere all'umano) Fermo lavori / Continua?
> Fermo lavori.
stop-work: granted — run terminato. Phase 5 resta [>] con nota > WIP:.`,
      en: `[wf:sales-backoffice] stop-work? — phase 5 has rewritten the stock query three times
without making the tests pass; continuing looks like waste.
> (foreman to its human) Stop work / Carry on?
> Stop work.
stop-work: granted — run terminated. Phase 5 stays [>] with a > WIP: note.`,
    },
  },

  'resume-workflow': {
    diagram: fan('/resume-workflow', ['/execute-phase', '/run-workflow', '/finalize-workflow'], -1),
    body: {
      it: "La vista di supervisione, e **l'unica skill del plugin che l'agente può raggiungere da solo**: tutte le altre le invochi tu digitandone il nome. Legge il piano, i commit dal commit che ha *aggiunto* il piano e l'albero di lavoro, poi nomina la skill che riprende il filo. Sul codice sorgente è in sola lettura: gli unici file che può modificare sono il piano, `notes.md` e `foreman.json`, ognuno con un commit `wf:` suo. Un workflow sano è un motivo legittimo per lanciarla: esce con il rapporto di stato e niente da riprendere.",
      en: 'The supervision view, and **the only skill in the plugin the agent may reach on its own**: every other one you invoke by typing its name. It reads the plan, the commits since the one that *added* the plan, and the working tree, then names the skill that picks the work back up. On source code it is read-only: the only files it may modify are the plan, `notes.md` and `foreman.json`, each with its own `wf:` commit. A healthy workflow is a legitimate reason to run it: it exits with the state report and nothing to resume.',
    },
    example: {
      it: `> /resume-workflow
wf/sales-backoffice (parent develop) — base 4f1a90c — 4/5 fasi [x], Phase 5 [>] da 3h
con nota > WIP:. Albero pulito. La sessione che teneva la fase 5 non e' piu' viva.
Prossimo passo: /execute-phase (Run: opus / medium) per riprendere dal commit parziale.`,
      en: `> /resume-workflow
wf/sales-backoffice (parent develop) — base 4f1a90c — 4/5 phases [x], Phase 5 [>] for 3h
with a > WIP: note. Tree clean. The session holding phase 5 is no longer alive.
Next step: /execute-phase (Run: opus / medium) to resume from the partial commit.`,
    },
  },

  'finalize-workflow': {
    diagram: strip(['QA verify.md', 'whole diff', 'squash', 'archive'], 0),
    body: {
      it: "Chiude il lavoro, e **non tocca mai il codice sorgente**: quello che trova lo riporta e lo delega. Presenta la QA manuale raccogliendo ogni `Verify:` del piano più tutto `verify.md`, poi fa la review del diff intero — nessuno l'ha ancora visto tutto insieme, perché ogni fase è stata verificata da sola.\n\n**Anatomia del branch.** La base del workflow è il commit che ha **aggiunto** `plan.md`, non il punto di stacco: su un branch dedicato coincidono, su un branch adottato solo quel marcatore separa il workflow dal lavoro che c'era prima. Dentro, una fase un commit; fuori, sul parent arriva un commit solo e `.phased/` non lo raggiunge mai — viene tolto dallo squash, e per questo le lezioni durevoli si estraggono *prima* dell'archiviazione.\n\n**I controllori.** Il plugin non si fida dell'autore di un lavoro come giudice del lavoro: `phase-verifier` rivede la singola fase, `ui-judge` confronta gli screenshot col mockup approvato, `report-judge` fa una prova di comprensione sul rapporto finale prima che tu lo legga — gli si dà la bozza e una riga di contesto, non il codice, e deve rispondere alle tre domande di chi decide: è andata, cosa devo decidere adesso, cosa resta in sospeso. Tutti a contesto fresco per costruzione.",
      en: 'It closes the work, and **never edits source code**: what it finds is reported and delegated. It presents the manual QA by collecting every `Verify:` in the plan plus the whole of `verify.md`, then reviews the entire diff — nobody has seen it all at once yet, because each phase was verified in isolation.\n\n**Branch anatomy.** The workflow base is the commit that **added** `plan.md`, not the branch point: on a dedicated branch the two coincide, on an adopted branch only that marker separates the workflow from the work that came before. Inside, one commit per phase; outside, the parent gets a single commit and `.phased/` never reaches it — it is dropped from the squash, which is why the durable lessons are extracted *before* the archiving.\n\n**The judges.** The plugin does not trust the author of a piece of work to judge it: `phase-verifier` reviews a single phase, `ui-judge` compares screenshots against the approved mockup, `report-judge` runs a comprehension probe on the closing report before you read it — given the draft and a one-line brief, not the code, and made to answer the decision-maker\'s three questions: did it land, what do I decide now, what is still pending. All of them fresh-context by design.',
    },
    example: {
      it: `> /finalize-workflow
5/5 fasi [x] — base 4f1a90c (branch dedicato, parent develop).
QA da fare (verify.md): 1) un ordine annullato torna disponibile a magazzino 2) ...
Review del diff intero: 1 finding di giudizio (report e movimenti duplicano il calcolo delle giacenze).
Consegna: PR consigliata — squash su develop, .phased/ rimosso.`,
      en: `> /finalize-workflow
5/5 phases [x] — base 4f1a90c (dedicated branch, parent develop).
QA to run (verify.md): 1) a cancelled order returns its items to stock 2) ...
Whole-diff review: 1 judgment finding (report and movements duplicate the stock calculation).
Hand-off: pull request recommended — squash onto develop, .phased/ removed.`,
    },
  },

  'finalize-workflow-agent': {
    diagram: strip(['BASE..HEAD', 'read-only review', 'FINDINGS'], 1),
    body: {
      it: "La metà in **sola lettura** di `/finalize-workflow`, in un contesto pulito: niente Edit, niente Write, nessun commit, nessuna operazione sulla storia. Rilegge letteralmente il `Done:` di ogni fase `[x]` e dice quali criteri non ha potuto rilanciare e perché, poi rivede `BASE..HEAD` cercando i problemi **trasversali** — una fase che rompe l'assunto di un'altra, helper duplicati da sessioni che non si conoscevano, deriva di nomi tra le fasi. Il suo messaggio finale *è* il deliverable, diviso in `MECHANICAL` e `JUDGMENT`; ogni decisione — base, squash, testo del commit — resta della chat che l'ha lanciato.",
      en: 'The **read-only** half of `/finalize-workflow`, in a clean context: no Edit, no Write, no commit, no history operation. It re-checks every `[x]` phase\'s `Done:` literally and says which criteria it could not re-run and why, then reviews `BASE..HEAD` hunting **cross-phase** problems specifically — one phase breaking another\'s assumption, helpers duplicated by sessions unaware of each other, naming drift between phases. Its final message *is* the deliverable, split into `MECHANICAL` and `JUDGMENT`; every decision — base, squash, commit wording — stays with the chat that launched it.',
    },
    example: {
      it: `STATE: wf/sales-backoffice | base 4f1a90c | tree clean | phases 5/5 done
DONE-CHECK: phase 3 met (pytest 67 passed); phase 5 not re-runnable (richiede dati veri)
FINDINGS:
  MECHANICAL: app/sales/report.py:31 — stock_on_hand() duplica movements.balance()
  JUDGMENT: nessuno`,
      en: `STATE: wf/sales-backoffice | base 4f1a90c | tree clean | phases 5/5 done
DONE-CHECK: phase 3 met (pytest 67 passed); phase 5 not re-runnable (needs real data)
FINDINGS:
  MECHANICAL: app/sales/report.py:31 — stock_on_hand() duplicates movements.balance()
  JUDGMENT: none`,
    },
  },

  issue: {
    diagram: strip(['gh issue', '/issue', '/write-workflow'], 1),
    body: {
      it: "Analisi e basta: legge la issue da GitHub, esplora il codice per dire quali file e componenti tocca, e stima la complessità. Non modifica sorgenti e non crea il piano. Chiude **piatto**, senza chiedere \"procedo?\": non potrebbe creare lui il piano, e prometterlo sarebbe una promessa vuota — indica `/write-workflow` come passo successivo e si ferma lì. L'analisi resta leggibile nella chat, che diventa materiale per il piano.",
      en: 'Analysis only: it reads the issue from GitHub, explores the code to say which files and components it touches, and estimates the complexity. It edits no source and creates no plan. It closes **flat**, with no "shall I proceed?": it could not create the plan itself, and promising it would be an empty promise — it names `/write-workflow` as the next step and stops. The analysis stays readable in the chat, which becomes material for the plan.',
    },
    example: {
      it: `> /issue 214
#214 "Il carrello perde le quantita' quando cambi pagina"
File coinvolti: app/shop/cart.py (stato tenuto in sessione), tests/test_cart.py.
Complessita': media — il carrello va persistito, non tenuto in sessione.
Prossimo passo: lancia /write-workflow per creare il piano di lavoro.`,
      en: `> /issue 214
#214 "The cart loses quantities when you change page"
Files involved: app/shop/cart.py (state kept in the session), tests/test_cart.py.
Complexity: medium — the cart has to be persisted, not kept in the session.
Next step: run /write-workflow to create the work plan.`,
    },
  },

  'pull-request': {
    diagram: strip(['review', 'squash onto parent', 'gh pr create'], 1),
    body: {
      it: "Rivede il branch **come il manutentore che deve approvarlo**, e può anche bloccarlo. La base non si indovina: è il `Parent:` del piano attivo, chiesto comunque all'utente con quel default in cima. Poi sincronizza col base, legge il diff intero, lancia una review delegata e aggiunge i controlli che solo questo flusso conosce — coerenza con la issue, convenzioni del progetto, over-engineering da tagliare. Titolo, corpo e rapporto in inglese; la conversazione con te in italiano.",
      en: 'It reviews the branch **as the maintainer who has to approve it**, and may block it. The base is never guessed: it is the active plan\'s `Parent:`, still put to the user with that default first. Then it syncs with the base, reads the whole diff, runs a delegated review and adds the checks only this flow knows — coherence with the issue, project conventions, over-engineering to cut. Title, body and report in English; the conversation with you in Italian.',
    },
    example: {
      it: `> /pull-request 214
Base: develop (dal Parent: del piano, lo stesso da cui era staccato wf/). Confermi?
> Si'.
Review: 1 finding da tagliare (flag "legacy_cart" mai usato fuori dai test).
Tolto e ricontrollato. PR #218 aperta: 1 commit, .phased/ assente.`,
      en: `> /pull-request 214
Base: develop (from the plan's Parent:, the branch wf/ was cut from). Confirm?
> Yes.
Review: 1 finding to cut (a "legacy_cart" flag never used outside the tests).
Removed and re-checked. PR #218 opened: 1 commit, no .phased/.`,
    },
  },

  'workflow-closed': {
    diagram: strip(['wf/ branch', 'one commit', 'parent'], 1),
    body: {
      it: "Fine del giro. Il branch `wf/…` conserva tutta la storia per fase — un commit per fase, comprese quelle fallite — mentre sul parent arriva **un commit solo**, senza `.phased/`: il piano, le note e i log restano dove sono stati scritti, e la cronologia del parent non si riempie di rumore di processo. Il piano viene archiviato in `.phased/done/<slug>/`, e le lezioni durevoli sono già state estratte prima: quello è l'unico passaggio in cui sopravvivono.",
      en: 'End of the road. The `wf/…` branch keeps the whole per-phase history — one commit per phase, failed ones included — while the parent receives **a single commit**, without `.phased/`: the plan, the notes and the logs stay where they were written, and the parent history does not fill with process noise. The plan is archived into `.phased/done/<slug>/`, and the durable lessons were extracted beforehand: that is the only step by which they survive.',
    },
    example: {
      it: `Consolidato: 1 commit su develop, il parent ("Sales back office: data model, CRUD, roles, stock").
.phased/ non incluso. Piano archiviato in .phased/done/sales-backoffice/ sul branch wf/.
Lezione durevole estratta: le griglie CRUD scritte a mano sono un anti-pattern in questo repo.`,
      en: `Consolidated: 1 commit on develop, the parent ("Sales back office: data model, CRUD, roles, stock").
.phased/ not included. Plan archived in .phased/done/sales-backoffice/ on the wf/ branch.
Durable lesson extracted: hand-written CRUD grids are an anti-pattern in this repo.`,
    },
  },
}

/** The explainer of a node, or undefined when the id has none. */
export function explainerFor(id: NodeId): Explainer | undefined {
  return explainers[id]
}
