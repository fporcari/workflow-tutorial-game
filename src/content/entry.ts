import type { GameNode, PanelEffect } from '../engine/types'

/**
 * Entry routing: the questions the plugin actually asks before any phase exists.
 *
 * Everything asserted here about a skill comes from the plugin's own sources
 * (skills/<name>/SKILL.md, refs/common.md) — never from invention.
 *
 * Two of the four entry destinations continue the walk instead of ending it:
 * `/scope-workflow` produces understanding and hands over to `/write-workflow`,
 * which in turn commits the plan and leaves the run to pick its lifecycle. They
 * are therefore question nodes, not leaves — a dead end there would strand
 * `entry-mode` and make the tree fail its own reachability check.
 *
 * `entry-mode` hands over to the lifecycle subtrees (`./lifecycle`): its two
 * answers are the two ways a plan runs, `/execute-phase` and `/run-workflow`.
 */

/** One of the two example jobs the tutorial follows all the way to the close. */
interface ExamplePlan {
  slug: string
  /** The branch the work is cut from, and the one a single commit goes back to. */
  parent: string
  /** Phase titles, in plan order — English, like a real `plan.md`. */
  phases: string[]
}

/**
 * The two example plans, and the reason there are two of them.
 *
 * The mirror panel is the tutorial's second voice: it shows what the walk would
 * have left on disk. Showing one fixed plan on both roads would teach the wrong
 * lesson, because the mode question is exactly the question that decides how a
 * plan is *cut* — few large phases you look at together, or many small ones each
 * closed by a command. So the answer creates the plan, and the two answers
 * create two different ones.
 *
 * Both jobs belong to one product, a sales service, so the tutorial keeps a
 * single world: the storefront is judged by eye, the back office is judged by
 * its tests. They are cut from different parents on purpose — the parent is
 * whatever branch you were standing on, not a constant.
 */
export const INTERACTIVE_PLAN: ExamplePlan = {
  slug: 'sales-storefront',
  parent: 'main',
  phases: ['Catalogue page', 'Cart and checkout', 'Order confirmation'],
}

export const AUTONOMOUS_PLAN: ExamplePlan = {
  slug: 'sales-backoffice',
  parent: 'develop',
  phases: [
    'Data model (8 tables)',
    'CRUD pages and grids',
    'Auth and roles',
    'Order state machine',
    'Stock report',
  ],
}

/**
 * What `/write-workflow` leaves behind once the mode is known: the branch cut
 * from the parent, the plan file, its phases all still `[ ]`, the commit that
 * added it — the base of the whole workflow — and the first phase opening as
 * the run begins.
 */
function planEffects(plan: ExamplePlan): PanelEffect[] {
  return [
    { kind: 'branchCreated', name: `wf/${plan.slug}`, parent: plan.parent },
    { kind: 'planCreated', slug: plan.slug },
    ...plan.phases.map((title): PanelEffect => ({ kind: 'phaseAdded', title })),
    { kind: 'commit', message: `wf: plan for ${plan.slug}` },
    { kind: 'phaseState', index: 0, state: '>' },
  ]
}

