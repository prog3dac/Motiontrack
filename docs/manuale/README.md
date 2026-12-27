# Motiontrack: manuale d'uso

Aggiornato alla versione 0.8.0.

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
| Seleziona e sposta | V | Sposta punti e aste. Un punto lasciato sopra un altro si unisce a quello; un corsoio non si unisce a una cerniera a telaio né a un altro corsoio, perché perderebbe la guida |
| Asta | A | Si trascina da un punto all'altro, oppure due clic. Se parte da un'asta, vi aggiunge un punto |
| Asola | S | Si trascina dentro un'asta, da un estremo all'altro |
| Cilindro | C | Si trascina dall'attacco della camicia a quello dello stelo |
| Cerniera a telaio | T | Fissa o libera un punto |
| Corsoio su guida | G | Il punto scorre nell'asola o lungo l'asta che ha sotto, altrimenti su una guida fissa |
| Motore | M | Fa girare un'asta attorno a una cerniera a telaio |
| Punto e traiettoria | P | Aggiunge un punto a un'asta e ne mostra la traiettoria |

- Un **corpo** con più di due punti si ottiene selezionando aste e punti e premendo Unisci (U). Se l'asta è semplice, basta aggiungerle un punto e poi spostarlo.
- Spostare un punto cambia le lunghezze delle aste collegate, se non sono quotate.
- I punti si agganciano alla griglia. Alt sospende l'aggancio.
- Canc elimina la selezione. Da un punto toglie un passo alla volta: prima la cerniera a telaio (con il motore) o la guida, poi separa le aste unite in quel punto, infine elimina il punto. Un'asta che rimane con un solo punto sparisce.
- **Collegamenti**: il pannello dell'elemento scelto elenca a che cosa è legato, punto per punto: altre aste, telaio, guide, asole. Passa su una riga per vederlo sul foglio.
  **Scollega** stacca solo quell'elemento: riceve un punto suo nella stessa posizione, mentre cerniera a telaio, guida, carichi e traiettoria restano al punto di prima se lì ci sono altri elementi.
  Le misure non cambiano, quindi funziona anche con gli elementi vincolati. Per ricollegare, trascina il punto sopra l'altro.
- Rotella: zoom. Spazio e trascinamento, o tasto centrale: sposta la vista. Due dita su tablet.

## Scheletro di riferimento

Lo scheletro è uno schizzo quotato su cui posizionare gli elementi. Non entra nel calcolo del moto. Si apre dalla sezione **Scheletro** o con il tasto K.

| Strumento | Tasto | Cosa fa |
|---|---|---|
| Punto | P | Un riferimento isolato |
| Linea, Polilinea, Asse | L, O, E | Clic sugli estremi. La polilinea continua fino a Esc o finché torna su un punto già disegnato |
| Circonferenza | C | Centro, poi raggio |
| Arco | R | I due estremi, poi un punto dell'arco |
| Rettangolo | T | Due angoli opposti |
| Poligono | G | Regolare, da 3 a 24 lati: centro, poi un vertice |
| Quota, Angolo | D, A | Come nell'Editor degli elementi. Una circonferenza si quota come diametro o come raggio |

- I **vincoli** sono quelli degli elementi, più **Fisso**, che tiene un punto dov'è. Per la simmetria scegli due punti e un asse.
- Le quote possono partire dagli assi X e Y del foglio. Un punto messo su un asse ci resta.
- Una quota o un vincolo già determinato dagli altri, o incompatibile, viene rifiutato.
- La spunta **Asse o costruzione** disegna una geometria a tratto e punto.
- Il meccanismo si vede in trasparenza e non si può toccare. I punti nuovi si agganciano alle sue cerniere.

**Fine, torna al foglio** chiude l'ambiente. Sul foglio lo scheletro resta visibile, in viola, ma non si può scegliere, spostare o eliminare.
**Annulla** scarta le modifiche. Per cambiarlo si rientra con Modifica scheletro.

Sul foglio aste, cilindri, cerniere, corsoi e punti si agganciano a estremi, centri, punti medi, quadranti e incroci, poi alle linee e agli archi.
Un cerchietto arancione mostra l'aggancio; Alt lo sospende. Un corsoio messo su una linea ne prende la direzione.
L'aggancio vale nel momento in cui si posa l'elemento: se poi cambi lo scheletro, il meccanismo resta dov'è.

