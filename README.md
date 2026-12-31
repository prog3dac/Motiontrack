# Motiontrack

Disegno e simulazione cinematica di manovellismi piani, nel browser. Impostazione e grafica vengono da
[Pneutrack](https://github.com/prog3dac/pneutrack).

Online: <https://prog3dac.github.io/Motiontrack/> (la versione su `main`, aggiornata quando i test sono verdi).

- Aste, corpi rigidi, cerniere a telaio, corsoi su guide fisse o lungo un'asta, motori, cilindri e attuatori lineari con leggi di moto.
- Movimento voluto di un corsoio o di una leva, da cui si ricava l'azionamento o il profilo della camma.
- Traiettoria voluta di un punto, da cui si ricavano due azionamenti o due camme.
- Camme con punteria o leva oscillante: a disco (rullo, gola, nervatura, coniugate) e lineari (rullino singolo, in cava, doppio). Profilo dalla legge di alzata, angolo di pressione, sottotaglio.
- Traiettorie, velocità, accelerazioni, corse, punti morti e gradi di libertà.
- Molle a compressione, a trazione, a gas e di torsione, con i dati di catalogo.
- Forze, coppie e reazioni; angolo di trasmissione; confronto tra varianti.
- Ricerca del meccanismo da una traiettoria disegnata.
- Scheletro di riferimento quotato, a cui si agganciano gli elementi, anche importato da un DXF.
- Parti da DXF: il contorno disegnato nel CAD diventa un elemento, con fori e asole messi a mano.
- Asole nelle leve; Editor con quote, vincoli e geometrie di costruzione per ogni elemento.
- Trasmissioni flessibili tra due o più alberi, con rapporti, percorso e lunghezza della cinghia.
- Ingranaggi con modulo e denti, anche a più stadi e con corona interna: gli interassi si adattano da soli.
- Ventinove meccanismi pronti, quote modificabili, immagine di sfondo, esportazione SVG, DXF e CSV.
- App installabile, anche senza rete.

Manuale: [uso](docs/manuale/README.md) e [calcoli](docs/manuale/calcoli.md).

```bash
npm install
npm run dev        # sviluppo
npm test           # calcolo cinematico
npm run build
npm run preview &  # poi, con Playwright installato:
npm run e2e        # editor nel browser
```
