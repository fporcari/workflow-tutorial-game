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
 * Nothing here names a phase or a project, and nothing here counts. The two
 * roads carry two different example plans (`./entry`), most of these nodes are
 * reachable from both — `/repair-phase` can even hand an autonomous plan back
 * to `/execute-phase` — and above all these nodes are *loops*: the same card is
 * clicked once per phase. So both halves speak in terms of the mirror's current
 * state rather than a position: the effects are `phaseAdvance`, `phaseFail`,
 * `phaseRepair`, and the examples name a phase through `{running}`, `{next}`
 * and `{failed}`, which the scene resolves against that same state.
 *
 * `{phaseN}` still exists for the rare line that genuinely means a position —
 * `/finalize-workflow` comparing two phases of the finished plan. Only tokens
 * up to `{phase3}` are safe: that is the length of the shorter of the two plans.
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
        example: {
          it: '`{running}` è taggata `ui`: prima del gate arriva un mockup da guardare, non una descrizione a parole.',
          en: '`{running}` is tagged `ui`: before the gate a mockup arrives for you to look at, not a description in words.',
        },
        next: 'ui-mockup',
      },
      {
        label: { it: 'È passata, e ne restano altre', en: 'It passed, and more remain' },
        comment: {
          it: 'Una fase, un commit, una chat: la successiva riparte da un albero pulito. Il riepilogo finale nomina sempre il passo dopo, così non devi ricordare il flusso a memoria.',
          en: 'One phase, one commit, one chat: the next starts from a clean tree. The closing summary always names the next step, so you never need the flow by heart.',
        },
        example: {
          it: '`{running}` chiude con il suo commit; `{next}` riparte in una chat nuova, su un albero pulito.',
          en: '`{running}` closes with its commit; `{next}` starts again in a new chat, on a clean tree.',
        },
        // On the last phase this road would be a lie: the card says so itself.
        needs: 'nextPhase',
        next: 'execute-phase',
        // One phase closes and the next opens: the mirror shows both, plus the
        // commit that carried code and plan status together. Walking the loop
        // again walks the plan again — this is where the player sees a phased
        // run being, literally, one phase at a time.
        effects: [{ kind: 'phaseAdvance' }],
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
        example: {
          it: 'su `{running}` il test resta rosso anche al secondo tentativo: la fase chiude `[!]` e scrive cosa ha già provato.',
          en: 'on `{running}` the test stays red on the second attempt too: the phase closes `[!]` and writes down what it already tried.',
        },
        next: 'repair-phase',
        effects: [{ kind: 'phaseFail' }],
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
        example: {
          it: 'hai chiuso il portatile a metà `{running}` e non sai se ha fatto in tempo a committare.',
          en: 'you shut the laptop halfway through `{running}` and cannot tell whether it managed to commit.',
        },
        next: 'resume-workflow',
      },
      {
        label: { it: 'Tutte le fasi sono `[x]`', en: 'Every phase is `[x]`' },
        comment: {
          it: 'Si chiude: `/finalize-workflow` presenta la QA manuale, fa la review dell\'intero diff e consolida il lavoro in un commit solo.',
          en: 'Time to close: `/finalize-workflow` presents the manual QA, reviews the whole diff and consolidates the work into a single commit.',
        },
        example: {
          it: 'nel piano qui accanto non è rimasta una fase aperta: restano la QA a mano e la review del diff intero.',
          en: 'not one phase is left open in the plan beside you: what remains is the manual QA and the whole-diff review.',
        },
        next: 'finalize-workflow',
        effects: [{ kind: 'phasesAllDone' }],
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
        example: {
          it: 'nel mockup di `{running}` la colonna di destra è troppo stretta: lo dici, e torna il mockup — non il codice.',
          en: 'in the mockup of `{running}` the right-hand column is too narrow: you say so, and what comes back is the mockup — not the code.',
        },
        next: 'ui-mockup',
      },
      {
        label: { it: 'Sì, è quello che voglio', en: 'Yes, that is what I want' },
        comment: {
          it: 'Approvare la fase approva il mockup: viene salvato in `mockups/phase-N.html` come contratto visivo, e a fine fase il giudice `ui-judge` confronta con quel file gli screenshot della pagina vera.',
          en: 'Approving the phase approves the mockup: it is saved as `mockups/phase-N.html`, the phase\'s visual contract, and at the end a `ui-judge` compares screenshots of the real page against that file.',
        },
        example: {
          it: 'il mockup approvato di `{running}` diventa un file committato con la fase, e a fine fase gli screenshot della pagina vera vengono confrontati con quello.',
          en: 'the approved mockup of `{running}` becomes a file committed with the phase, and at the end the screenshots of the real page are compared against it.',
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
        example: {
          it: '`{running}` gira in una sessione tutta sua, con modello ed effort presi dalla sua riga della tabella.',
          en: '`{running}` runs in a session of its own, with the model and effort taken from its row of the table.',
        },
        next: 'execute-phase-agent',
      },
      {
        label: { it: 'Una fase è finita `[!]`', en: 'A phase came out `[!]`' },
        comment: {
          it: 'Il run lancia UNA riparazione automatica per fase, non di più: `/repair-phase` riparte in un contesto nuovo, perché la diagnosi della sessione precedente può essere lei stessa il problema.',
          en: 'The run launches ONE automatic repair per phase, never more: `/repair-phase` starts in a fresh context, because the previous session\'s diagnosis may itself be the problem.',
        },
        example: {
          it: '`{running}` esce `[!]`: parte una riparazione sola, e se non basta il run si ferma lì.',
          en: '`{running}` comes out `[!]`: one repair is launched, and if that is not enough the run stops there.',
        },
        next: 'repair-phase',
        // The same run event as the roads through `execute-phase-agent`: the
        // failure commits too, or the mirror contradicts the lesson beside it.
        effects: [{ kind: 'phaseFail' }],
      },
      {
        label: { it: 'Il run gira, ma qualcosa non torna', en: 'The run is going, but something looks off' },
        comment: {
          it: "Questa chat è l'ispettore di cantiere: legge log e diff mentre il run possiede l'albero di lavoro, e se continuare sembra spreco di token manda al capocantiere la domanda `stop-work?`.",
          en: 'This chat is the run\'s site inspector: it reads logs and diffs while the run owns the working tree, and when continuing looks like wasted tokens it sends the foreman a `stop-work?` question.',
        },
        example: {
          it: 'vedi `{running}` riscrivere lo stesso file per la terza volta senza far passare i test.',
          en: 'you watch `{running}` rewrite the same file for the third time without making the tests pass.',
        },
        next: 'stop-work',
      },
      {
        label: { it: 'Tutte le fasi sono `[x]`', en: 'Every phase is `[x]`' },
        comment: {
          it: "Fine run: le note d'ispezione vanno in `notes.md` — solo adesso, perché fino a `run-end` l'albero era del run — e poi si chiude con `/finalize-workflow`.",
          en: 'End of run: the inspection notes go into `notes.md` — only now, since until `run-end` the tree belonged to the run — and then `/finalize-workflow` closes it.',
        },
        example: {
          it: 'gli `EVENT:` sono finiti e nel piano qui accanto non è rimasta una fase aperta.',
          en: 'the `EVENT:` lines have stopped and not one phase is left open in the plan beside you.',
        },
        next: 'finalize-workflow',
        effects: [{ kind: 'phasesAllDone' }],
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
        example: {
          it: '`{running}` chiude `[x]` con un commit solo: codice e stato del piano insieme, e il launcher apre `{next}`.',
          en: '`{running}` closes `[x]` with a single commit — code and plan status together — and the launcher opens `{next}`.',
        },
        // Nothing left to open means the run is over, not that it moves on.
        needs: 'nextPhase',
        next: 'run-workflow',
        effects: [{ kind: 'phaseAdvance' }],
      },
      {
        label: { it: 'Rossa: la fase chiude `[!]`', en: 'Red: the phase closes `[!]`' },
        comment: {
          it: 'Anche una fase fallita committa (`wf(phase N): FAILED — …`) e lascia il codice rotto dov\'è: la riparazione deve poterlo vedere.',
          en: 'A failing phase commits too (`wf(phase N): FAILED — …`) and leaves the broken code in place: the repair has to see it.',
        },
        example: {
          it: '`{running}`: tre tentativi, il test resta rosso, la fase committa lo stesso e chiude `[!]`.',
          en: '`{running}`: three attempts, the test stays red, the phase commits anyway and closes `[!]`.',
        },
        next: 'repair-phase',
        effects: [{ kind: 'phaseFail' }],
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
        example: {
          it: 'il lint è rosso già prima di iniziare, su un file che una fase già `[x]` aveva dichiarato nei suoi `> Files:`: a riaprirsi è quella, non `{running}`.',
          en: 'lint is red before it even starts, on a file a phase already `[x]` had declared in its `> Files:`: the one that reopens is that phase, not `{running}`.',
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
        example: {
          it: '`{failed}` torna `[x]`: la causa vera era a monte, non dove il test urlava.',
          en: '`{failed}` turns `[x]`: the real cause was upstream, not where the test was screaming.',
        },
        next: 'run-workflow',
        // `[!]` → `[x]`: the repair closes the phase the failed run left open,
        // and the work moves on to the next one, as the launcher would.
        effects: [{ kind: 'phaseRepair' }],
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
        example: {
          it: '`{failed}` è a posto, ma le fasi che restano le vuoi guardare una per una.',
          en: '`{failed}` is sorted, but you want to watch the remaining phases one at a time.',
        },
        next: 'execute-phase',
        effects: [{ kind: 'phaseRepair' }],
      },
      {
        label: { it: 'Ancora rossa', en: 'Still red' },
        comment: {
          it: 'Una riparazione fallita appende `> Repair attempted:` con la diagnosi aggiornata — e quella nota non è solo un appunto, è un marcatore.',
          en: 'A failed repair appends `> Repair attempted:` with the updated diagnosis — and that note is not just a record, it is a marker.',
        },
        example: {
          it: 'secondo giro sulla stessa `{failed}`: diagnosi diversa, e nessuno dei tentativi già elencati.',
          en: 'a second round on the same `{failed}`: a different diagnosis, and none of the fixes already listed.',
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
        example: {
          it: 'hai sistemato tu la dipendenza che mancava: adesso riprovare ha senso.',
          en: 'you installed the missing dependency yourself: now trying again makes sense.',
        },
        next: 'repair-phase',
      },
      {
        label: { it: 'Lo guardo io: dove siamo?', en: 'I will look at it myself: where do we stand?' },
        comment: {
          it: 'È il comportamento previsto: una riparazione automatica per fase, poi il run si ferma per te. `/resume-workflow` dà lo stato senza toccare il codice.',
          en: 'That is the designed behaviour: one automatic repair per phase, then the run stops for you. `/resume-workflow` gives the state without touching any code.',
        },
        example: {
          it: '`{failed}` è ferma `[!]` e il run si è fermato lì: prima di rilanciare vuoi leggere il diff.',
          en: '`{failed}` is stuck `[!]` and the run stopped there: before relaunching you want to read the diff.',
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
        example: {
          it: '`{running}` gira da venti minuti sullo stesso errore: meglio fermare e correggere il piano.',
          en: '`{running}` has been going twenty minutes on the same error: better to stop and correct the plan.',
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
        example: {
          it: 'sta solo rifacendo i test dopo una rinomina: è rumore, non un guasto.',
          en: 'it is only redoing the tests after a rename: that is noise, not a failure.',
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
        example: {
          it: 'il piano qui accanto ha ancora fasi aperte, e da qui in poi le vuoi guardare una per una.',
          en: 'the plan beside you still has open phases, and from here on you want to watch them one at a time.',
        },
        next: 'execute-phase',
      },
      {
        label: { it: 'Rilancio il run autonomo', en: 'Relaunch the unattended run' },
        comment: {
          it: '`/run-workflow` rifà la pre-flight sulle fasi rimaste: un piano corretto a mano viene ricontrollato prima di ripartire.',
          en: '`/run-workflow` re-runs the pre-flight over the remaining phases: a plan corrected by hand gets checked again before it starts.',
        },
        example: {
          it: 'hai riscritto a mano il `Done:` che si era piantato e rilanci: la pre-flight ricontrolla anche il resto.',
          en: 'you rewrote the `Done:` that got stuck and relaunch: the pre-flight re-checks the rest as well.',
        },
        next: 'run-workflow',
      },
      {
        label: { it: 'Tutte `[x]`: si chiude', en: 'All `[x]`: time to close' },
        comment: {
          it: 'Niente da riprendere — ed è un motivo legittimo per lanciare questa skill: su un piano sano esce col rapporto di stato e nient\'altro.',
          en: 'Nothing to resume — and that is a legitimate reason to run this skill: on a healthy plan it exits with the state report and nothing else.',
        },
        example: {
          it: 'riapri la chat il giorno dopo, non ricordi dove eravate, e il piano è già tutto `[x]`.',
          en: 'you reopen the chat the next day, cannot remember where you were, and the plan is already all `[x]`.',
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
        example: {
          it: '`{phase1}` e `{phase3}` hanno scritto due volte la stessa funzione: se ne accorge solo chi legge il diff tutto insieme.',
          en: '`{phase1}` and `{phase3}` wrote the same helper twice: only someone reading the whole diff at once notices.',
        },
        next: 'finalize-workflow-agent',
      },
      {
        label: { it: 'Pull request (consigliata)', en: 'Pull request (recommended)' },
        comment: {
          it: 'Si parte dal parent, `git merge --squash` del branch di workflow, `.phased/` rimosso: la PR porta un commit solo e nessun file di piano.',
          en: 'Branch off the parent, `git merge --squash` the workflow branch, remove `.phased/`: the PR carries one commit and no plan files.',
        },
        example: {
          it: 'il lavoro va su un repo condiviso: quello che arriva in review è un commit solo, senza `.phased/`.',
          en: 'the work goes to a shared repo: what lands in review is a single commit, with no `.phased/`.',
        },
        next: 'pull-request',
        // Consolidation: the per-phase history stays on the workflow branch,
        // what leaves it is one commit without `.phased/`.
        effects: [{ kind: 'squashCommit' }],
      },
      {
        label: { it: 'Merge sul parent, o solo commit', en: 'Merge onto the parent, or just commit' },
        comment: {
          it: 'Il branch di workflow tiene tutta la storia per fase; sul parent arriva un commit solo, e `.phased/` non lo raggiunge mai. Le lezioni sono già uscite prima dell\'archiviazione, ed è l\'unica strada per cui sopravvivono.',
          en: 'The workflow branch keeps the whole per-phase history; the parent gets a single commit, and `.phased/` never reaches it. The lessons were carried out before the archiving — the only path by which they survive.',
        },
        example: {
          it: 'è un progetto tuo: il branch `wf/…` resta lì come storia, sul parent arriva un commit solo.',
          en: 'it is your own project: the `wf/…` branch stays as the history, the parent gets a single commit.',
        },
        next: 'workflow-closed',
        effects: [{ kind: 'squashCommit' }],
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