Lo scheletro si nasconde da **Mostra**. È lo stesso per tutte le varianti e viene salvato nel file.

## Livelli

I livelli servono quando nel foglio ci sono più meccanismi che si sovrappongono: si lascia visibile solo quello su cui si lavora.
Cambiano solo la vista. **Il calcolo comprende sempre tutto il foglio**, anche i gradi di libertà e gli errori del controllo.

1. Apri la sezione **Livelli** (L). **Un livello per meccanismo** divide il livello in cui stai disegnando: ogni gruppo di elementi collegati riceve il suo.
   Due meccanismi che hanno in comune solo una cerniera a telaio contano come separati.
2. Per dividere a mano, seleziona gli elementi e usa le spunte **Livelli** nel pannello a destra, oppure **Sposta in un livello nuovo**.
3. L'occhio mostra o nasconde un livello, **Solo questo** nasconde tutti gli altri. Il menu **Livelli** in basso fa lo stesso anche in Simula.

- Un elemento può stare in **più livelli insieme**: si vede se almeno uno è visibile. Sta sempre in almeno un livello.
- Un punto segue gli elementi che unisce: resta visibile finché ne resta visibile uno. Le asole seguono l'elemento che le porta, i motori l'asta che muovono.
- Gli elementi nuovi vanno nel livello evidenziato, che si cambia con **Disegna qui**. Deve essere visibile: se lo nascondi, passa a un altro.
- Quello che è nascosto non si seleziona, non si aggancia e non compare in misure, risultati, grafici, SVG e DXF. Il CSV contiene tutto.
- Con **Livelli nascosti in trasparenza** il resto del foglio si vede appena, senza poterlo toccare.
- Se sposti un punto in comune con un elemento nascosto, cambia anche quello: un avviso dice quale. Per proteggerlo, vincolalo nell'Editor.
- **Elimina** toglie il livello, non gli elementi: quelli che stavano solo lì passano a un altro livello.
- Mostrare e nascondere non passa da Annulla. I livelli si salvano nel progetto e valgono per tutte le varianti.

## Asole nelle leve

1. Con lo strumento **Asola** (S) trascina dentro un'asta. In un'asta semplice l'asola sta sull'asse; Alt la lascia libera.
2. Trascina sull'asola il punto di un'altra asta: diventa il suo perno. Anche un'asta nuova che finisce sull'asola ci si collega.

Fai clic sull'asola per scriverne larghezza, interasse e posizione. L'**interasse** è la distanza tra i centri dei due estremi, cioè la corsa disponibile
per il perno. Con Forma l'asola diventa un arco centrato in un altro punto dello stesso elemento, fino a mezzo giro.

Il perno non può uscire: se arriva in fondo, il meccanismo si ferma lì e il motore inverte. In Simula i Risultati riportano la corsa del perno e il
margine rimasto ai due estremi. Per togliere il perno dall'asola, cambia il suo Vincolo.

## Editor: quote e vincoli di un elemento

Quanto un elemento si può modificare dipende solo dalle sue quote e dai suoi vincoli:

| Elemento | Sul foglio |
|---|---|
| Senza quote né vincoli | Si ridimensiona trascinandone i punti o scrivendo le misure nel pannello, che non diventano quote |
| Vincolato in parte | Le quote restano ferme, cambia solo quello che è libero |
| Vincolato del tutto | La forma non cambia. L'elemento può ancora spostarsi e ruotare, e in Simula si muove. Sul foglio compare un lucchetto |

Quote e vincoli si mettono, si cambiano e si tolgono solo nell'**Editor**: doppio clic sull'elemento, oppure Q. A un'asta semplice basta la lunghezza.

| Strumento | Tasto | Cosa fa |
|---|---|---|
| Quota | D | Distanza tra due elementi, lunghezza di una linea, raggio di un cerchio, angolo tra due linee |
| Angolo | A | Angolo tra due linee, o tra tre punti con il vertice per secondo |
| Foro | F | Nuova cerniera dell'elemento. Su una linea, un cerchio o un loro incrocio ci resta sopra |
| Asola | S | Clic sul centro dei due estremi |
| Linea, Cerchio, Arco, Rettangolo, Poligono di costruzione | L, C, R, T, G | Geometrie di aiuto: servono a quotare e nel foglio non compaiono |

