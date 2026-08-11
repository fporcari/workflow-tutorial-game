import type { GameNode } from '../engine/types'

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
        next: 'free-claude',
      },
      {
        label: { it: 'Sì, è un lavoro strutturato', en: 'Yes, it is structured work' },
        comment: {
          it: 'Allora vale la pena scriverlo: un piano a fasi sopravvive alla fine della sessione, la chat no.',
          en: 'Then it is worth writing down: a phased plan outlives the session, a chat does not.',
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
        next: 'import-workflow',
      },
      {
        label: { it: 'No, parto da zero', en: 'No, I am starting from nothing' },
        comment: {
          it: "Niente da importare: la decisione diventa quanto è già a fuoco quello che hai in testa.",
          en: 'Nothing to import: the question becomes how sharp the idea in your head already is.',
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
        next: 'scope-workflow',
      },
      {
        label: { it: 'Prima parliamone', en: 'Let us talk first' },
        comment: {
          it: 'Legittimo: `/write-workflow` prende le decisioni leggendo la conversazione, quindi una chiacchierata vera è già materiale utile.',
          en: 'Fair: `/write-workflow` settles decisions by reading the conversation, so a real discussion is already useful material.',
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
        next: 'scope-workflow',
      },
      {
        label: { it: 'Sì, sappiamo cosa fare', en: 'Yes, we know what to do' },
        comment: {
          it: 'Le decisioni sono nella conversazione: `/write-workflow` le legge da lì.',
          en: 'The decisions are in the conversation: `/write-workflow` reads them from there.',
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
      it: 'Il piano è scritto e committato sul branch `wf/…`. Come deve girare?',
      en: 'The plan is written and committed on the `wf/…` branch. How should it run?',
    },
    choices: [
      {
        label: { it: 'Decidiamo il modo di esecuzione', en: 'Let us pick the execution mode' },
        comment: {
          it: '`/write-workflow` non implementa niente: il piano è il suo unico deliverable. La domanda successiva la pone lui stesso, una volta sola, e sceglie il formato del piano.',
          en: '`/write-workflow` implements nothing: the plan is its only deliverable. The next question is the one it asks itself, exactly once, and it picks the plan format.',
        },
        next: 'entry-mode',
        // The first thing that exists on disk: the plan, its phases still all
        // `[ ]`, and the commit that added it — the base of the whole workflow.
        effects: [
          { kind: 'planCreated', slug: 'workflow-tutorial-game' },
          { kind: 'phaseAdded', title: 'Project scaffold' },
          { kind: 'phaseAdded', title: 'Decision-tree engine' },
          { kind: 'phaseAdded', title: 'UI and navigation' },
          { kind: 'commit', message: 'wf: plan for workflow-tutorial-game' },
        ],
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
          it: 'Lavoro visivo o dichiarativo: serve un umano nel giro, fase per fase. Piano interattivo.',
          en: 'Visual or declarative work: it needs a human in the loop, phase by phase. Interactive plan.',
        },
        next: 'execute-phase',
        effects: [{ kind: 'phaseState', index: 0, state: '>' }],
      },
      {
        label: { it: 'No, il "fatto" è misurabile', en: 'No, "done" is measurable' },
        comment: {
          it: 'Refactor pesante, avvio progetto, migrazione meccanica: lavoro ben specificato con un criterio di fine verificabile. Piano autonomo.',
          en: 'Heavy refactor, project startup, mechanical migration: well-specified work with a checkable done. Autonomous plan.',
        },
        next: 'run-workflow',
        effects: [{ kind: 'phaseState', index: 0, state: '>' }],
      },
    ],
  },
]