export const entryNodes: GameNode[] = [
  {
    kind: 'question',
    id: 'entry-long',
    question: {
      it: 'Hai davanti un lavoro lungo o grosso?',
      en: 'Is the work in front of you long or large?',
    },
    choices: [
      {
        label: { it: 'No, è una cosa breve', en: 'No, it is a short thing' },
        comment: {
          it: 'Un piano costa più di quanto rende: la chat normale basta. Il workflow serve quando il lavoro non entra in una sessione sola.',
          en: 'A plan costs more than it returns here: plain chat is enough. The workflow earns its keep only when the work does not fit in a single session.',
        },
        example: {
          it: 'Un bug che sembra banale da scovare e ammazzare, una domanda su un file, una rinomina.',
          en: 'A bug that looks trivial to hunt down and kill, a question about one file, a rename.',
        },
        next: 'free-claude',
      },
      {
        label: { it: 'Sì, è un lavoro strutturato', en: 'Yes, it is structured work' },
        comment: {
          it: 'Allora vale la pena scriverlo: un piano a fasi sopravvive alla fine della sessione, la chat no.',
          en: 'Then it is worth writing down: a phased plan outlives the session, a chat does not.',
        },
        example: {
          it: 'Un progetto nuovo da tirare su, o un lavoro lasciato a metà da una sessione di tre settimane fa.',
          en: 'A new project to stand up, or a job a session three weeks ago left half-finished.',
        },
        next: 'entry-notes',
      },
    ],
  },

  {
    kind: 'leaf',
    id: 'free-claude',
    skill: 'free-claude',
    title: {
      it: 'Usa Claude a sentimento',
      en: 'Just use Claude',
    },
  },

  {
    kind: 'question',
    id: 'entry-notes',
    question: {
      it: 'Hai già appunti, un handoff, o un piano scritto prima?',
      en: 'Do you already have notes, a handoff, or a plan written earlier?',
    },
    choices: [
      {
        label: { it: 'Sì, esiste già qualcosa', en: 'Yes, something already exists' },
        comment: {
          it: '`/import-workflow` è un adattatore, non un pianificatore: mappa quello che il documento già dice sul formato del piano e ti dice cosa manca. Non inventa fasi.',
          en: '`/import-workflow` is an adapter, not a planner: it maps what the document already says onto the plan format and reports what is missing. It never invents phases.',
        },
        example: {
          it: 'Un `MEMORY.md` di tre mesi fa: otto fasi, tre già marcate fatte.',
          en: 'A three-month-old `MEMORY.md`: eight phases, three already marked done.',
        },
        next: 'import-workflow',
      },
      {
        label: { it: 'No, parto da zero', en: 'No, I am starting from nothing' },
        comment: {
          it: "Niente da importare: la decisione diventa quanto è già a fuoco quello che hai in testa.",
          en: 'Nothing to import: the question becomes how sharp the idea in your head already is.',
        },
        example: {
          it: '"Il back office degli ordini" scritto da nessuna parte: per ora vive solo in testa tua.',
          en: '"The orders back office", written down nowhere: so far it lives only in your head.',
        },
        next: 'entry-focus',
      },
      {
        label: {
          it: "No, ma il lavoro nasce da una issue sul repo",
          en: 'No, but the work starts from an issue on the repo',
        },
        comment: {
          it: '`/issue` è il passo di sola analisi: legge la segnalazione, dice quali file toccherà e quanto è grossa. Il piano lo scrive comunque `/write-workflow`.',
          en: '`/issue` is the analysis-only step: it reads the report, says which files it touches and how big it is. The plan is still `/write-workflow` job.',
        },
        example: {
          it: 'La #214: "il carrello perde le quantità quando cambi pagina".',
          en: 'Issue #214: "the cart loses quantities when you change page".',
        },
        next: 'issue',
      },
    ],
  },

  {
    kind: 'leaf',
    id: 'import-workflow',
    skill: 'import-workflow',
    title: {
      it: '/import-workflow — adotta un piano che esiste già',
      en: '/import-workflow — adopt a plan that already exists',
    },
  },

  {
    kind: 'question',
    id: 'entry-focus',
    question: {
      it: 'Ti serve mettere a fuoco, o preferisci prima chiacchierarne liberamente?',
      en: 'Do you need to bring it into focus, or would you rather talk it through freely first?',
    },
    choices: [
      {
        label: { it: 'Mettiamolo a fuoco', en: 'Bring it into focus' },
        comment: {
          it: '`/scope-workflow` ti interroga una domanda alla volta finché ogni decisione è presa. Non scrive codice, non apre branch: produce comprensione.',
          en: '`/scope-workflow` interrogates you one question at a time until every decision is settled. It writes no code and opens no branch: it produces understanding.',
        },
        example: {
          it: 'Non hai ancora deciso se il carrello vive in sessione o su tabella: sono due piani diversi.',
          en: 'You have not decided yet whether the cart lives in the session or in a table: those are two different plans.',
        },
        next: 'scope-workflow',
      },
      {
        label: { it: 'Prima parliamone', en: 'Let us talk first' },
        comment: {
          it: 'Legittimo: `/write-workflow` prende le decisioni leggendo la conversazione, quindi una chiacchierata vera è già materiale utile.',
          en: 'Fair: `/write-workflow` settles decisions by reading the conversation, so a real discussion is already useful material.',
        },
        example: {
          it: "Il taglio ce l'hai in mente, ma prima vuoi guardare com'è fatto il catalogo di adesso.",
          en: 'You have the shape in mind, but first you want to look at how the current catalogue works.',
        },
        next: 'free-chat-then',
      },
    ],
  },

  {
    kind: 'question',
    id: 'free-chat-then',
    question: {
      it: 'Avete chiacchierato. La conversazione è abbastanza precisa da diventare un piano?',
      en: 'You have talked it through. Is the conversation precise enough to become a plan?',
    },
    choices: [
      {
        label: { it: 'No, è rimasta vaga', en: 'No, it stayed vague' },
        comment: {
          it: 'Da una conversazione vaga escono fasi "da decidere poi" — che le regole di `/write-workflow` vietano. Si torna a `/scope-workflow`.',
          en: 'A vague conversation produces "decide later" phases — which `/write-workflow` own rules forbid. Back to `/scope-workflow`.',
        },
        example: {
          it: 'Della fase "gestione dei resi" non sai ancora dire quale comando la chiude.',
          en: 'For the "returns handling" phase you still cannot name the command that closes it.',
        },
        next: 'scope-workflow',
      },
      {
        label: { it: 'Sì, sappiamo cosa fare', en: 'Yes, we know what to do' },
        comment: {
          it: 'Le decisioni sono nella conversazione: `/write-workflow` le legge da lì.',
          en: 'The decisions are in the conversation: `/write-workflow` reads them from there.',
        },
        example: {
          it: 'Per ogni pezzo sai quale file tocchi e quale comando dice che è finito.',
          en: 'For each piece you know which file it touches and which command says it is done.',
        },
        next: 'write-workflow',
      },
    ],
  },

  {
    kind: 'question',
    id: 'scope-workflow',
    question: {
      it: '/scope-workflow ha chiuso ogni decisione. E adesso?',
      en: '/scope-workflow has settled every decision. What now?',
    },
    choices: [
      {
        label: { it: 'Scrivi il piano', en: 'Write the plan' },
        comment: {
          it: "Lo scope non lascia file dietro di sé: vive nella conversazione. `/write-workflow` è il passo che la trasforma in un piano su disco.",
          en: 'Scoping leaves no files behind: it lives in the conversation. `/write-workflow` is the step that turns it into a plan on disk.',
        },
        next: 'write-workflow',
      },
    ],
  },

  {
    kind: 'question',
    id: 'write-workflow',
    question: {
      it: '`/write-workflow` ha tutto per scrivere il piano. Prima però ti fa una domanda sola.',
      en: '`/write-workflow` has everything it needs to write the plan. First, though, it asks you one single question.',
    },
    choices: [
      {
        label: { it: 'Sentiamo la domanda', en: 'Let us hear the question' },
        comment: {
          it: '`/write-workflow` non implementa niente: il piano è il suo unico deliverable. La domanda la pone una volta sola, e dalla risposta dipende come il piano viene tagliato — quindi il piano nasce dopo di lei, su un branch `wf/…` staccato dal branch dove sei adesso: quello resta il **parent**, e alla fine riceverà un commit solo.',
          en: '`/write-workflow` implements nothing: the plan is its only deliverable. It asks the question exactly once, and the answer decides how the plan is cut — so the plan comes into being after it, on a `wf/…` branch cut from the branch you are standing on: that one stays the **parent**, and in the end it receives a single commit.',
        },
        next: 'entry-mode',
      },
    ],
  },

  {
    kind: 'question',
    id: 'entry-mode',
    question: {
      it: 'Il risultato lo riconosci solo a vista (UI, estetica)?',
      en: 'Will you only recognise the result by looking at it (UI, aesthetics)?',
    },
    choices: [
      {
        label: { it: 'Sì, "lo capisco quando lo vedo"', en: 'Yes, "I will know it when I see it"' },
        comment: {
          it: 'Lavoro visivo o dichiarativo: serve un umano nel giro, fase per fase. Il piano esce con poche fasi grosse, ognuna da discutere prima di partire.',
          en: 'Visual or declarative work: it needs a human in the loop, phase by phase. The plan comes out with a few large phases, each to be discussed before it starts.',
        },
        example: {
          it: "La UI del servizio di vendita: catalogo, carrello, conferma d'ordine. Tre fasi grosse, e ognuna la guardi prima di approvarla.",
          en: 'The storefront of the sales service: catalogue, cart, order confirmation. Three large phases, and you look at each one before approving it.',
        },
        next: 'execute-phase',
        effects: planEffects(INTERACTIVE_PLAN),
      },
      {
        label: { it: 'No, il "fatto" è misurabile', en: 'No, "done" is measurable' },
        comment: {
          it: 'Refactor pesante, avvio progetto, migrazione meccanica: lavoro ben specificato con un criterio di fine verificabile. Il piano esce tagliato fine, tante fasi piccole con un `Done:` rilanciabile ciascuna.',
          en: 'Heavy refactor, project startup, mechanical migration: well-specified work with a checkable done. The plan comes out finely cut, many small phases with a re-runnable `Done:` each.',
        },
        example: {
          it: 'Il back office dello stesso servizio, da tirare su da zero: otto tabelle, CRUD, ruoli, giacenze. Cinque fasi meccaniche, ognuna chiusa da un test che gira da solo.',
          en: 'The back office of that same service, to stand up from scratch: eight tables, CRUD, roles, stock. Five mechanical phases, each closed by a test that runs on its own.',
        },
        next: 'run-workflow',
        effects: planEffects(AUTONOMOUS_PLAN),
      },
    ],
  },
]
