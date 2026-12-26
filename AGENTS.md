# Regole per chi modifica Motiontrack

- Il manuale (`docs/manuale/`) si aggiorna nella stessa modifica che cambia elementi, formule, costanti o comandi.
  La riga «Aggiornato alla versione» segue `package.json`; ogni versione ha la sua voce in cima a `CHANGELOG.md`.
- `src/model` e `src/sim` non dipendono dal browser. `src/sim/system.ts` contiene i vincoli: il motore è separato da quelli geometrici.
- `src/ui/base.css` e `src/ui/commands.ts` vengono da Pneutrack: le regole nuove vanno in `style.css`.

Prima di consegnare: `npm run typecheck` e `npm test`.
