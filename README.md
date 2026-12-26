# Motiontrack

Disegno e simulazione cinematica di manovellismi piani, nel browser. Impostazione e grafica vengono da
[Pneutrack](https://github.com/prog3dac/pneutrack).

- Aste, corpi rigidi, cerniere a telaio, corsoi su guide fisse o lungo un'asta, uno o più motori.
- Traiettorie, velocità, accelerazioni, corse, punti morti e gradi di libertà.
- Nove meccanismi pronti, quote modificabili, esportazione SVG e CSV.

Manuale: [uso](docs/manuale/README.md) e [calcoli](docs/manuale/calcoli.md).

```bash
npm install
npm run dev        # sviluppo
npm test           # calcolo cinematico
npm run build
npm run preview &  # poi, con Playwright installato:
npm run e2e        # editor nel browser
```
