# Motiontrack: manuale d'uso

Aggiornato alla versione 0.2.0.

Motiontrack disegna manovellismi piani e ne calcola il moto: posizioni, traiettorie, velocità, accelerazioni e forze.
Può anche cercare il meccanismo che segue una traiettoria. Non calcola attriti nelle cerniere né deformazioni, e non controlla se le aste si urtano.

## Convenzioni

- Lunghezze in millimetri, angoli in gradi, positivi in senso antiorario. X verso destra, Y verso l'alto.
- L'angolo di manovella è misurato dall'asse X: 0° quando la manovella punta a destra.
- La posizione disegnata è quella di partenza della simulazione, e fissa anche le lunghezze delle aste.
- Velocità di rotazione in giri al minuto (g/min), forze in newton (N), coppie in N·m, masse in kg.
- Il cilindro si disegna nella posizione di partenza, con lo stelo tutto dentro o tutto fuori.

## Disegnare

La sezione **Pronti** contiene meccanismi già fatti: si aggiungono al foglio con un clic. Il menu Esempi apre gli stessi in un foglio nuovo.
La sezione **Disegna** contiene gli elementi:

| Elemento | Tasto | Cosa fa |
|---|---|---|
| Seleziona e sposta | V | Sposta punti e aste. Un punto lasciato sopra un altro si unisce a quello |
| Asta | A | Si trascina da un punto all'altro, oppure due clic. Se parte da un'asta, vi aggiunge un punto |
| Cilindro | C | Si trascina dall'attacco della camicia a quello dello stelo |
| Cerniera a telaio | T | Fissa o libera un punto |
| Corsoio su guida | G | Il punto scorre su una guida fissa, oppure lungo l'asta che ha sotto |
| Motore | M | Fa girare un'asta attorno a una cerniera a telaio |
| Punto e traiettoria | P | Aggiunge un punto a un'asta e ne mostra la traiettoria |

- Un **corpo** con più di due punti si ottiene selezionando aste e punti e premendo Unisci (U). Se l'asta è semplice, basta aggiungerle un punto e poi spostarlo.
- Spostare un punto cambia le lunghezze delle aste collegate.
- I punti si agganciano alla griglia. Alt sospende l'aggancio.
- Rotella: zoom. Spazio e trascinamento, o tasto centrale: sposta la vista. Due dita su tablet.

## Motori e cilindri

Un motore può girare in continuo oppure andare avanti e indietro. Un cilindro va sempre avanti e indietro. Il movimento alternato ha
cinque tempi: attesa, andata, sosta, ritorno, sosta finale. La legge di moto dice come cambia la velocità durante la corsa:

| Legge | Uso |
|---|---|
| Cicloidale | Parte e arriva senza strappi |
| Armonica | Accelerazione più bassa della cicloidale, ma presente già alla partenza |
| Trapezia | Un terzo del tempo per accelerare, un terzo a velocità costante, un terzo per frenare |
| Velocità costante | Parte e si ferma di colpo |

Per mettere in sequenza più cilindri si usano le attese, con cicli della stessa durata. L'esempio «Cilindri in sequenza» fa A+ B+ B− A−, e il
grafico «Corsa cilindri» mostra le fasi.

## Carichi e forze

Nel pannello di un punto si scrivono la forza (X e Y), una resistenza che si oppone al moto e una massa. Nel pannello di un'asta, la sua massa.
In Simula compaiono coppia e potenza dei motori, spinta e tiro dei cilindri, reazioni nelle cerniere e nelle guide.
Il peso agisce verso il basso del foglio; si può togliere dal pannello Meccanismo.

## Ricerca da traiettoria

1. Nella sezione **Ricerca** premi Disegna la traiettoria. Disegnala a mano libera, oppure fai clic sui punti per cui deve passare; un clic sul primo punto la chiude.
2. Premi Cerca meccanismi. Dura qualche secondo.
3. Fai clic sui risultati per provarli sul foglio: ognuno sostituisce il precedente.

La ricerca propone fino a sei quadrilateri e biella-manovella che fanno il giro completo, con l'angolo di trasmissione sempre sopra 25°.
Per ognuno riporta lo scarto medio e massimo dalla traiettoria disegnata. Le curve con spigoli vengono solo approssimate.
Non si può imporre dove stanno le cerniere a telaio.

## Varianti

La sezione **Varianti** conserva più versioni del meccanismo nello stesso progetto. Con Confronta la variante compare tratteggiata nel disegno e nei
grafici, e i Risultati affiancano corse, massimi, angolo di trasmissione, coppie e forze.

## Immagine di sfondo

La sezione **Sfondo** mette sotto il disegno una foto o un disegno da ricalcare. Imposta la scala chiede due punti dell'immagine e la loro distanza reale.
Le immagini grandi si riducono a 1600 pixel e restano nel progetto e nel file.

## Quote

Senza nulla di selezionato, il pannello a destra elenca le misure di tutte le aste. Quando ne cambi una, le altre restano uguali e il
meccanismo si riassesta con la manovella ferma. Se con la nuova misura non si chiude, resta quella di prima e compare un avviso.
Per una manovella si può scrivere anche l'angolo. Per un punto si scrivono le coordinate e la direzione della guida.

## Controllo del meccanismo

Il pulsante in alto a destra dice se il meccanismo si muove e con quanti gradi di libertà (GDL). Serve un motore o un cilindro per ogni grado di libertà.
Con 0 gradi di libertà il meccanismo è bloccato; con più gradi che motori manca un vincolo o un motore.

## Simulare

- Barra spaziatrice: avvia e ferma. Frecce sinistra e destra: un passo alla volta.
- Trascina un punto del disegno, il cursore in basso o il grafico per scegliere la posizione.
- Le frecce sui punti con traiettoria sono le velocità.
- Il pannello Risultati riporta corsa e punti morti dei corsoi, massimi di velocità e accelerazione, oscillazione delle aste.
- Il grafico mostra una grandezza alla volta: moto dei punti con traiettoria e delle aste, corsa dei cilindri, angolo di trasmissione, coppie, spinte, potenze, reazioni.
- L'angolo di trasmissione si calcola per quadrilateri e biella-manovella con un solo motore. Sotto 40° compare un avviso.
- Se la manovella non può fare un giro completo, il motore inverte ai due fine corsa e un avviso ne riporta gli angoli.
- Se un cilindro o un motore alternato non può finire la corsa, il meccanismo si ferma dove si blocca e torna indietro. L'avviso dice dopo quanti secondi.

## Salvare ed esportare

- **Salva** conserva il progetto nel browser, solo su quel dispositivo. **Esporta file .motiontrack** serve per copie e altri computer.
- **Esporta disegno SVG** è in scala: un millimetro del meccanismo è un millimetro sul foglio.
- **Esporta disegno DXF** è in scala 1:1, in millimetri, con layer separati per aste, cilindri, cerniere, guide, traiettorie, quote e nomi. Contiene gli assi, non i contorni delle aste.
- **Esporta dati CSV** contiene tutto il ciclo, forze comprese se ci sono carichi, con punto e virgola e virgola decimale, da aprire con Excel.
