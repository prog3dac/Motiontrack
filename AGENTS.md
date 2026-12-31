# Regole per chi modifica Motiontrack

- Il manuale (`docs/manuale/`) si aggiorna nella stessa modifica che cambia elementi, formule, costanti o comandi.
  La riga «Aggiornato alla versione» segue `package.json`; ogni versione ha la sua voce in cima a `CHANGELOG.md`,
  con l'intestazione `## 1.2.3 · AAAA-MM-GG` e note a elenco: è il testo della finestra Novità. `test/versioni.test.ts` lo controlla.
- `src/model` e `src/sim` non dipendono dal browser. `src/sim/system.ts` contiene i vincoli: motori e cilindri sono le ultime righe, separate da quelle geometriche;
  le leggi di moto stanno in `drive.ts`.
- `src/ui/app.ts` tiene lo stato, i comandi e il puntatore; pannelli, disegno e strumenti stanno in `src/ui/parts/`, una funzione per file che riceve `ctx`.
  Una funzione nuova va nella sua parte. Quello che una parte usa delle altre si dichiara in `parts/ctx.ts`; il resto rimane privato del file.
- `src/ui/base.css` e `src/ui/commands.ts` vengono da Pneutrack: le regole nuove vanno in `style.css`.
- L'app è per computer e tablet: i telefoni non si supportano, quindi niente adattamenti né prove per i loro schermi.
- Sii critico nelle valutazioni, anche sulle richieste e sulle proprie proposte: indica i punti deboli e un'alternativa migliore, se c'è, così il progetto migliora sempre.
- Un comando che elimina qualcosa in più di quello che nomina deve dirlo prima, o fermarsi al passo più piccolo.

Prima di consegnare: `npm run typecheck` e `npm test`.
