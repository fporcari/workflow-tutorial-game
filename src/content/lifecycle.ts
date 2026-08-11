import type { GameNode } from '../engine/types'

/**
 * Lifecycle routing: what happens once a plan exists on the `wf/…` branch.
 *
 * Two roads leave `entry-mode` — `/execute-phase` (a chat per phase, with a
 * human at the gate) and `/run-workflow` (one unattended session per phase) —
 * and they meet again at `/finalize-workflow`. Loops are deliberate: a phase
 * that closes hands the run back to its launcher, and a failed repair hands the
 * plan back to a human, which is what the real flow does.
 *
 * The advanced mechanics that are genuinely the human's decision get nodes of
 * their own rather than a footnote: `stop-work` (the one message from the
 * inspector that is a question) and `repair-idempotency` (the marker that turns
 * one automatic repair into a stop for human review).
 *
 * Everything asserted here comes from the plugin's own sources — skills/<name>/
 * SKILL.md, refs/common.md, refs/phase-execution.md — never from invention.
 */
export const lifecycleNodes: GameNode[] = [
  {
    kind: 'question',
    id: 'execute-phase',
    question: {
      it: 'Modo interattivo: una chat per fase, con un gate di approvazione prima di ogni modifica. Cosa succede in questa fase?',
      en: 'Interactive mode: one chat per phase, with an approval gate before any edit. What happens in this phase?',
    },
    choices: [
      {
        label: {
          it: 'È una fase `ui`: il risultato si giudica a vista',
          en: 'It is a `ui` phase: the result is judged by looking at it',
        },
        comment: {
          it: "Prima di chiedere l'approvazione, `/execute-phase` costruisce un mockup HTML statico e te lo mostra renderizzato: descrivere a parole una UI non sostituisce il giudizio sull'aspetto, che è lo scopo dichiarato del tag.",
          en: 'Before asking for approval, `/execute-phase` builds a throwaway static HTML mockup and shows it rendered: describing a UI in words is no substitute for judging the look, which is the stated purpose of the tag.',
        },
        next: 'ui-mockup',
      },
      {
        label: { it: 'È passata, e ne restano altre', en: 'It passed, and more remain' },
        comment: {
          it: 'Una fase, un commit, una chat: la successiva riparte da un albero pulito. Il riepilogo finale nomina sempre il passo dopo, così non devi ricordare il flusso a memoria.',
          en: 'One phase, one commit, one chat: the next starts from a clean tree. The closing summary always names the next step, so you never need the flow by heart.',
        },
        next: 'execute-phase',
        // One phase closes and the next opens: the mirror shows both, plus the
        // commit that carried code and plan status together.
        effects: [
          { kind: 'phaseState', index: 0, state: 'x' },
          { kind: 'commit', message: 'wf(phase 1): project scaffold' },
          { kind: 'phaseState', index: 1, state: '>' },
        ],
      },
      {
        label: {
          it: 'È andata storta: test rossi, o `Done:` non raggiunto',
          en: 'It went wrong: red tests, or `Done:` not met',
        },
        comment: {
          it: 'Qui si ritenta una volta; se resta rossa la fase chiude `[!]` con le note `> Issue:` e `> Attempted:`, che sono l\'input obbligatorio della riparazione.',
          en: 'Here it retries once; still red, the phase closes `[!]` with its `> Issue:` and `> Attempted:` notes, which are the mandatory input of the repair.',
        },
        next: 'repair-phase',
        effects: [
          { kind: 'phaseState', index: 1, state: '!' },
          { kind: 'commit', message: 'wf(phase 2): FAILED — decision-tree engine' },
        ],
      },
      {
        label: {
          it: 'La sessione è morta a metà, o non ricordo dove siamo',
          en: 'The session died halfway, or I have lost track',
        },
        comment: {
          it: '`/resume-workflow` è la vista di supervisione: legge piano, commit e albero di lavoro, non tocca il codice, e nomina la skill che riprende il filo.',
          en: '`/resume-workflow` is the supervision view: it reads the plan, the commits and the working tree, touches no source code, and names the skill that picks the work back up.',
        },
        next: 'resume-workflow',
      },
      {
        label: { it: 'Tutte le fasi sono `[x]`', en: 'Every phase is `[x]`' },
        comment: {
          it: 'Si chiude: `/finalize-workflow` presenta la QA manuale, fa la review dell\'intero diff e consolida il lavoro in un commit solo.',
          en: 'Time to close: `/finalize-workflow` presents the manual QA, reviews the whole diff and consolidates the work into a single commit.',
        },
        next: 'finalize-workflow',
        // "Every phase is `[x]`" has to be true of the mirror too: whatever the
        // road, the phases still open close here, with the commits they owe.
        effects: [
          { kind: 'phaseState', index: 0, state: 'x' },
          { kind: 'commit', message: 'wf(phase 1): project scaffold' },
          { kind: 'phaseState', index: 1, state: 'x' },
          { kind: 'commit', message: 'wf(phase 2): decision-tree engine' },
          { kind: 'phaseState', index: 2, state: 'x' },
          { kind: 'commit', message: 'wf(phase 3): UI and navigation' },
        ],
      },
    ],
  },

  {
    kind: 'question',
    id: 'ui-mockup',
    question: {
      it: "Il mockup è sul tavolo. Approvi l'aspetto?",
      en: 'The mockup is on the table. Do you approve the look?',
    },
    choices: [
      {
        label: { it: 'No, rifallo', en: 'No, do it again' },
        comment: {
          it: "Il gate è un ciclo: mockup → feedback → mockup, quante volte serve. È l'unica interruzione legittima per costruzione, perché l'estetica è tutta decisione.",
          en: 'The gate is a loop: mockup → feedback → mockup, as long as it takes. It is the one interruption that is legitimate by design, because aesthetics is all decision.',
        },
        next: 'ui-mockup',
      },
      {
        label: { it: 'Sì, è quello che voglio', en: 'Yes, that is what I want' },
        comment: {
          it: 'Approvare la fase approva il mockup: viene salvato in `mockups/phase-N.html` come contratto visivo, e a fine fase il giudice `ui-judge` confronta con quel file gli screenshot della pagina vera.',
          en: 'Approving the phase approves the mockup: it is saved as `mockups/phase-N.html`, the phase\'s visual contract, and at the end a `ui-judge` compares screenshots of the real page against that file.',
        },
        next: 'execute-phase',
      },
    ],
  },

  {
    kind: 'question',
    id: 'run-workflow',
    question: {
      it: 'Modo autonomo: passata la pre-flight, il launcher apre una sessione per ogni fase rimasta e tu guardi scorrere gli `EVENT:`. Cosa vuoi guardare?',
      en: 'Autonomous mode: once the pre-flight passes, the launcher opens one session per remaining phase and you watch the `EVENT:` lines scroll by. What do you want to look at?',
    },
    choices: [
      {
        label: { it: 'Cosa gira dentro una sotto-sessione', en: 'What runs inside one sub-session' },
        comment: {
          it: 'Ogni fase gira `/execute-phase-agent` sotto un contratto `/goal`, con modello ed effort presi dalla tabella di configurazione del piano.',
          en: 'Each phase runs `/execute-phase-agent` under a `/goal` contract, with model and effort taken from the plan\'s execution config table.',
        },
        next: 'execute-phase-agent',
      },
      {
        label: { it: 'Una fase è finita `[!]`', en: 'A phase came out `[!]`' },
        comment: {
          it: 'Il run lancia UNA riparazione automatica per fase, non di più: `/repair-phase` riparte in un contesto nuovo, perché la diagnosi della sessione precedente può essere lei stessa il problema.',
          en: 'The run launches ONE automatic repair per phase, never more: `/repair-phase` starts in a fresh context, because the previous session\'s diagnosis may itself be the problem.',
        },
        next: 'repair-phase',
        // The same run event as the roads through `execute-phase-agent`: the
        // failure commits too, or the mirror contradicts the lesson beside it.
        effects: [
          { kind: 'phaseState', index: 1, state: '!' },
          { kind: 'commit', message: 'wf(phase 2): FAILED — decision-tree engine' },
        ],
      },
      {
        label: { it: 'Il run gira, ma qualcosa non torna', en: 'The run is going, but something looks off' },
        comment: {
          it: "Questa chat è l'ispettore di cantiere: legge log e diff mentre il run possiede l'albero di lavoro, e se continuare sembra spreco di token manda al capocantiere la domanda `stop-work?`.",
          en: 'This chat is the run\'s site inspector: it reads logs and diffs while the run owns the working tree, and when continuing looks like wasted tokens it sends the foreman a `stop-work?` question.',
        },
        next: 'stop-work',
      },
      {
        label: { it: 'Tutte le fasi sono `[x]`', en: 'Every phase is `[x]`' },
        comment: {
          it: "Fine run: le note d'ispezione vanno in `notes.md` — solo adesso, perché fino a `run-end` l'albero era del run — e poi si chiude con `/finalize-workflow`.",
          en: 'End of run: the inspection notes go into `notes.md` — only now, since until `run-end` the tree belonged to the run — and then `/finalize-workflow` closes it.',
        },
        next: 'finalize-workflow',
        // "Every phase is `[x]`" has to be true of the mirror too: whatever the
        // road, the phases still open close here, with the commits they owe.
        effects: [
          { kind: 'phaseState', index: 0, state: 'x' },
          { kind: 'commit', message: 'wf(phase 1): project scaffold' },
          { kind: 'phaseState', index: 1, state: 'x' },
          { kind: 'commit', message: 'wf(phase 2): decision-tree engine' },
          { kind: 'phaseState', index: 2, state: 'x' },
          { kind: 'commit', message: 'wf(phase 3): UI and navigation' },
        ],
      },
    ],
  },

  {
    kind: 'question',
    id: 'execute-phase-agent',
    question: {
      it: 'Dentro la sotto-sessione: albero pulito all\'inizio, ciclo test+lint con massimo 3 tentativi, gate letterale sul `Done:`, un commit alla fine. Com\'è uscita?',
      en: 'Inside the sub-session: a clean tree at the start, a test+lint loop with at most 3 fix attempts, a literal gate on `Done:`, one commit at the end. How did it come out?',
    },
    choices: [
      {
        label: { it: 'Verde: la fase chiude `[x]`', en: 'Green: the phase closes `[x]`' },
        comment: {
          it: 'Il commit `wf(phase N): <titolo>` porta codice e stato del piano insieme, così la fase dopo trova un albero pulito. Il launcher passa alla prossima.',
          en: 'The `wf(phase N): <title>` commit carries the code and the plan status together, so the next phase finds a clean tree. The launcher moves on.',
        },
        next: 'run-workflow',
        effects: [
          { kind: 'phaseState', index: 0, state: 'x' },
          { kind: 'commit', message: 'wf(phase 1): project scaffold' },
          { kind: 'phaseState', index: 1, state: '>' },
        ],
      },
      {
        label: { it: 'Rossa: la fase chiude `[!]`', en: 'Red: the phase closes `[!]`' },
        comment: {
          it: 'Anche una fase fallita committa (`wf(phase N): FAILED — …`) e lascia il codice rotto dov\'è: la riparazione deve poterlo vedere.',
          en: 'A failing phase commits too (`wf(phase N): FAILED — …`) and leaves the broken code in place: the repair has to see it.',
        },
        next: 'repair-phase',
        effects: [
          { kind: 'phaseState', index: 1, state: '!' },
          { kind: 'commit', message: 'wf(phase 2): FAILED — decision-tree engine' },
        ],
      },
      {
        label: {
          it: 'Il baseline era già rosso prima di iniziare',
          en: 'The baseline was already red before it started',
        },
        comment: {
          it: "Allora il guasto non è suo, e non lo aggiusta: attribuisce il rosso ai `> Files:` delle fasi `[x]` e riapre la colpevole `[x] → [!]`; se nessuna lo possiede, marca la propria fase `[~]` e si ferma.",
          en: 'Then the failure is not its own, and it does not fix it: it attributes the red against the `> Files:` of the `[x]` phases and reopens the culprit `[x] → [!]`; if nobody owns it, it marks its own phase `[~]` and stops.',
        },
        next: 'resume-workflow',
      },
    ],
  },

  {
    kind: 'question',
    id: 'repair-phase',
    question: {
      it: '`/repair-phase` riparte in un contesto nuovo, sulla PRIMA fase `[!]`, col divieto di ripetere un tentativo già elencato in `> Attempted:`. Com\'è andata?',
      en: '`/repair-phase` starts in a fresh context, on the FIRST `[!]` phase, forbidden from repeating any fix listed in `> Attempted:`. How did it go?',
    },
    choices: [
      {
        label: { it: 'Riparata, e il piano gira in autonomo', en: 'Repaired, and the plan runs unattended' },
        comment: {
          it: 'La fase torna `[x]` con una nota `> Repaired:` che dice la causa vera e perché i tentativi precedenti l\'avevano mancata. Il run riprende dalla fase successiva.',
          en: 'The phase turns `[x]` with a `> Repaired:` note giving the actual root cause and why the earlier attempts missed it. The run picks up at the next phase.',
        },
        next: 'run-workflow',
        // `[!]` → `[x]`: the repair closes the phase the failed run left open.
        effects: [
          { kind: 'phaseState', index: 1, state: 'x' },
          { kind: 'commit', message: 'wf(phase 2): decision-tree engine' },
        ],
      },
      {
        label: {
          it: 'Riparata, e le fasi le lancio io una per volta',
          en: 'Repaired, and I launch the phases myself, one at a time',
        },
        comment: {
          it: 'Stessa nota `> Repaired:`, stesso commit: da qui si riprende a mano con `/execute-phase`, una chat per fase.',
          en: 'Same `> Repaired:` note, same commit: from here you go on by hand with `/execute-phase`, one chat per phase.',
        },
        next: 'execute-phase',
        effects: [
          { kind: 'phaseState', index: 1, state: 'x' },
          { kind: 'commit', message: 'wf(phase 2): decision-tree engine' },
        ],
      },
      {
        label: { it: 'Ancora rossa', en: 'Still red' },
        comment: {
          it: 'Una riparazione fallita appende `> Repair attempted:` con la diagnosi aggiornata — e quella nota non è solo un appunto, è un marcatore.',
          en: 'A failed repair appends `> Repair attempted:` with the updated diagnosis — and that note is not just a record, it is a marker.',
        },
        next: 'repair-idempotency',
      },
    ],
  },

  {
    kind: 'question',
    id: 'repair-idempotency',
    question: {
      it: 'La fase porta `> Repair attempted:`. Cosa succede al prossimo giro?',
      en: 'The phase carries `> Repair attempted:`. What happens on the next round?',
    },
    choices: [
      {
        label: {
          it: 'Cancello la nota: concedo un altro giro',
          en: 'I delete the note: one more round granted',
        },
        comment: {
          it: 'Finché la nota c\'è, `/repair-phase` esce dicendo che serve una revisione umana — mai un ciclo di riparazioni. Cancellarla è il gesto esplicito che concede un altro giro, dopo che sei intervenuto tu.',
          en: 'While the note is there, `/repair-phase` exits saying human review is required — never a repair loop. Deleting it is the explicit act that grants another round, after you have intervened.',
        },
        next: 'repair-phase',
      },
      {
        label: { it: 'Lo guardo io: dove siamo?', en: 'I will look at it myself: where do we stand?' },
        comment: {
          it: 'È il comportamento previsto: una riparazione automatica per fase, poi il run si ferma per te. `/resume-workflow` dà lo stato senza toccare il codice.',
          en: 'That is the designed behaviour: one automatic repair per phase, then the run stops for you. `/resume-workflow` gives the state without touching any code.',
        },
        next: 'resume-workflow',
      },
    ],
  },

  {
    kind: 'question',
    id: 'stop-work',
    question: {
      it: 'Fermo lavori: l\'ispettore ha mandato `stop-work?` al capocantiere, che ha girato la domanda a un umano. Il run intanto continua a bruciare token. Cosa rispondi?',
      en: 'Stop-work: the inspector sent `stop-work?` to the foreman, who put the question to a human. Meanwhile the run keeps burning tokens. What do you answer?',
    },
    choices: [
      {
        label: { it: 'Fermo lavori (`stop-work: granted`)', en: 'Stop work (`stop-work: granted`)' },
        comment: {
          it: 'L\'ispettore uccide subito il run: una fase può morire `[>]` a metà, ed è esattamente per questo che esistono i checkpoint `> WIP:` e il reset delle `[>]` rimaste appese. Poi si corregge il piano, e la ripresa lavori è un nuovo `/run-workflow`.',
          en: 'The inspector kills the run at once: a phase may die `[>]` mid-flight, which is exactly why the `> WIP:` checkpoints and the stale-`[>]` reset exist. Then the plan gets corrected, and a fresh `/run-workflow` is the restart.',
        },
        next: 'resume-workflow',
      },
      {
        label: {
          it: 'Continua (`stop-work: denied`, o nessuna risposta)',
          en: 'Carry on (`stop-work: denied`, or no reply)',
        },
        comment: {
          it: 'La domanda non mette in pausa il run: senza risposta valgono le sue condizioni di stop — tutte `[x]`, una `[!]` già riparata una volta, una `[~]`, oppure nessun progresso.',
          en: 'The question does not pause the run: with no reply its own stop conditions govern — all `[x]`, a `[!]` already repaired once, a `[~]`, or no progress.',
        },
        next: 'run-workflow',
      },
    ],
  },

  {
    kind: 'question',
    id: 'resume-workflow',
    question: {
      it: '`/resume-workflow` legge il piano, i commit dal commit che ha aggiunto il piano, e l\'albero di lavoro — poi nomina la skill che riprende il filo. Quale?',
      en: '`/resume-workflow` reads the plan, the commits since the one that added it, and the working tree — then names the skill that picks the work back up. Which one?',
    },
    choices: [
      {
        label: { it: 'Riprendo a mano, una fase per chat', en: 'By hand, one phase per chat' },
        comment: {
          it: '`/execute-phase`, col suggerimento `Run: <modello> / <effort>` della prossima fase già citato: modello ed effort si scelgono aprendo quella chat, quindi il suggerimento serve prima.',
          en: '`/execute-phase`, with the next phase\'s `Run: <model> / <effort>` hint quoted: both are chosen when that chat is opened, so the hint is only useful before it is.',
        },
        next: 'execute-phase',
      },
      {
        label: { it: 'Rilancio il run autonomo', en: 'Relaunch the unattended run' },
        comment: {
          it: '`/run-workflow` rifà la pre-flight sulle fasi rimaste: un piano corretto a mano viene ricontrollato prima di ripartire.',
          en: '`/run-workflow` re-runs the pre-flight over the remaining phases: a plan corrected by hand gets checked again before it starts.',
        },
        next: 'run-workflow',
      },
      {
        label: { it: 'Tutte `[x]`: si chiude', en: 'All `[x]`: time to close' },
        comment: {
          it: 'Niente da riprendere — ed è un motivo legittimo per lanciare questa skill: su un piano sano esce col rapporto di stato e nient\'altro.',
          en: 'Nothing to resume — and that is a legitimate reason to run this skill: on a healthy plan it exits with the state report and nothing else.',
        },
        next: 'finalize-workflow',
      },
    ],
  },

  {
    kind: 'question',
    id: 'finalize-workflow',
    question: {
      it: '`/finalize-workflow`: la QA manuale raccolta da `verify.md`, la review dell\'intero diff, le lezioni durevoli, il piano archiviato. Poi come consegni?',
      en: '`/finalize-workflow`: the manual QA collected from `verify.md`, the whole-diff review, the durable lessons, the archived plan. Then how do you hand it over?',
    },
    choices: [
      {
        label: { it: 'Aspetta: chi legge il diff intero?', en: 'Wait: who reads the whole diff?' },
        comment: {
          it: 'Nessuno l\'ha ancora visto tutto insieme, perché ogni fase è stata verificata da sola. Quando il piano vive in un altro checkout la review gira in una sotto-sessione pulita, in sola lettura.',
          en: 'Nobody has seen it all at once yet, because each phase was verified in isolation. When the plan lives in another checkout, the review runs in a clean read-only sub-session.',
        },
        next: 'finalize-workflow-agent',
      },
      {
        label: { it: 'Pull request (consigliata)', en: 'Pull request (recommended)' },
        comment: {
          it: 'Si parte dal parent, `git merge --squash` del branch di workflow, `.phased/` rimosso: la PR porta un commit solo e nessun file di piano.',
          en: 'Branch off the parent, `git merge --squash` the workflow branch, remove `.phased/`: the PR carries one commit and no plan files.',
        },
        next: 'pull-request',
        // Consolidation: the per-phase history stays on the workflow branch,
        // what leaves it is one commit without `.phased/`.
        effects: [{ kind: 'commit', message: 'workflow-tutorial-game (squashed, .phased/ dropped)' }],
      },
      {
        label: { it: 'Merge sul parent, o solo commit', en: 'Merge onto the parent, or just commit' },
        comment: {
          it: 'Il branch di workflow tiene tutta la storia per fase; sul parent arriva un commit solo, e `.phased/` non lo raggiunge mai. Le lezioni sono già uscite prima dell\'archiviazione, ed è l\'unica strada per cui sopravvivono.',
          en: 'The workflow branch keeps the whole per-phase history; the parent gets a single commit, and `.phased/` never reaches it. The lessons were carried out before the archiving — the only path by which they survive.',
        },
        next: 'workflow-closed',
        effects: [{ kind: 'commit', message: 'workflow-tutorial-game (squashed, .phased/ dropped)' }],
      },
    ],
  },

  {
    kind: 'leaf',
    id: 'finalize-workflow-agent',
    skill: 'finalize-workflow-agent',
    title: {
      it: '/finalize-workflow-agent — la verifica indipendente, in sola lettura',
      en: '/finalize-workflow-agent — the independent, read-only verification',
    },
  },

  {
    kind: 'question',
    id: 'issue',
    question: {
      it: '`/issue` legge la segnalazione su GitHub e la analizza: file coinvolti, complessità. Non scrive codice e non crea il piano. E poi?',
      en: '`/issue` reads the GitHub issue and analyses it: files involved, complexity. It writes no code and creates no plan. And then?',
    },
    choices: [
      {
        label: { it: 'Passo la palla al piano', en: 'Hand it over to the plan' },
        comment: {
          it: 'Chiude piatto, senza chiedere "procedo?": non potrebbe creare lui il piano, e prometterlo sarebbe una promessa vuota. Il passo dopo è `/write-workflow`.',
          en: 'It closes flat, with no "shall I proceed?": it could not create the plan itself, and promising it would be an empty promise. The next step is `/write-workflow`.',
        },
        next: 'write-workflow',
      },
    ],
  },

  {
    kind: 'leaf',
    id: 'pull-request',
    skill: 'pull-request',
    title: {
      it: '/pull-request — la review del manutentore, poi la PR (o il blocco)',
      en: '/pull-request — the maintainer\'s review, then the PR (or the block)',
    },
  },

  {
    kind: 'leaf',
    id: 'workflow-closed',
    skill: 'workflow-closed',
    title: {
      it: 'Workflow chiuso — un commit sul parent, il piano archiviato sul branch',
      en: 'Workflow closed — one commit on the parent, the plan archived on the branch',
    },
  },
]