- Fatta la quota, scrivi il valore e premi Invio. Doppio clic sul numero per cambiarlo, trascinamento per spostarlo. Tra due punti la quota può essere allineata, orizzontale o verticale.
- Per la lunghezza di una linea o un raggio: clic sull'elemento, poi clic nel vuoto.
- I **vincoli** si applicano agli elementi scelti con Maiusc + clic: orizzontale, verticale, parallele, perpendicolari, coincidenti, tangenti, uguali, punto medio, concentriche, simmetrici. Per la simmetria: due punti e una linea.
- L'origine è nel primo punto dell'elemento e l'asse X passa per il secondo. Orizzontale e verticale si intendono rispetto a quell'asse, non al foglio.
- In alto si legge quante quote mancano. I punti cerchiati in blu si possono ancora muovere. Una quota già determinata dalle altre viene rifiutata, con il suo valore.

**Fine, torna al foglio** riporta l'elemento nel meccanismo, anche se mancano quote. **Annulla** scarta le modifiche.
Le geometrie di costruzione possono restare libere: contano solo i punti e le asole dell'elemento.

- Nel pannello le misure determinate da quote e vincoli si leggono soltanto.
- Un elemento vincolato si può eliminare intero. Punti e asole quotati si tolgono dall'Editor; se è vincolato del tutto, lì si aggiungono anche quelli nuovi.
- Le altre aste restano uguali. Se con la nuova forma il meccanismo non si chiude, si adattano quelle che le loro quote lasciano libere, e un avviso dice quali.
- Una cerniera a telaio si tiene ferma sul foglio con il vincolo **Fisso**, dal suo pannello.
- Nei progetti salvati con le versioni precedenti gli elementi bloccati ricevono all'apertura le quote che mancano. Se le quote di un elemento non bloccato erano rimaste indietro, vale il disegno.

## Angoli e distanze tra elementi

Con Maiusc + clic scegli due aste: il pannello mostra l'**angolo** tra loro. Scegli due punti: mostra la **distanza**. Scrivendo il valore il meccanismo si porta in quella
posizione e le aste restano uguali. Tra due cerniere a telaio si sposta la seconda.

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
- Le traiettorie sono sempre in primo piano, sopra elementi, nomi e quote. Si nascondono da **Mostra**.
- Le frecce sui punti con traiettoria sono le velocità.
- Il pannello Risultati riporta corsa e punti morti dei corsoi, massimi di velocità e accelerazione, oscillazione delle aste.
- Il grafico mostra una grandezza alla volta: moto dei punti con traiettoria e delle aste, corsa dei cilindri, angolo di trasmissione, coppie, spinte, potenze, reazioni.
- L'angolo di trasmissione si calcola per quadrilateri e biella-manovella con un solo motore. Sotto 40° compare un avviso.
- Se la manovella non può fare un giro completo, il motore inverte ai due fine corsa e un avviso ne riporta gli angoli.
- Se un cilindro o un motore alternato non può finire la corsa, il meccanismo si ferma dove si blocca e torna indietro. L'avviso dice dopo quanti secondi.

## Salvare ed esportare

- **Salva** conserva il progetto nel browser, solo su quel dispositivo. **Esporta file .motiontrack** serve per copie e altri computer.
- **Esporta disegno SVG** è in scala: un millimetro del meccanismo è un millimetro sul foglio.
- **Esporta disegno DXF** è in scala 1:1, in millimetri, con layer separati per aste, asole, cilindri, cerniere, guide, traiettorie, quote, nomi e scheletro. Contiene gli assi delle aste, non i contorni; le asole hanno il contorno vero.
- **Esporta dati CSV** contiene tutto il ciclo, forze comprese se ci sono carichi, con punto e virgola e virgola decimale, da aprire con Excel.

## Installare l'app

- **File → Installa l'app…** mette Motiontrack tra le app del computer o del tablet. Se il browser non apre la richiesta, compaiono le istruzioni.
- Dopo la prima apertura funziona anche senza rete, pure nella scheda del browser.
- Con Chrome ed Edge su computer, l'app installata apre i file `.motiontrack` con doppio clic. Il file prende il posto del foglio aperto; Ctrl+Z lo riporta.
- Quando esce una versione nuova compare un avviso in basso a destra: **Aggiorna** ricarica la pagina e ritrova il lavoro aperto.
- I progetti restano quelli salvati nel browser da cui si installa.
