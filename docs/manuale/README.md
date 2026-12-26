# Motiontrack: manuale d'uso

Aggiornato alla versione 0.1.0.

Motiontrack disegna manovellismi piani e ne calcola il moto: posizioni, traiettorie, velocità e accelerazioni.
Non calcola forze, masse e attriti, e non controlla se le aste si urtano.

## Convenzioni

- Lunghezze in millimetri, angoli in gradi, positivi in senso antiorario. X verso destra, Y verso l'alto.
- L'angolo di manovella è misurato dall'asse X: 0° quando la manovella punta a destra.
- La posizione disegnata è quella di partenza della simulazione, e fissa anche le lunghezze delle aste.
- I motori girano a velocità costante, in giri al minuto (g/min).

## Disegnare

La sezione **Pronti** contiene meccanismi già fatti: si aggiungono al foglio con un clic. Il menu Esempi apre gli stessi in un foglio nuovo.
La sezione **Disegna** contiene gli elementi:

| Elemento | Tasto | Cosa fa |
|---|---|---|
| Seleziona e sposta | V | Sposta punti e aste. Un punto lasciato sopra un altro si unisce a quello |
| Asta | A | Si trascina da un punto all'altro, oppure due clic. Se parte da un'asta, vi aggiunge un punto |
| Cerniera a telaio | T | Fissa o libera un punto |
| Corsoio su guida | G | Il punto scorre su una guida fissa, oppure lungo l'asta che ha sotto |
| Motore | M | Fa girare un'asta attorno a una cerniera a telaio |
| Punto e traiettoria | P | Aggiunge un punto a un'asta e ne mostra la traiettoria |

- Un **corpo** con più di due punti si ottiene selezionando aste e punti e premendo Unisci (U). Se l'asta è semplice, basta aggiungerle un punto e poi spostarlo.
- Spostare un punto cambia le lunghezze delle aste collegate.
- I punti si agganciano alla griglia. Alt sospende l'aggancio.
- Rotella: zoom. Spazio e trascinamento, o tasto centrale: sposta la vista. Due dita su tablet.

## Quote

Senza nulla di selezionato, il pannello a destra elenca le misure di tutte le aste. Quando ne cambi una, le altre restano uguali e il
meccanismo si riassesta con la manovella ferma. Se con la nuova misura non si chiude, resta quella di prima e compare un avviso.
Per una manovella si può scrivere anche l'angolo. Per un punto si scrivono le coordinate e la direzione della guida.

## Controllo del meccanismo

Il pulsante in alto a destra dice se il meccanismo si muove e con quanti gradi di libertà (GDL). Serve un motore per ogni grado di libertà.
Con 0 gradi di libertà il meccanismo è bloccato; con più gradi che motori manca un vincolo o un motore.

## Simulare

- Barra spaziatrice: avvia e ferma. Frecce sinistra e destra: un passo alla volta.
- Trascina un punto del disegno, il cursore in basso o il grafico per scegliere la posizione.
- Le frecce sui punti con traiettoria sono le velocità.
- Il pannello Risultati riporta corsa e punti morti dei corsoi, massimi di velocità e accelerazione, oscillazione delle aste.
- Il grafico mostra una grandezza alla volta, per i punti con traiettoria o per le aste.
- Se la manovella non può fare un giro completo, il motore inverte ai due fine corsa e un avviso ne riporta gli angoli.

## Salvare ed esportare

- **Salva** conserva il progetto nel browser, solo su quel dispositivo. **Esporta file .motiontrack** serve per copie e altri computer.
- **Esporta disegno SVG** è in scala: un millimetro del meccanismo è un millimetro sul foglio.
- **Esporta dati CSV** contiene tutto il ciclo, con punto e virgola e virgola decimale, da aprire con Excel.
