# Motiontrack: manuale d'uso

Aggiornato alla versione **0.65.0**.

Motiontrack disegna manovellismi piani e ne calcola il moto: posizioni, traiettorie, velocità, accelerazioni e forze.
Può anche cercare il meccanismo che segue una traiettoria. Non calcola deformazioni, e non controlla se le aste si urtano.

## Convenzioni

- Lunghezze in millimetri, angoli in gradi, positivi in senso antiorario. X verso destra, Y verso l'alto.
- L'angolo di manovella è misurato dall'asse X: 0° quando la manovella punta a destra. Se il motore è su un albero vuoto, che muove il resto con una trasmissione, parte da 0° nella posizione disegnata.
- La posizione disegnata è quella di partenza della simulazione, e fissa anche le lunghezze delle aste.
- Velocità di rotazione in giri al minuto (g/min), forze in newton (N), coppie in N·m, masse in kg.
- Il cilindro si disegna nella posizione di partenza, con lo stelo tutto dentro o tutto fuori.

## Disegnare

La barra a sinistra sceglie la sezione della palette. Un clic sulla sezione già aperta **nasconde la palette** e lascia più spazio al foglio;
un clic su una sezione qualsiasi la riapre. Il disegno resta fermo sullo schermo, i tasti degli strumenti funzionano anche a palette nascosta
e la scelta resta in questo browser. Quando serve scrivere la distanza per la scala dello sfondo, la palette si riapre da sola.
**Livelli** apre invece una finestra sul foglio, e la palette resta com'è.

La sezione **Pronti** contiene meccanismi già fatti: si aggiungono al foglio con un clic. Il menu Esempi apre gli stessi in un foglio nuovo.
La sezione **Disegna** contiene gli elementi:

| Elemento | Tasto | Cosa fa |
|---|---|---|
| Seleziona e sposta | V | Sposta punti e aste. Un punto lasciato sopra un altro si unisce a quello; un corsoio non si unisce a una cerniera a telaio né a un altro corsoio, perché perderebbe la guida |
| Asta | A | Si trascina da un punto all'altro, oppure due clic. Se parte da un'asta, vi aggiunge un punto |
| Asola | S | Si trascina dentro un'asta, da un estremo all'altro |
| Cilindro | C | Si trascina dall'attacco della camicia a quello dello stelo |
| Attuatore lineare | X | Un clic su un corsoio a guida fissa lo motorizza (un altro clic toglie l'attuatore). Trascinando tra due punti si disegna un elettrocilindro |
| Molla | W | Si trascina da un attacco all'altro. Su un punto o su un'asta si aggancia, nel vuoto nasce un supporto a telaio. Vedi [Molle](#molle) |
| Smorzatore | N | Si trascina da un attacco all'altro, come una molla. Vedi [Smorzatori](#smorzatori) |
| Molla di torsione | O | Un clic su una cerniera attorno a cui gira un elemento. Vedi [Molle di torsione](#molle-di-torsione) |
| Camma | E | Si trascina dal centro di rotazione al cedente; il tipo si sceglie nella palette |
| Supporto a telaio | T | Incerniera un punto al telaio. Se è già un supporto lo seleziona e basta: si toglie dal suo pannello. Nel vuoto mette un supporto nuovo, che resta anche senza elementi. Vedi [Supporti, guide e corsoi](#supporti-guide-e-corsoi) |
| Corsoio su guida | G | Il punto scorre nell'asola o lungo l'asta che ha sotto, altrimenti su una guida fissa. Se è già un corsoio lo seleziona e basta. Nel vuoto mette una guida con un corsoio nuovo |
| Motore | M | Fa girare un'asta attorno al suo supporto. Su un supporto vuoto mette un albero con il motore, pronto per quello che ci disegnerai |
| Trasmissione flessibile | B | Cinghia o catena tra due o più alberi: un clic sul supporto che muove, uno su quello mosso. Vedi [Trasmissione flessibile](#trasmissione-flessibile) |
| Ingranaggi | I | Ruote dentate tra due o più alberi: un clic sul supporto che muove, uno su quello mosso, poi modulo e denti. Vedi [Ingranaggi](#ingranaggi) |
| Punto e traiettoria | P | Aggiunge un punto a un'asta e ne mostra la traiettoria |

- Con più alberi sullo stesso supporto gli strumenti Motore, Camma, Trasmissione e Ingranaggi chiedono su quale andare. Indicando una voce l'albero si evidenzia sul foglio. Un motore che c'è già non si toglie con lo strumento, ma dal suo pannello.
- Un'asta disegnata da un supporto che porta già altri alberi nasce su un **albero nuovo**, folle. Accanto compare la scelta **Albero nuovo** o **Calettata su AL1**: puoi ignorarla, e cambiare dopo dal pannello o con il tasto destro.
- Prima di togliere un supporto o una guida il programma elenca tutto quello che va via. **Togli tutto**, o un secondo Canc, conferma.
- Un **corpo** con più di due punti si ottiene selezionando aste e punti e premendo Unisci (U). Se l'asta è semplice, basta aggiungerle un punto e poi spostarlo.
- Spostare un punto cambia le lunghezze delle aste collegate, se non sono quotate.
- I punti si agganciano alle righe della griglia. Alt sospende l'aggancio.
  Il passo segue lo zoom: 1, 2, 5, 10, 20, 50… mm. Le righe più marcate sono ogni 10 mm con passo 1 o 2, ogni 50 con passo 5, ogni 100 con passo 10 o 20, e così via. **Mostra** nasconde la griglia; l'aggancio resta.
- Con più elementi selezionati, trascinandone uno si spostano tutti insieme, anche se lo si afferra da una sua cerniera. Un clic senza trascinare sceglie solo la cerniera.
  Se nella selezione c'è una cerniera con il vincolo Fisso non si sposta niente e un messaggio dice quale: **Togli Fisso**, nel pannello, libera tutte quelle scelte.
- **Frecce della tastiera**: spostano la selezione di 1 mm, con Maiusc di 10 mm, con Alt di 0,1 mm. Il passo non dipende dallo zoom né dalla griglia.
  Valgono le regole del trascinamento: quote e vincoli restano rispettati e le cerniere con il vincolo Fisso stanno ferme. Un punto portato sopra un altro però non si unisce: per unirli va trascinato.
  Più passi di seguito si annullano con un solo Ctrl+Z.
- **Frecce nei campi dei valori**: aumentano o diminuiscono di 1 mm, e tenendole premute il passo si ripete. Maiusc fa passi dieci volte più lunghi, Alt dieci volte più corti. Dentro un campo valgono anche i tasti ↑ e ↓.
  Il passo è 1 anche per gradi, giri e newton; è 0,1 per secondi e kg, 0,5 per il modulo, e un dente intero per le ruote. Si parte dal valore scritto, senza arrotondarlo: da 12,3 si va a 13,3.
  Nelle tabelle dei tratti di camme e movimenti le frecce compaiono portando il puntatore sul campo, o scegliendolo.
  La modifica si applica subito, con le stesse regole di un valore scritto. Nei dati di ingranaggi nuovi e nella casella accanto a una quota cambia solo il numero, che si conferma come sempre.
  Più passi di seguito sullo stesso campo si annullano con un solo Ctrl+Z. La distanza reale dello sfondo non ha frecce, perché si scrive una volta sola.
- Canc elimina la selezione. Da un punto toglie un passo alla volta: prima la cerniera a telaio o la guida, poi separa le aste unite in quel punto, infine elimina il punto. Un'asta che rimane con un solo punto sparisce. Togliendo la cerniera al centro di una camma sparisce anche la camma.
  Eliminando un'asta o una camma restano il supporto, l'albero se ha un motore o una ruota, e la guida del corsoio.
  Se con un elemento va via anche un motore, il centro di una trasmissione, un attuatore o un movimento voluto, un messaggio lo dice.
- **Collegamenti**: il pannello dell'elemento scelto elenca a che cosa è legato, punto per punto: altre aste, telaio, guide, asole, camme, albero e trasmissioni. Passa su una riga per vederlo sul foglio. Se togliere un collegamento porta via altro, la riga lo dice prima.
  Per un albero mosso da un motore c'è la **catena del moto**, per esempio «M1 → AL1 → T1 (×0,5) → AL2»: il numero dice quanti giri fa l'albero dopo per ogni giro di quello prima, con il meno se il verso si inverte.
  Senza niente di selezionato, il pannello elenca tutti gli **alberi** con la loro catena.
  **Scollega** stacca solo quell'elemento: riceve un punto suo nella stessa posizione, mentre cerniera a telaio, guida, carichi e traiettoria restano al punto di prima se lì ci sono altri elementi.
  Le misure non cambiano, quindi funziona anche con gli elementi vincolati. Per ricollegare, trascina il punto sopra l'altro.
- **Tasto destro**: apre un menu con i comandi adatti a quello che c'è sotto il puntatore, descritto qui sotto.
- Rotella: zoom. Spazio e trascinamento, o tasto centrale: sposta la vista. Due dita su tablet. Funziona anche a metà di un disegno, senza interromperlo; con due dita invece il disegno in corso si interrompe.

### Menu del tasto destro

Il clic destro sceglie l'elemento sotto il puntatore e apre i suoi comandi. Se fa parte di una selezione di più elementi, la selezione resta e i comandi valgono per tutti.

| Dove | Comandi |
|---|---|
| Punto | Asta, cilindro o molla da lì; molla di torsione, se lì gira un elemento; Mobile, Cerniera a telaio o Corsoio; motore (uno per albero), apri l'albero, attuatore lineare, Fisso, traiettoria; separa gli elementi uniti; elimina |
| Asta | Editor, asta, cilindro o molla da lì, aggiungi un punto lì, motore, caletta o rendi folle, apri l'albero, duplica, elimina |
| Cilindro, asola, camma | Blocca tutte le misure e inverti attacchi per il cilindro, Editor per l'asola, motore e albero per la camma; elimina |
| Molla | Blocca o sblocca tutti i dati, elimina; per quella di torsione anche inverti il verso |
| Trasmissione, ingranaggi | Editor, aggiungi un centro o una ruota, elimina |
| Più elementi | Unisci, duplica, ruota, specchia, sposta in un livello nuovo, elimina |
| Riga della **Gerarchia** | I comandi dell'elemento, più isola, livello, nascondi o mostra: vedi [Gerarchia](#gerarchia) |
| Foglio vuoto | Asta, cilindro, molla o supporto o corsoio in quel punto; Annulla, Ripeti, seleziona tutto, adatta la vista, Simula |
| Simula | Avvia o pausa, riparti dall'inizio, adatta la vista, torna a Disegna |
| Editor e scheletro | Quota, i vincoli possibili tra gli elementi scelti, cambia valore, elimina |

- Dove più aste si sovrappongono, **Scegli … che sta sotto** prende quelle coperte.
- Se un comando porta via anche altro, la voce lo dice prima, per esempio «Mobile (toglie motore M1)».
- Il corsoio segue la regola dello strumento: scorre nell'asola o lungo l'asta che ha sotto, altrimenti su una guida fissa. La voce dice quale delle tre.
- «Elimina punto» lo elimina subito, mentre Canc procede un passo alla volta.
- Mentre disegni, il clic destro fa come Esc: interrompe l'asta, la polilinea o la quota in corso. Il successivo apre il menu.
- Nel menu si va anche con le frecce e Invio; Esc o un clic fuori lo chiudono. Sul Mac vale anche Ctrl e clic. Sui tablet si apre tenendo premuto il dito, con lo strumento Seleziona.

### Informazioni al passaggio del mouse

Fermando il mouse per circa mezzo secondo compare un riquadro con le informazioni su quello che è indicato:

- **Nei pannelli**: che cosa significa il valore, da dove si misura e che cosa succede cambiandolo. Vale per campi, caselle, tabelle dei tratti e Risultati.
- **Sulle scelte**: la voce attuale e la spiegazione delle altre. Il riquadro compare prima di aprire l'elenco: a elenco aperto il browser non dice quale voce è indicata. Con più di sette voci diverse spiega solo quella scelta.
- **Sul foglio e nella Gerarchia**: misure, vincoli e collegamenti dell'elemento, con il problema se ce n'è uno. In Simula i valori sono quelli dell'istante e si aggiornano.
- **Nell'Editor**: strumenti, vincoli, quote e geometrie.

Il riquadro sparisce appena si preme, si scrive o si scorre. Con il tasto Tab compare anche sul campo raggiunto da tastiera.
Si disattiva da **Mostra**, «Informazioni al passaggio del mouse», e la scelta resta in questo browser. 

**Con il dito**, su tablet, il riquadro si apre così e resta finché non tocchi altrove:

- Nei pannelli e nella Gerarchia tieni premuto il nome della riga per mezzo secondo. Funziona anche sui pulsanti che hanno solo un'icona. Dentro i campi no: lì il dito fermo sceglie il testo.
- Sul foglio tieni premuto un elemento e scegli **Informazioni** dal menu, in Disegno e in Simula. Nell'Editor non c'è.

## Simboli sul foglio

La **forma** dice che elemento è, il **colore** che ruolo ha. Con più livelli il contorno prende il colore del livello, la forma resta.

| Simbolo | Significato |
|---|---|
| Perno bianco | Gira libero: una cerniera mobile, o un albero **folle** |
| Perno pieno | Un albero **con moto**, cioè mosso da un motore o da una trasmissione |
| Tacca sul perno | Punta verso ogni elemento calettato. Manca su un albero folle con un'asta sola |
| Anello bianco attorno al perno pieno | Sullo stesso supporto ci sono anche alberi **folli** |
| Nome dell'albero, con il bordo a trattini | L'albero è folle |
| Spilla accanto al telaio | Cerniera con il vincolo **Fisso** |
| Arco blu con una freccia | Motore a rotazione continua, nel suo verso |
| Arco blu con due frecce | Motore avanti e indietro; con tre tacche è a posizioni |
| Sigla «M2 = M1», bianca con il bordo blu | Il motore M2 segue M1. Con il meno, «M2 = −M1», gira al contrario |
| Blocco nero con la «M» | Motore elettrico di un attuatore lineare: un cilindro pneumatico non ce l'ha |
| Due linee lisce con un carrello | Attuatore lineare generico su guida |
| Vite con i filetti, supporti e chiocciola con la flangia | Attuatore a vite. Tre sfere nella chiocciola: a ricircolo di sfere; chiocciola rigata e filetti a spigoli: trapezia. Il simbolo non è in scala, e l'inclinazione dei filetti dice il verso dell'elica |
| Ruota dentata piccola accanto alla «M» | Riduttore a vite senza fine tra motore e vite |
| Arco nero sottile | Albero trascinato da una trasmissione: non ha un motore suo |
| Puleggia con le razze | Gira con l'albero. Senza razze è un rullo folle |
| Linea a tratto e punto su una camma | Percorso dell'asse del rullo rispetto alla camma. Quello del secondo rullo è marrone, a tratto e due punti |
| Ruota dentata | Denti schematici, circonferenza primitiva a tratto e punto. Se i denti sono troppo fitti per lo zoom resta la circonferenza di testa |

| Colore | Significato |
|---|---|
| Nero e grigio | I pezzi |
| Blu | I motori sugli alberi. Il motore di un attuatore è nero, con la «M» |
| Arancione | Selezione e aggancio |
| Magenta | Quello che imponi tu: carichi, movimento voluto, traiettoria cercata |
| Rosso | Errore |
| Viola | Scheletro di riferimento |
| Marrone | Secondo rullo di una camma coniugata o a nervatura, con il suo percorso |

Le **sigle** sono in una pillola per motori (M) e alberi (AL), in un riquadro per trasmissioni e ingranaggi (T), camme (K), cilindri pneumatici (C) e attuatori elettrici (A).
I punti hanno solo lettere: dopo Z vengono AA, AB e così via. Nei progetti salvati i nomi restano quelli che erano.
Le sigle evitano nomi, quote e altre sigle finché c'è posto. Si nascondono da **Mostra**, con *Sigle di motori, alberi ed elementi*.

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
| Taglia | X | Come nell'Editor degli elementi |
| Quota, Angolo | D, A | Come nell'Editor degli elementi. Una circonferenza si quota come diametro o come raggio |

- I **vincoli** sono quelli degli elementi, più **Fisso**, che tiene un punto dov'è. Per la simmetria scegli due punti e un asse.
- Le quote possono partire dagli assi X e Y del foglio. Un punto messo su un asse ci resta.
- Una quota o un vincolo già determinato dagli altri, o incompatibile, viene rifiutato.
- La spunta **Asse o costruzione** disegna una geometria a tratto e punto.
- Il meccanismo si vede in trasparenza e non si può toccare. I punti nuovi si agganciano alle sue cerniere.

**Fine, torna al foglio** chiude l'ambiente. Sul foglio lo scheletro resta visibile, in viola, ma non si può scegliere, spostare o eliminare.
**Annulla** scarta le modifiche. Per cambiarlo si rientra con Modifica scheletro.

### Importare un DXF nello scheletro

**Importa DXF…** sta nella sezione Scheletro e, dentro l'ambiente, sotto gli strumenti. La finestra mostra l'anteprima e chiede:

- **Unità**: quella scritta nel file, se c'è. Le **dimensioni** in millimetri dicono subito se è giusta.
- **Posizione**: come nel file, o con il centro del disegno nell'origine. La seconda è proposta quando il disegno è lontano dall'origine.
- **Layer**: quelli spenti o congelati nel CAD partono senza spunta.

Entrano linee, archi, circonferenze, punti, polilinee, ellissi e spline, anche dentro i blocchi. Testi, quote, tratteggi e solidi restano fuori: la finestra dice quanti sono.
Una polilinea entra divisa in linee e archi, che si eliminano uno per uno. Ellissi e spline diventano curve per punti. I doppioni esatti entrano una volta sola.
Il file deve essere un DXF di testo: un DWG o un DXF binario va prima salvato dal CAD come DXF. Il massimo è 20.000 geometrie.

Le geometrie importate sono **riferimenti**: niente viene interpretato e non contano tra le quote mancanti.

- Si scelgono con un clic o con il riquadro e si eliminano con Canc.
- Le figure nuove si agganciano ai loro estremi, centri, punti medi, quadranti e incroci, e poi alle curve. L'aggancio dà la posizione e non crea un vincolo.
- Non si trascinano, per non spostarle per sbaglio. Nel pannello a destra **Sposta…** chiede un punto di partenza e uno di arrivo, e **Ruota di 90°** le gira attorno al loro centro. **Allinea…** le porta su due punti: clic su un punto del disegno e su dove deve arrivare, poi su un secondo punto e sulla direzione che deve prendere. Valgono per quelle scelte, o per tutte se non ne scegli.
- **Rendi quotabile** le trasforma in geometrie dello scheletro: gli estremi che si toccano diventano un punto solo e nessun altro vincolo viene aggiunto. Le curve per punti restano riferimenti. Il comando si ferma se lo scheletro supererebbe 300 geometrie quotabili: il calcolo delle quote rallenterebbe.

Sul foglio aste, cilindri, cerniere, corsoi e punti si agganciano a estremi, centri, punti medi, quadranti e incroci, poi alle linee e agli archi.
Un cerchietto arancione mostra l'aggancio; Alt lo sospende. Un corsoio messo su una linea ne prende la direzione.
L'aggancio vale nel momento in cui si posa l'elemento: se poi cambi lo scheletro, il meccanismo resta dov'è.

Nella sezione **Scheletro** e nel menu **Mostra**, che c'è anche in Simula, si sceglie se vederlo e se portarlo **in primo piano**: passa sopra gli elementi e resta sotto le traiettorie.
Da nascosto non aggancia e non entra in SVG e DXF. Non è un livello, quindi mostrare o nascondere i livelli non lo tocca.
Le due scelte si salvano nel progetto. Lo scheletro è lo stesso per tutte le varianti e viene salvato nel file.

## Livelli

I livelli servono quando nel foglio ci sono più meccanismi che si sovrappongono: si lascia visibile solo quello su cui si lavora.
Cambiano solo la vista. **Il calcolo comprende sempre tutto il foglio**, anche i gradi di libertà e gli errori del controllo.

1. Apri la finestra **Livelli** (L), che resta sul foglio mentre lavori e si sposta trascinandone il titolo. **Un livello per meccanismo** divide il livello in cui stai disegnando: ogni gruppo di elementi collegati riceve il suo.
   Due meccanismi che hanno in comune solo una cerniera a telaio contano come separati.
2. Per dividere a mano, seleziona gli elementi e usa le spunte **Livelli** nel pannello a destra, oppure **Sposta in un livello nuovo**.
3. L'occhio mostra o nasconde un livello, **Solo** nasconde tutti gli altri. Il menu **Livelli** in basso fa lo stesso, e riapre la finestra anche in Simula.

- Ogni livello ha un **colore**, che si cambia facendo clic sul quadratino: otto proposti, oppure **Altro**. Con almeno due livelli aste, cilindri, camme, trasmissioni, ingranaggi e punti isolati lo prendono sul foglio e nell'SVG.
  Un elemento in più livelli visibili ne alterna i colori. Le cerniere restano neutre, perché possono unire livelli diversi. Selezione ed errori coprono il colore del livello. **Colori dei livelli sul foglio** li toglie.
- Se la finestra copre il disegno, **Adatta** (F) lo sposta nella parte libera del foglio.
- Il numero di elementi è un pulsante: seleziona tutto quello che sta in quel livello.
- Un elemento può stare in **più livelli insieme**: si vede se almeno uno è visibile. Sta sempre in almeno un livello.
- Un punto segue gli elementi che unisce: resta visibile finché ne resta visibile uno. Asole e camme seguono l'elemento che le porta, i motori l'albero che muovono.
- **Trasmissioni flessibili e ingranaggi** hanno un livello loro, che si sceglie dal loro pannello come per un'asta: si possono nascondere lasciando le manovelle, o vedere da soli con i loro supporti. Il livello vale per tutta la trasmissione, non per una ruota sola.
  Nei progetti salvati prima della 0.33.0 ricevono i livelli degli elementi che collegano, quindi si vede quello che si vedeva.
- Gli elementi nuovi, comprese le copie fatte con **Duplica**, vanno nel livello evidenziato, che si cambia con la matita. Deve essere visibile: se lo nascondi, passa a un altro.
- Quello che è nascosto non si seleziona, non si aggancia e non compare in misure, risultati, grafici, SVG e DXF. Il CSV contiene tutto.
- Con **Elementi nascosti in trasparenza** il resto del foglio si vede appena, senza poterlo toccare.
- Se sposti un punto in comune con un elemento nascosto, cambia anche quello: un avviso dice quale. Per proteggerlo, vincolalo nell'Editor.
- La **✕** in fondo alla riga elimina il livello, non gli elementi: quelli che stavano solo lì passano a un altro livello.
- Nomi e colori si annullano con Ctrl+Z, mostrare e nascondere no. I livelli si salvano nel progetto e valgono per tutte le varianti.

## Filtro per tipo

Il menu **Tipi**, in basso a destra, elenca i tipi di elemento che ci sono sul foglio: aste e corpi, supporti, guide e corsoi, alberi, motori, cilindri, attuatori, molle, camme, trasmissioni, ingranaggi, movimenti voluti.

- La spunta mostra o nasconde un tipo, **Solo** nasconde tutti gli altri, **Mostra tutti** toglie il filtro. Con un filtro attivo il menu è blu e dice quanti tipi si vedono, per esempio «Tipi 2 di 6».
- Il numero è un pulsante: seleziona tutti gli elementi di quel tipo, e se il tipo è nascosto lo mostra. Per i motori sceglie il loro supporto, per le guide il corsoio. In Simula è spento.
- Il filtro si somma ai livelli: si vede quello che sta in un livello visibile ed è di un tipo visibile. Come i livelli, vale per misure, risultati, grafici, SVG e DXF, e **non cambia il calcolo**.
- I punti seguono gli elementi che uniscono: spegnendo **Supporti** sparisce il simbolo del telaio e resta il perno, le asole il loro corpo, i carichi il loro punto.
- Un elemento appena disegnato riaccende il suo tipo. **Duplica** copia anche i tipi nascosti, altrimenti la copia sarebbe un meccanismo a metà.
- Se modifichi o elimini qualcosa e cambiano anche elementi nascosti, un avviso dice quali.
- È solo una scelta di vista: non si salva nel progetto e si azzera quando ne apri un altro.

## Gerarchia

La sezione **Gerarchia**, nella barra a sinistra, mostra chi è collegato a chi partendo dal telaio: supporto, albero, elementi calettati con motore e ruote, poi quello che è incernierato a loro.
Accanto al nome di un albero c'è scritto se è **folle** o **con moto**, e da quale trasmissione arriva. Accanto a un elemento c'è il punto in cui è collegato: «in B», «rullo in F», «scorre in C».

- **Un clic** su una riga sceglie l'elemento sul foglio, con Maiusc lo aggiunge alla selezione. Scegliendolo sul foglio la sua riga si apre e si evidenzia. Il motore apre il pannello del suo albero.
- Un meccanismo è un anello chiuso, quindi ogni elemento ha **una riga sola**, la più vicina al telaio. Dove il giro si richiude c'è un **richiamo** grigio con una freccia: un clic porta all'elemento vero.
- **Cerca un elemento** lascia le righe con quel nome e i rami che le portano. La freccia a sinistra chiude un ramo.
- Una **molla** sta sotto il suo supporto, o sotto l'elemento a cui è attaccata. Non porta altri elementi. Una molla di torsione sta sotto il supporto della sua cerniera, o sotto l'elemento che spinge.
- In fondo ci sono i corsoi su guida fissa e i pezzi non ancora collegati al telaio.

Ogni riga ha i suoi pulsanti. Isola e occhio compaiono passando sopra la riga o scegliendola:

| Pulsante | Effetto |
|---|---|
| **Isola** | Restano solo il ramo e ciò su cui poggia, il resto va in trasparenza. Un secondo clic riporta la vista di prima. Manca su motori, ruote e attuatori |
| **Livello**, il quadratino colorato | Sposta tutti gli elementi del ramo in un livello solo, anche nuovo. Due quadratini: il ramo sta in più livelli. Supporti, alberi e motori non hanno un livello proprio: si spostano gli elementi che l'albero porta. Una trasmissione unisce più rami, quindi non segue nessuno di loro: si sposta tutta intera dalla riga di una sua ruota |
| **Occhio** | Nasconde il ramo o lo mostra di nuovo. Una trasmissione sparisce quando sono nascoste tutte le sue ruote |

**Tasto destro** su una riga: sceglie l'elemento e apre gli stessi comandi del [menu sul foglio](#menu-del-tasto-destro), seguiti da quelli della tabella qui sopra. Se la riga fa parte di una selezione di più elementi, la selezione resta e i comandi valgono per tutti.

- **Albero**: mette o toglie il motore; si elimina solo se è vuoto. **Motore** e **attuatore** si tolgono. **Ruota**: i comandi sono quelli di tutta la trasmissione; con più di due centri si toglie anche solo il suo, negli ingranaggi solo se è in fondo al treno.
- **Seleziona tutto il ramo** sceglie gli elementi del ramo che si vedono, per spostarli, duplicarli o eliminarli insieme. Supporti e trasmissioni restano fuori, perché servono anche ad altri rami.
- **Elimina** toglie solo l'elemento della riga, non il ramo che porta.
- Aggiungere un punto, o disegnare da metà di un'asta, si fa solo dal foglio, perché serve la posizione.
- Su una riga nascosta il menu ha solo i comandi di vista.

**Mostra tutto** compare quando qualcosa è nascosto da qui. Isola e occhio si sommano ai livelli e al filtro per tipo, valgono anche in Simula e nei file SVG e DXF, e il menu **Tipi** lo ricorda con «vista parziale».
Il calcolo comprende sempre tutto. Non si salvano nel progetto e si azzerano quando ne apri un altro. Un elemento appena disegnato si vede sempre.

## Asole nelle leve

1. Con lo strumento **Asola** (S) trascina dentro un'asta. In un'asta semplice l'asola sta sull'asse; Alt la lascia libera.
2. Trascina sull'asola il punto di un'altra asta: diventa il suo perno. Anche un'asta nuova che finisce sull'asola ci si collega.

Fai clic sull'asola per scriverne larghezza, interasse e posizione. L'**interasse** è la distanza tra i centri dei due estremi, cioè la corsa disponibile
per il perno. Con Forma l'asola diventa un arco centrato in un altro punto dello stesso elemento, fino a mezzo giro.

Il perno non può uscire: se arriva in fondo, il meccanismo si ferma lì e il motore inverte. In Simula i Risultati riportano la corsa del perno e il
margine rimasto ai due estremi. Per togliere il perno dall'asola, cambia il suo Vincolo.

## Camme

Con lo strumento **Camma** (E) trascina dal centro di rotazione al **cedente**, cioè al pezzo mosso dalla camma. Il centro è una cerniera a telaio, o un punto
vuoto che lo diventa.

- Se finisci **nel vuoto** nasce il cedente scelto nella palette: una **punteria**, con lo stelo e le sue guide, o una **leva oscillante**, con il rullo in punta e la cerniera a telaio.
- Se finisci su un **corsoio** a guida fissa, o su un'**asta incernierata a telaio**, la camma muove quello. Nel secondo caso il cedente è una leva oscillante.
- Se nel centro c'è già un'asta, la camma si cala su quella: più camme sullo stesso centro girano insieme.
- Se invece le camme hanno centri solo sovrapposti, ognuna gira per conto suo: per farle girare insieme si calettano sullo stesso [albero](#alberi).

Punteria e leva si scambiano anche dal pannello della camma, voce **Cedente**: rullo e raggio base restano uguali, l'alzata si converte tra mm e gradi e il carico
passa al rullo. Se il cedente muove altri elementi o ha quote il cambio non si fa: prima vanno scollegati, o tolte nell'Editor.

### Tipi

Con lo strumento attivo il tipo si sceglie nella palette; dopo si cambia dal pannello della camma.

Le **camme a disco** girano attorno a un asse perpendicolare al foglio:

| Tipo | Come lavora | Trattiene il cedente |
|---|---|---|
| Rullo | Rullo sul profilo esterno. Con raggio 0 è una punta | No |
| Rullo in gola | Il rullo corre in una gola scavata nel disco | Sì |
| A nervatura | Detta anche a verme. Una nervatura chiusa sul disco, stretta tra due rulli dello stesso cedente, uno interno e uno esterno | Sì |
| Coniugate | Due camme sullo stesso albero, due rulli sullo stesso cedente. Il secondo profilo si ricava dal primo | Sì |

Dove la camma non trattiene il cedente serve una molla, un peso o un'altra forza che lo tenga a contatto.

Le **camme lineari** sono piastre che traslano su una guida:

| Tipo | Come lavora | Trattiene il cedente |
|---|---|---|
| Rullino singolo | Il rullino appoggia sul profilo della piastra | No |
| Rullino in cava | Il rullino corre in una cava della piastra | Sì |
| Doppio rullino | Due rullini dello stesso cedente stringono una nervatura della piastra | Sì |

Per disegnarne una parti da un corsoio su guida fissa, oppure dal vuoto: in quel caso nascono la piastra, le sue guide e il cilindro che la tira. La piastra può
essere mossa anche da una biella. Deve avere due punti su guide parallele, altrimenti potrebbe girare.

Nelle camme **a nervatura**, a disco o lineari, la distanza tra i due rulli è fissa, mentre la spinta si inclina durante la salita e la discesa. Per restare a contatto con entrambi la nervatura
si assottiglia un po' in quei tratti: il pannello riporta lo **spessore reale** e un avviso compare sotto la metà di quello scritto. Lavorandola a spessore costante,
nei tratti inclinati i rulli forzerebbero. Per questo nel DXF ci sono i due fianchi veri. Su una leva i rulli stanno uno di fronte all'altro, perpendicolari al braccio.

Le camme a tamburo e frontali, che spingono lungo il proprio asse, non stanno in un piano e non sono previste.

### Misure

Un clic sulla camma apre il suo pannello:

| Misura | Significato |
|---|---|
| Raggio base | Distanza del profilo dal centro ad alzata zero. Per una lineare è l'altezza sulla guida della piastra |
| Spessore | Della nervatura. Con il diametro dei rulli dà la distanza tra i loro centri |
| Raggio base 2 | Quello della seconda camma coniugata. Da qui si ricava la distanza tra i rulli, o l'angolo tra i bracci |
| Raggio rullo | 0 per una punta |
| Parte da | Punto della legge in cui si trova la camma nella posizione disegnata. Cambiarlo gira la camma; in una lineare sposta il profilo sulla piastra |
| Avanza verso | Per una lineare, il verso di moto della piastra in cui si legge la legge |
| Disassamento | Distanza della guida dal centro. Si cambia spostando il cedente di lato |

La **legge di alzata** è divisa in tratti che fanno 360° in tutto. In **Metodo** scegli se scriverla come [tabella dei tratti](#tabella-dei-tratti), che ha anche tratti costanti e raccordi, o a posizioni. Per ognuno si scrivono i gradi, l'alzata a fine tratto e la legge di moto. Un tratto che lascia uguale l'alzata è una sosta. A posizioni, allungando un tratto si accorcia il successivo.
L'alzata di una punteria è in mm. Per una **leva oscillante** la voce **Alzata in** sceglie tra gradi della leva e millimetri al rullo, misurati lungo l'arco che percorre.
Cambiando unità i valori si convertono e il profilo resta uguale; il pannello riporta l'alzata massima in tutte e due. Se poi cambi la lunghezza della leva restano fissi
i valori scritti: i gradi, oppure i millimetri.
I tratti si leggono nel verso del motore: se lo inverti, il profilo si specchia e la legge resta quella scritta.

In una **lineare** i tratti sono in mm di corsa della piastra e la loro somma è libera, con [tutti e due i metodi](#tabella-dei-tratti). L'alzata parte da zero e, finiti i tratti, resta all'ultimo valore.

Cambiando raggio base, rullo o legge le aste restano uguali e si sposta il cedente. Trascinando il cedente sul foglio cambia invece il raggio base, se non è bloccato.
Un cedente quotato nell'Editor si sposta intero e tiene le sue quote. Cambiando tipo il cedente resta dov'è. Trascinando la camma si sposta tutto insieme.

**Blocca il raggio base**, nel pannello e nel menu del tasto destro, tiene fermo quel valore a ogni modifica: si adatta la posizione del cedente, con le aste uguali. In una lineare vale per l'altezza base.

- Trascinando il cedente lungo la sua guida il rullo torna alla sua distanza dalla camma; di lato cambia solo il disassamento. Spostando il supporto della camma il cedente la segue.
- Trascinando il rullo di una leva cambia la lunghezza della leva, che si inclina quanto serve.
- Se il cedente non può arrivare a quel raggio la modifica non si fa, e un messaggio dice quale camma la ferma.
- Da bloccato il valore si legge soltanto: per cambiarlo togli il blocco. **Proponi il raggio base** in quel caso dice il valore senza applicarlo.
- Delle coniugate si blocca il raggio della prima camma: il **Raggio base 2** è già un valore scritto, e non cambia da solo.

### Percorso dell'asse del rullo

Sulla camma una linea a **tratto e punto** mostra la curva che il centro del rullo percorre rispetto alla camma, detta anche curva primitiva. È solidale alla camma: in Simula gira o trasla con lei, e il centro del rullo ci resta sempre sopra.

- Le camme a nervatura e le coniugate ne hanno due, una per rullo: il secondo rullo e la sua linea sono marroni, con due punti tra un tratto e l'altro. Con raggio rullo 0 coincide con il profilo e non si disegna.
- È anche il percorso del centro di una fresa con lo stesso diametro del rullo. Con una fresa diversa si parte dal profilo.
- Non è la traiettoria sul foglio: lì il centro del rullo va solo avanti e indietro, lungo la guida o l'arco della leva.
- Si nasconde da **Mostra**, con *Percorso dell'asse del rullo nelle camme*. Da nascosta non entra in SVG e DXF.

### Avvisi e spinta

Due avvisi non impediscono la simulazione:

- **Sottotaglio**: il rullo è troppo grande per la curva e il profilo vero non darebbe la legge scritta.
- **Angolo di pressione** oltre 30° per una punteria o 45° per una leva: la spinta è troppo di lato e il cedente può impuntarsi. Sono limiti di massima.

In entrambi i casi aiuta un raggio base più grande o un tratto più lungo.

Nel calcolo il cedente resta sempre a contatto. Con dei carichi, i Risultati riportano la **spinta** della camma: dove è negativa il cedente si staccherebbe, oppure,
nei tipi che lo trattengono, lavora il lato opposto (l'altro fianco della gola o l'altro rullo). Il gioco tra i due lati è zero. La molla si può
rappresentare con una forza costante sul cedente. I profili si esportano in scala 1:1 con il DXF; il bordo esterno di dischi e piastre serve solo al disegno e non viene esportato.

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
| Linea, Cerchio, Arco, Rettangolo, Poligono di costruzione | L, C, R, T, G | Geometrie di aiuto: servono a quotare e nel foglio non compaiono, se non fanno parte del [contorno](#contorno-di-unasta-fatta-nellapp) |
| Taglia | X | Toglie il tratto di linea, arco o cerchio su cui fai clic, fino agli incroci più vicini |

**Taglia** mostra in rosso il tratto prima di toglierlo.

- Quello che resta è legato alla geometria che lo ha tagliato: se la sposti, l'estremo la segue. I due pezzi di una linea restano sulla stessa retta, quelli di un arco sulla stessa circonferenza.
- Quote e vincoli che valgono ancora restano. Quelli che perdono senso, come la lunghezza di una linea accorciata, vanno via: accanto al tratto si legge quanti sono, e dopo il taglio quali. Annulla li riporta tutti.
- Un cerchio ha bisogno di almeno due incroci e diventa un arco. Una geometria senza incroci non si taglia: si toglie con Elimina.
- Le geometrie importate da DXF tagliano le altre ma non si tagliano. Nello scheletro si possono prima rendere quotabili.

- Fatta la quota, scrivi il valore e premi Invio. Doppio clic sul numero per cambiarlo, trascinamento per spostarlo. Tra due punti la quota può essere allineata, orizzontale o verticale.
- Per la lunghezza di una linea o un raggio: clic sull'elemento, poi clic nel vuoto.
- I **vincoli** si applicano agli elementi scelti con Maiusc + clic: orizzontale, verticale, parallele, perpendicolari, coincidenti, tangenti, uguali, punto medio, concentriche, simmetrici. Per la simmetria: due punti e una linea.
- **Il mouse funziona come sul foglio**, anche nello scheletro: trascinando dal vuoto si sceglie con un riquadro, con Maiusc si aggiunge alla selezione; Spazio e trascinamento, o tasto centrale, sposta la vista; la rotella fa lo zoom; il tasto destro apre il menu.
  Il riquadro prende le geometrie che contiene per intero. Gli estremi di linee, archi e asole seguono la loro figura e non si scelgono a parte.
- Con più geometrie scelte, trascinandone una si spostano tutte insieme; un clic senza trascinare sceglie solo quella. Se tra i loro punti ce n'è uno già fermo per quote e vincoli, o il primo punto dell'elemento, non si sposta niente e un messaggio dice quale.
  Canc elimina la selezione; i primi due punti dell'elemento restano, perché danno il riferimento.
- L'origine è nel primo punto dell'elemento, che resta fermo. Il **secondo punto** all'inizio è sull'asse X, ma si può trascinare ovunque e quotare in orizzontale e in verticale come gli altri. L'inclinazione si salva con l'elemento.
  - Orizzontale e verticale si intendono rispetto agli assi dell'Editor, non al foglio. Inclinare l'elemento nell'Editor non lo gira sul foglio.
  - Finché le quote non si riferiscono agli assi, l'inclinazione non conta tra quelle mancanti: a un'asta semplice basta la lunghezza.
  - Se invece quoti altri punti in orizzontale o in verticale, serve anche l'inclinazione della base: scegli i primi due punti e metti **Orizzontale**, oppure quotali.
  - Trascinando il secondo punto, i punti senza quote restano dove sono e la forma cambia.
  - Nei progetti fino alla versione 0.22 il secondo punto stava sempre sull'asse X. Dove le quote lo richiedono compare il vincolo Orizzontale tra i primi due punti: toglilo per inclinarli.
- In alto si legge quante quote mancano. I punti cerchiati in blu si possono ancora muovere. Una quota già determinata dalle altre viene rifiutata, con il suo valore.

**Fine, torna al foglio** riporta l'elemento nel meccanismo, anche se mancano quote. **Annulla** scarta le modifiche.
Le geometrie di costruzione possono restare libere: contano solo i punti e le asole dell'elemento.

### Parti da DXF: il contorno di un elemento

Un elemento può avere il **contorno** di una parte disegnata nel CAD. Fori e asole si mettono a mano: niente viene riconosciuto.

- **Parte nuova**: **Parte da DXF…**, sotto gli elementi della sezione Disegna. Dopo la finestra di importazione si apre l'Editor con il Foro già scelto. I primi due fori danno il riferimento, e il primo è l'origine. Poi aggiungi altri fori e asole, elimini le geometrie che non servono e con **Fine, torna al foglio** la parte arriva accanto al disegno.
- **Elemento che c'è già**: aprilo nell'Editor e premi **Importa DXF…**. Con **Allinea…** porti due punti del disegno sui suoi fori. Il disegno non viene mai scalato: se le misure non tornano un avviso dice di quanto.
- Fori e asole si agganciano a centri, estremi, punti medi e incroci del contorno. Anche trascinando un foro.
- Il contorno può avere al massimo 3.000 geometrie.

Sul foglio e in Simula il contorno si muove con l'elemento. Le geometrie che si chiudono diventano il pieno della parte, con i vuoti dei fori; le altre restano linee.
L'elemento si sceglie facendo clic nel pieno. **Mostra → Contorni delle parti** torna alla vista schematica. Il DXF porta il contorno sul layer CONTORNI, anche con la vista schematica.

Un elemento con il contorno è **rigido**: si sposta e ruota, ma sul foglio non si allunga, altrimenti i fori non cadrebbero più al loro posto. La forma si cambia nell'Editor, dove si possono spostare i fori e il contorno resta fermo.
Eliminando tutto il contorno l'elemento torna com'era.

### Contorno di un'asta fatta nell'app

Nel pannello dell'elemento c'è la sezione **Contorno**. Senza contorno tutto funziona e si disegna come sempre.

- **Automatico**: scrivi la **Larghezza**. L'elemento si disegna in misura, con le estremità tonde attorno ai punti; con tre o più punti il contorno gira attorno a quelli esterni. Segue la lunghezza: l'elemento si allunga e si quota come prima. Con 0 torna la vista schematica.
- **Disegnato**: nell'Editor traccia linee, archi e cerchi, quotali come le altre geometrie di costruzione, poi sceglili e spunta **Fa parte del contorno** (anche dal tasto destro). Da tratteggiati diventano pieni, e il pannello dice se il contorno è chiuso. Un giro dentro un altro è un vuoto. I bordi non devono incrociarsi: due figure sovrapposte non si uniscono da sole, ma con **Taglia** togli i tratti interni.
- Un contorno disegnato si comporta come quello da DXF: l'elemento diventa rigido sul foglio e la larghezza automatica non conta. Si possono anche unire geometrie importate e disegnate.

Con un contorno chiuso, di qualsiasi tipo, compaiono **Spessore**, **Materiale** e **Densità**: la massa si calcola da sola (vedi [Carichi e forze](#carichi-e-forze)).

- Nel pannello le misure determinate da quote e vincoli si leggono soltanto.
- Un elemento vincolato si può eliminare intero. Punti e asole quotati si tolgono dall'Editor; se è vincolato del tutto, lì si aggiungono anche quelli nuovi.
- Le altre aste restano uguali. Se con la nuova forma il meccanismo non si chiude, si adattano quelle che le loro quote lasciano libere, e un avviso dice quali.
- Una cerniera a telaio si tiene ferma sul foglio con il vincolo **Fisso**, dal suo pannello.
- Nei progetti salvati con le versioni precedenti gli elementi bloccati ricevono all'apertura le quote che mancano. Se le quote di un elemento non bloccato erano rimaste indietro, vale il disegno.

## Angoli e distanze tra elementi

Con Maiusc + clic scegli due aste: il pannello mostra l'**angolo** tra loro. Scegli due punti: mostra la **distanza**. Scrivendo il valore il meccanismo si porta in quella
posizione e le aste restano uguali. Tra due cerniere a telaio si sposta la seconda.

## Motori, cilindri e attuatori

Un motore può girare in continuo, andare avanti e indietro oppure seguire una tabella di posizioni. Un cilindro va sempre avanti e indietro. Il movimento alternato ha
cinque tempi: attesa, andata, sosta, ritorno, sosta finale. La legge di moto dice come cambia la velocità durante la corsa:

| Legge | Uso |
|---|---|
| Cicloidale | Parte e arriva senza strappi |
| Polinomiale 3-4-5 | Come la cicloidale, con velocità e accelerazione massime un po' più basse |
| Armonica | Accelerazione più bassa della cicloidale, ma presente già alla partenza |
| Trapezia | Un terzo del tempo per accelerare, un terzo a velocità costante, un terzo per frenare |
| Trapezia modificata | Parte e arriva senza scatti, con l'accelerazione massima più bassa tra le leggi dolci. Riduce le forze d'inerzia |
| Seno modificato | Parte e arriva senza scatti, con velocità e coppia d'inerzia massime più basse della cicloidale. Adatta a tavole rotanti e masse grandi |
| Velocità costante | Velocità piana, con raccordi alle estremità. Senza raccordi parte e si ferma di colpo. Vedi [Tratti a velocità costante](#tratti-a-velocità-costante) |

Per mettere in sequenza più cilindri si usano le attese, con cicli della stessa durata. L'esempio «Cilindri in sequenza» fa A+ B+ B− A−, e il
grafico «Corsa cilindri e attuatori» mostra le fasi.

### Bloccare le misure di un cilindro

Nel pannello di un cilindro, o di un attuatore tra due punti, **lunghezza** e **corsa** hanno un lucchetto. Serve quando il cilindro è già scelto a catalogo e si cerca dove montarlo.
**Blocca tutte le misure**, nel pannello o con il tasto destro, chiude i lucchetti insieme. Un dato bloccato si legge soltanto, e sul foglio il cilindro con la lunghezza bloccata mostra un lucchetto.

- Con la **lunghezza** bloccata il cilindro resta lungo uguale mentre disegni. Se trascini un attacco, l'altro lo segue quando regge solo il cilindro, di solito il supporto; se trascini il supporto, il cilindro gira.
- Se nessun attacco può seguire, perché è **Fisso**, scorre su una guida o porta altri elementi, il cilindro si comporta come un'asta quotata: si adattano le aste collegate, se non sono quotate. Se non basta la modifica non si fa, e un messaggio lo dice.
- Con la lunghezza bloccata, **Disegnato con** porta lo stesso cilindro dall'altra parte della corsa: la lunghezza cresce o cala della corsa e il meccanismo si sposta con lui.
- La **corsa** bloccata non cambia nemmeno con **Fissa**: se il movimento voluto ne chiede un'altra, un messaggio dice quale.
- Per un attuatore la corsa da bloccare è la **Corsa utile**, tra i limiti dell'asse, quando è scritta. Vale anche per l'attuatore su guida, che non ha una lunghezza. La tabella del movimento resta libera: se supera la corsa utile compare un avviso.
- In Simula il cilindro si allunga e si accorcia come sempre: la lunghezza bloccata è quella della posizione disegnata.

### Supporti, guide e corsoi

Un elemento poggia sul telaio in due modi, e la catena è la stessa per tutti e due:

| Moto | Chi sostiene | Chi si muove | Chi porta il moto |
|---|---|---|---|
| Rotazione | **supporto** | **albero**, con gli elementi calettati | motore, sull'albero |
| Traslazione | **guida** | **corsoio**, con gli elementi collegati | attuatore lineare, sul corsoio |

- Supporti e guide nascono da soli mentre disegni, oppure si mettono nel vuoto con **Supporto a telaio** (T) e **Corsoio su guida** (G). Restano sul foglio anche se elimini quello che portano.
- Il supporto ha il nome del suo punto: nel pannello si legge «Supporto A», e sotto c'è un elenco per ogni albero che porta, con motore, elementi calettati e ruote. Accanto al nome dell'albero c'è scritto se è **folle** o con moto. Se gli alberi sono più di uno, i campi del motore sono nel pannello di ognuno. Un corsoio su guida fissa è «Corsoio C». Nei Risultati la reazione sul telaio è scritta accanto al supporto.
- Un supporto o un corsoio vuoto non entra nel calcolo. Si elimina con Canc.
- Una cerniera **mobile** tra due aste è un collegamento, non un sostegno: resta un punto. Lo stesso vale per un corsoio lungo un'asta e per un perno in un'asola, che si muovono con l'asta.
- Su un corsoio l'asta è incernierata. Fissarla rigida, come su un albero, per ora non si può: lo si ottiene con due corsoi sulla stessa guida.

### Chi si collega con chi

Un collegamento non ammesso si rifiuta con un messaggio che dice che cosa hai scelto e dove va l'elemento.

| Elemento | Si collega a | Limite | Non si collega a |
|---|---|---|---|
| Supporto | telaio | uno per centro | |
| Albero | supporto | un supporto; sullo stesso supporto più alberi | cerniere mobili, corsoi |
| Motore | albero | uno per albero | cerniere mobili, corsoi |
| Asta che gira sul telaio | albero, con moto o folle | un albero solo, angolo bloccato | due alberi insieme |
| Camma a disco | albero | un albero solo, angolo bloccato | cerniere mobili |
| Camma lineare | corsoio a guida fissa | | supporti, cerniere mobili |
| Puleggia, ruota dentata | albero o supporto che c'è già | un albero solo | cerniere mobili, posti vuoti |
| Trasmissione, ingranaggi | alberi su supporti diversi | niente anelli chiusi | due alberi dello stesso supporto |
| Cerniera mobile | due o più aste | nessun motore | |
| Attuatore lineare su guida | corsoio a guida fissa | uno per corsoio | supporti, cerniere mobili |
| Cilindro | due punti, fissi o mobili | uno per coppia di punti | |

### Alberi

Ogni asta o camma che gira attorno a **un** supporto sta su un **albero** con un nome: AL1, AL2 e così via. Gli elementi sullo stesso albero sono
**calettati**: girano insieme e tengono l'angolo che hanno sul foglio, anche senza motore.
Un albero è **folle** quando non lo muove né un motore né una trasmissione: gira per conto suo, o lo muove il resto del meccanismo. Un supporto porta quanti alberi servono.
Il nome compare sul foglio dove l'albero ha moto, porta una camma o più elementi, o è vuoto. Se il supporto porta più alberi si vedono i nomi di tutti; un'asta folle da sola non lo mostra.

L'albero ha un **pannello** suo: nome, catena del moto, supporto, elementi, ruote e motore. Si apre dall'elenco senza niente di selezionato, dal supporto, o con il tasto destro.
Può stare sul foglio anche **vuoto**, con il suo motore e le sue ruote: un'asta o una camma disegnata dal suo supporto si caletta lì da sola. Il motore di un albero vuoto non entra nel calcolo e un avviso lo dice,
a meno che una trasmissione non porti il moto ad altri elementi. La trasmissione passa anche da un albero intermedio senza elementi. **Aggiungi un altro albero**, nel pannello del supporto, ne mette uno vuoto che resta finché non lo elimini.

| Per dire che | Si usa |
|---|---|
| più elementi girano insieme sullo stesso centro | lo stesso **albero** |
| alberi diversi sono collegati, ognuno con la sua velocità | una [**trasmissione flessibile**](#trasmissione-flessibile) o degli [**ingranaggi**](#ingranaggi) |
| alberi diversi hanno lo stesso comando, senza un collegamento meccanico | un motore che ne [**segue**](#motori-che-ne-seguono-un-altro) un altro |

- **Calettato su**, nel pannello di un'asta o di una camma, elenca gli alberi con lo stesso centro. **Niente: rendi folle** stacca l'elemento e gli dà un albero suo, senza motore.
- **Un solo albero** compare scegliendo il supporto, o più elementi con lo stesso centro: quello che scegli resta, gli altri si calettano lì. Le cerniere sovrapposte diventano una sola, e se una era **Fisso** lo resta.
- **Nome dell'albero** cambia il nome per tutti. Un nome già usato non si accetta: scriverlo non caletta niente.
- Una **camma** disegnata da un supporto va sul suo albero, calettata con quello che c'è già. Se gli alberi sono più di uno scegli quale, o **Un albero nuovo**. Più camme sullo stesso albero possono essere un corpo solo. Nei file fino alla 0.30.0 anche una camma e la sua asta possono esserlo: girano sempre insieme, e il pannello lo dice.
- L'**angolo tra elementi calettati è bloccato**. Trascinando la punta di uno gira tutto l'albero, e cambia lunghezza solo quello che trascini; lo stesso con le frecce, scrivendo X e Y o spostando il supporto.
  Per cambiarlo scrivi l'**Angolo** nel pannello dell'albero, misurato dal primo elemento: si sposta solo quell'elemento, con ciò che muove, se il meccanismo lo permette. Vale anche selezionandone due.
- Anche una **camma** gira con il suo albero: la fase avanza dello stesso angolo, e il cedente si porta alla nuova alzata senza cambiare il raggio base. Spostando il supporto, invece, il cedente resta dov'è e cambia il raggio base, se non è [bloccato](#misure).
  Una camma ricavata da un movimento voluto resta legata alla posizione disegnata, e le camme lineari non stanno su un albero.

Un albero ha **un centro solo**: elementi con cerniere in posizioni diverse non si calettano. Ha anche **al massimo un motore**: se ne incontrano due resta quello dell'albero scelto, e un messaggio
dice quale va via. Un motore ricavato da un movimento voluto non si toglie così: prima fissalo come legge propria. Il motore si mette e si toglie da uno qualsiasi degli elementi;
se elimini gli elementi il motore resta sull'albero. Per toglierlo usa il suo pannello o elimina l'albero vuoto.

- Un'asta con due cerniere a telaio è ferma e non ha un albero.
- **Duplica** crea un albero nuovo: gli elementi copiati insieme restano calettati tra loro.
- Nei file fino alla 0.28, se lo stesso nome sta su centri diversi resta a quello con più elementi. Nei progetti senza alberi gli elementi restano folli.

### Motori che ne seguono un altro

Ogni motore ha un **nome** suo, M1, M2 e così via, e sta su un albero solo. Un motore può **seguirne** un altro, anche su un asse diverso o in un meccanismo separato: ha lo stesso comando, ma resta un motore a parte,
con la **sua coppia** e la sua potenza. È quello che succede con due motori sincronizzati. Per muovere più alberi con un motore solo serve invece una [trasmissione](#trasmissione-flessibile) o servono [ingranaggi](#ingranaggi).

- **Comando**, nel pannello del motore, dice chi segue: *Suo* oppure *Segue M1*. Tornando a *Suo* il motore tiene il comando che aveva.
- **Un solo comando**: compare se non c'è niente di selezionato e se selezioni elementi con motori diversi. L'elenco riporta il comando di ogni motore: quello che scegli resta, gli altri lo seguono.
- Moto, velocità, verso e tabella delle posizioni si cambiano da uno qualsiasi e valgono per tutti.
- **Gira al contrario di M1** inverte solo quel motore, a parità di giri.
- **Nome del motore**: un nome già usato non si accetta, perché scriverlo non collega niente. Vale per tutti gli elementi.

Quando un motore ne segue un altro, posizione disegnata, fase e legge di ogni camma restano uguali. Se una camma cambia verso il suo profilo si specchia, come quando inverti il motore, e un messaggio lo dice.
Ogni motore conta come un azionamento: tre alberi separati con tre motori che si seguono sono 3 gradi di libertà. Se uno dei meccanismi si blocca si fermano tutti.

- Eliminando il motore seguito, il primo che lo seguiva ne prende il posto.
- **Duplica** dà alla copia motori suoi, che seguono quelli di partenza. Un meccanismo aggiunto da Pronti ne ha di indipendenti.
- Specchiando solo una parte dei motori collegati, quella parte gira al contrario.
- Un motore ricavato da un **movimento voluto** non segue e non si fa seguire: prima fissalo come legge propria.
- Nei file fino alla 0.28 i motori con lo stesso nome erano **uno solo** e le coppie si sommavano. Ora il primo tiene il nome, gli altri ne ricevono uno e lo seguono: il movimento è lo stesso, le coppie si leggono separate.

### Trasmissione flessibile

Collega due o più alberi con una cinghia o una catena: il tipo non si sceglie, contano solo i diametri. Un motore solo muove così più camme e cinematismi, ognuno alla sua velocità. Il moto può arrivare anche dal resto del meccanismo, per esempio da un bilanciere.

1. Con lo strumento **Trasmissione flessibile** (B) fai clic sul supporto che muove, poi su quello mosso, o su un elemento che ci gira attorno. La puleggia sta su quell'**albero** e fa girare tutto quello che vi è calettato. Se il supporto è vuoto nasce lì il suo albero. Una puleggia non porta con sé un supporto: se manca, mettilo prima con **Supporto a telaio** (T).
2. Scrivi i **diametri** nel pannello: da 40 a 80 mm il secondo albero gira a metà velocità. Per una catena vale il diametro primitivo.
3. **Aggiungi un centro** mette nella stessa trasmissione un altro albero, con un clic sul suo supporto.

Pulegge e cinghia sono disegnate in scala. Il pannello dà la lunghezza della cinghia e, per ogni centro, velocità, giri per ogni giro della motrice e angolo di avvolgimento.

- **Montata su**: nel pannello, per ogni ruota, elenca tutti gli alberi del disegno e i supporti senza alberi. Scegliendone uno la ruota ci passa e l'albero scelto resta dov'è; il supporto di prima resta sul foglio con il suo albero. Mancano i supporti che la trasmissione usa già. Se un motore va via, il programma lo dice prima. Con delle quote tra i centri che il nuovo posto non rispetta la modifica è rifiutata.
- **Cinghia**: *Dentro* è il lato normale, e l'albero gira nello stesso verso; *Fuori* vuol dire che la cinghia preme dall'esterno, e l'albero gira al contrario. Con due soli centri *Fuori* dà la cinghia incrociata.
- **Rullo folle, o tenditore**: una puleggia su un supporto vuoto riceve un **albero folle** suo, che la trasmissione non muove. Cambia il percorso, non i rapporti né la durata del ciclo. Se da lì disegni un'asta o una camma, metti un motore o parte un'altra trasmissione, il rullo gira con l'albero. *Un albero folle suo*, alla voce Montata su, rende folle una puleggia. Per eliminarlo togli il centro dalla trasmissione.
- **Da dove arriva il moto**: da un motore, oppure da un albero che il meccanismo fa già muovere, come un bilanciere o una leva spinta da un cilindro. Lì non serve un motore: se l'albero mosso ne aveva uno va via, e un messaggio lo dice. La catena del moto comincia allora con «Meccanismo».
- **Movimento voluto**: si può chiedere a un albero condotto e ricavare il motore che sta a monte, o il cilindro che lo muove.
- **Motrice**: con un motore, è il centro da cui arriva il moto. Cambiandola il motore si sposta su quell'albero e tutte le velocità restano uguali. Se quel motore ne seguiva un altro, o era seguito, il legame si scioglie e un messaggio lo dice.
- **Un motore solo**: un albero trascinato non ne ha uno suo. Se lo aveva, un messaggio dice quale va via. Il suo pannello rimanda alla trasmissione.
- **Più stadi**: un albero trascinato può muoverne altri con una seconda trasmissione, e i rapporti si moltiplicano. Un anello chiuso tra alberi già collegati non si può fare.
- **Moto a posizioni e avanti e indietro**: angoli e corse si moltiplicano per il rapporto.
- Eliminando la trasmissione, o togliendone un centro, supporti e alberi restano sul foglio, anche vuoti. Ogni albero con degli elementi tiene la sua velocità, con un motore suo. Se il moto arrivava dal meccanismo, o da un motore che segue un movimento voluto, gli alberi condotti restano senza moto.
- In Disegna ogni albero si orienta da solo: girare un elemento a mano non gira quelli collegati. Il rapporto vale dalla posizione disegnata in poi.

**Editor.** Un doppio clic sulla cinghia, o **Apri Editor**, mostra i centri con il meccanismo in trasparenza. Si trascinano e si quotano come i punti di un elemento; gli assi sono quelli del foglio e l'origine è il primo centro.
Lo strumento **Centro** (F) aggiunge una puleggia, solo su un supporto che c'è già. Con *Fine* le cerniere vanno al loro posto e quello che c'è montato le segue senza cambiare misura:
se il meccanismo non si chiude la modifica viene rifiutata, con il motivo. Le quote valgono anche sul foglio.

**Avvisi.** Un errore segnala pulegge che si toccano, una cinghia che non può passare o che non tocca una puleggia, una trasmissione che non ha niente che la muova, e un meccanismo che si blocca perché la trasmissione collega alberi che si muovono già in un altro modo. Un avviso compare quando i rapporti allungano molto il ciclo:
con 17 e 43 mm servono 43 giri del motore perché tutto torni alla partenza, e il calcolo è meno fitto. Meglio diametri con un rapporto semplice, se il progetto lo permette.

- I centri sono sempre supporti a telaio: una puleggia o una ruota su una cerniera che si muove, come in un rotismo epicicloidale, non si può fare.
- Non sono calcolati lo slittamento, il tiro della cinghia sui perni, la sua inerzia e quella delle pulegge, né la resistenza.
- **Duplica** copia la trasmissione se copi tutti i suoi centri. Altrimenti gli alberi copiati tengono un motore con la velocità che avevano.

### Ingranaggi

Collegano due o più alberi con ruote dentate. Motrice, ruote folli, stadi in cascata e moto a posizioni funzionano come nella [trasmissione flessibile](#trasmissione-flessibile), e le due si possono combinare. Cambia l'**interasse**: lo fissano modulo e denti.

1. Con lo strumento **Ingranaggi** (I) fai clic sul supporto della ruota che muove, poi su quello della ruota mossa. Come le pulegge, le ruote si montano su alberi e supporti che ci sono già.
2. Scrivi **modulo** e **denti** nel riquadro: con 20 e 40 denti il secondo albero gira a metà velocità. Il riquadro dice l'interasse che ne risulta e quale supporto si sposta, e di quanto, prima di premere **Crea**. Esc rinuncia. I valori proposti sono 25 denti e il modulo degli ultimi ingranaggi, o 2 mm: non dipendono da dove sono i supporti.
3. **Aggiungi una ruota** ne mette un'altra in fondo al treno, su un supporto che c'è già, e ne chiede i denti: ogni ruota ingrana con la successiva. Per muovere due alberi dalla stessa ruota crea altri ingranaggi che partono dal suo centro.

**Chi si sposta.** Sono i supporti ad andare all'interasse delle ruote, mai i denti o il modulo ad adattarsi ai supporti. Cambiando modulo o denti le ruote si allontanano o si avvicinano, e il pannello dice prima quali. Resta ferma la motrice; una ruota folle si sposta per prima, così gli alberi restano al loro posto se è possibile.
Le altre ruote si muovono nella direzione che avevano, con quello che c'è montato e con gli stadi successivi, senza cambiare misure. Un centro con il vincolo **Fisso** non si muove mai: se sono ferme tutte e due le ruote, la modifica è rifiutata e un messaggio dice quale interasse serve. Con **Cambia modulo e denti insieme** si può avere un altro rapporto lasciando lo stesso interasse.
Con **Montata su** resta ferma la ruota spostata, sull'albero scelto, e vanno a contatto le vicine: un riquadro dice prima di quanto.
Se il meccanismo non si chiude, o una quota non lo permette, non cambia niente.

- **Verso**: due ruote esterne girano al contrario. Una ruota folle in mezzo rimette lo stesso verso e non cambia il rapporto.
- **Dentatura interna (corona)**: la ruota vicina ci gira dentro, nello stesso verso. Scegliendola i denti restano quelli scritti e cambia l'interasse. La corona deve avere più denti dell'altra, altrimenti la modifica è rifiutata, e due corone non ingranano tra loro.
- **Sul foglio** una ruota trascinata gira attorno a quella vicina, restando a contatto. Se ne ha due vicine sta ferma: trascina una di quelle in fondo, o tutte insieme.
- **Editor**: come per la cinghia. Lo strumento **Ruota** (F) aggiunge in fondo una ruota da 25 denti, su un supporto che c'è già; dell'interasse resta da quotare solo la direzione. Si tolgono solo le ruote in fondo.
- Se elimini il centro di una ruota in mezzo il treno si interrompe: resta il tratto più lungo, se ha almeno due ruote.
- I denti sul foglio e nell'SVG sono schematici, senza il profilo a evolvente: servono a riconoscere le ruote e a vederle girare. Quelli veri sono nel [DXF](#denti-nel-dxf). La circonferenza a tratto e punto è la primitiva.
- Un errore segnala due ruote dello stesso treno che si toccano senza ingranare. Tra ingranaggi diversi non si controlla, perché possono stare su piani diversi.
- Non sono calcolati gioco, rendimento, inerzia delle ruote, spinta dei denti sui perni e resistenza, né le interferenze tra i denti. Sotto 17 denti il pannello ricorda il sottotaglio. Epicicloidali e ruote su bracci mobili non si possono fare.

#### Denti nel DXF

**Esporta disegno DXF** mette sul layer `INGRANAGGI` un contorno chiuso per ogni ruota, pronto da portare in un CAD o al taglio. Il profilo è a evolvente, normale: angolo di pressione 20°, testa di un modulo, piede di 1,25 moduli. Per tagliare solo le ruote tieni quel layer.

- Le ruote sono nella posizione mostrata e girate in modo da ingranare. Il cerchio sul layer `TRASMISSIONI` è il diametro primitivo.
- **Non c'è gioco**: all'interasse esatto i fianchi si toccano da tutte e due le parti. Prima di tagliare riduci lo spessore dei denti nel CAD, o allarga un po' l'interasse. Quanto dipende da modulo, materiale e precisione del taglio.
- Sotto 17 denti il piede è scavato dal sottotaglio, come in una ruota tagliata con una dentiera. Con pochissimi denti su tutte e due le ruote, per esempio 6 e 6, il contatto si interrompe tra un dente e il successivo.
- Una corona ha i denti un po' più corti, quando quelli interi toccherebbero il piede del pignone. Tieni almeno una decina di denti in più del pignone: con meno le teste possono toccarsi, e l'app non lo controlla.
- Foro, mozzo e bordo esterno della corona non ci sono: aggiungili tu.

### Attuatore lineare

È un asse elettrico: a differenza del cilindro pneumatico va in qualsiasi posizione e segue qualsiasi curva. Ha due montaggi:

- **su guida**: un carrello che muove un corsoio a guida fissa. Si comanda dal pannello del corsoio;
- **tra due punti**: un elettrocilindro. La sigla è A, come per l'attuatore su guida. Dal pannello di un cilindro si passa da «Cilindro pneumatico» ad «Attuatore lineare» e viceversa: il ciclo diventa una tabella.
  Tornando al cilindro valgono di nuovo la corsa e i tempi che aveva.

Tra due punti, cilindro o attuatore, almeno un attacco deve potersi muovere: con tutti e due a telaio un errore lo dice. Se l'altro capo non spinge ancora niente, mettilo su un **corsoio a guida fissa**: «Mobile» da solo lo lascia senza guida.

Il moto si scrive con uno dei [metodi per la legge di moto](#metodi-per-la-legge-di-moto). In quello a posizioni ogni riga è un tratto: quanto dura, a che posizione arriva e con quale legge. Le posizioni si misurano da quella disegnata,
che è la partenza. Una riga che non cambia posizione è una sosta. L'ultima posizione deve essere 0, perché il ciclo si ripeta; per una rotazione vanno bene anche i giri interi.

I **limiti dell'asse** sono facoltativi: corsa utile, velocità, accelerazione e spinta. Se il movimento li supera un avviso dice quale, di quanto e quando.
La spinta si controlla solo se ci sono dei carichi.

### Attuatore a vite

In **Tipo di attuatore**, nel pannello di un attuatore lineare dei due montaggi, scegli **A vite con sfere** o **A vite trapezia**: un motore fa girare la vite e la chiocciola, che non gira, porta il carrello. Poi scegli la **Vite** da un elenco di taglie, o **Altre misure** per scrivere diametro, passo e, se è trapezia, numero di principi.
Una **vite senza fine** in senso stretto muove una ruota e non un carrello: qui c'è come riduttore. Con **Generico** contano solo il moto e i limiti dell'asse.

Sotto si legge quanto avanza a ogni giro, a quanti giri arriva il motore e con quale coppia. Servono masse e forze nei **Carichi**: senza, la coppia è solo quella per far girare la vite. Se qualcosa non basta, un avviso dice che cosa e, quando c'è, propone la taglia più piccola che va bene.

| Dati ricavati | Significato |
|---|---|
| Coppia di punta, efficace, da fermo | La più alta del ciclo, quella che scalda il motore e quella per reggere il carico nelle soste. Comprendono i rendimenti |
| Senza coppia | Se a motore spento il carico può far girare la vite. In verticale allora serve un freno |
| Giri ammessi | Il più basso tra l'80% della velocità critica e il limite della chiocciola a sfere |
| Spinta ammessa | La più bassa tra metà del carico di punta, quella che regge il nocciolo e il carico dinamico |
| Durata della chiocciola | Ore di lavoro, per le viti a sfere. Sotto 10000 c'è un avviso |
| Pressione sui filetti, pressione per velocità | Per le trapezie, con i limiti di una chiocciola in bronzo |

**Altri dati** raccoglie supporti, distanza tra i supporti, nocciolo, verso dell'elica, rendimento o attrito, carico dinamico o lunghezza della chiocciola, coppia a vuoto, riduttore e dati del motore. In grigio ci sono i valori ricavati o tipici: scrivi quelli del catalogo quando li hai. I limiti del motore vuoti non si controllano.

- Le taglie a sfere hanno nocciolo e carico dinamico del catalogo NTN-SNR, viti rullate e chiocciole SC. Le trapezie sono quelle ISO a un principio.
- In Simula giri, coppia e potenza sono tra i risultati, e la coppia è nel grafico **Coppia motori**. Nella tabella dei tratti si leggono i giri del motore di ogni tratto.
- Non sono calcolati il rapporto d'inerzia tra carico e motore, l'inerzia del riduttore, il riscaldamento e la curva di coppia del motore. La scelta finale va confermata sul catalogo del fornitore.

## Metodi per la legge di moto

La legge di un motore, di un attuatore o di un movimento voluto si può scrivere in modi diversi. Si sceglie in **Moto** per un motore e in **Metodo** per gli altri. Una camma, anche lineare, e una [traiettoria](#traiettoria-a-tabella) hanno la tabella dei tratti e il metodo a posizioni.

| Metodo | Quando serve | Che cosa si scrive |
|---|---|---|
| Tabella dei tratti | Quasi sempre: soste, tratti costanti e raccordi in un solo elenco, con il ciclo che si chiude da solo | Legge, velocità, durata e arrivo di ogni tratto. Quello che manca si ricava |
| A posizioni | Contano i punti da raggiungere e i tempi | Tempo, posizione e legge di ogni tratto |
| Profilo di velocità | Contano le velocità di lavoro | Tratti a velocità costante, rampe e raccordi |
| Posizionamento | Contano i limiti del motore, o dell'asse | Arrivi, soste, velocità e accelerazione massime |

Passando alla tabella dei tratti il moto resta quello di prima; se non si può scrivere uguale, un messaggio lo dice e non cambia niente. Passando a un profilo o a un posizionamento si parte da una legge proposta. Tornando a posizioni restano tempi, posizioni e velocità a fine tratto; dove c'era una rampa il moto cambia un po'. Annulla riporta la legge di prima.

### Tabella dei tratti

Si apre nella finestra **Tratti**, accanto al grafico: nel pannello a destra restano la legge in piccolo e **Apri la tabella…**. Se scegli un altro elemento scritto così, la tabella lo segue. Ogni riga è un tratto, e si vedono tutti.

| Legge | Che cos'è | Si scrive | Si ricava |
|---|---|---|---|
| Sosta | Sta fermo | Durata | |
| Costante | Velocità costante | Due tra velocità, durata e arrivo | Il terzo |
| Una legge di moto tra due velocità | Raccordo | Durata | Velocità agli estremi, prese dai tratti accanto, e arrivo |
| Una legge di moto tra due soste | Movimento | Durata e arrivo | Velocità massima |

- **Il ciclo si chiude da solo.** L'ultimo tratto che si muove arriva alla fine del ciclo, e il tratto costante che precede un arrivo fisso si adatta: se hai scritto la velocità cambia la durata, se hai scritto la durata cambia la velocità. Se per l'ultimo tratto scrivi un altro arrivo, nasce il ritorno.
- I valori **tratteggiati** sono ricavati: scrivine uno per imporlo, vuota il campo per lasciarlo ricavare di nuovo. Dopo una modifica i valori che si sono adattati sono colorati e nel grafico resta tratteggiata la curva di prima.
- **Aggiungi tratto** ne mette uno dopo quello scelto: dopo una sosta un movimento, dopo un movimento una sosta, e un tratto costante si divide in due. Il tipo si sceglie poi nella colonna Legge. Dove la velocità salterebbe nasce un raccordo breve.
- **Copia…** ripete uno o più tratti, uguali o al contrario, e prima dice che cosa succederà. Si copiano movimenti interi, da fermo a fermo. La copia è indipendente: se cambi l'originale va rifatta.
- Tra due leggi di moto vicine c'è la **velocità di passaggio**: 0 si ferma, vuota si ricava.
- Se arrivo, durata e velocità di un raccordo non vanno d'accordo la riga lo dice, e **Correggi** lascia ricavare l'arrivo.
- Con una **Corsa utile** dell'asse l'arrivo si può scrivere in percentuale, per esempio 50%.
- **Dati ricavati** mostra durata, strada, velocità e accelerazioni del tratto scelto, o di quello sotto il puntatore, e del ciclo. Per una camma anche angolo di pressione e raggio minimo del profilo.
- Invio conferma e passa alla riga sotto, Tab al campo accanto. Un avviso dice in quali tratti l'accelerazione salta.

In **Impostazioni**, in fondo alla tabella:

| Voce | Effetto |
|---|---|
| Riferimento | Secondi, oppure **360° della camma** se ce n'è una che gira a velocità costante. Il ciclo dura allora un suo giro, e cambiando i giri del motore tutto resta in fase |
| Tempi scritti come | Durata di ogni tratto, oppure istante in cui finisce. Con l'istante gli altri restano fermi e si adatta il tratto dopo |
| Tratti scritti come | Per una camma lineare: il punto della piastra in cui finisce ogni tratto, oppure la sua lunghezza |
| Posizioni scritte come | Arrivo, oppure spazio percorso nel tratto |
| Corsa del ciclo | Per un motore: 0, o giri interi |
| Le leggi durano quanto serve per stare a un'accelerazione | Raccordi e movimenti prendono la durata da un'accelerazione. Non c'è per le camme, perché il profilo cambierebbe con i giri |
| Svuota e riparti da zero | Lascia una sosta sola |

La tabella di una **camma** che gira è sempre in gradi: tempi, velocità e accelerazioni si ricavano dal suo motore. Il giro resta di 360° e l'ultimo tratto prende i gradi che restano.

La tabella di una **camma lineare** è in mm di corsa della piastra, e non si richiude:

- La **pendenza** è di quanto sale il cedente per ogni mm di piastra: mm/mm, o °/mm per una leva con l'alzata in gradi. Prende il posto della velocità.
- L'alzata parte da zero. L'ultima è libera: scrivendola non nasce un ritorno, e oltre l'ultimo tratto resta quella.
- La lunghezza è libera. Se la piastra in un ciclo non percorre tutta la legge, una riga dice da dove a dove arriva.
- Si parte e si finisce con pendenza zero: se il primo o l'ultimo tratto è costante, l'app aggiunge un raccordo.
- I tempi non ci sono, perché dipendono da come si muove la piastra: si leggono nei Risultati.

Nel grafico si trascinano il nodo alla fine di un tratto, di lato, e un tratto costante nella riga Velocità, in su o in giù. Il doppio clic divide un tratto, **Canc** lo toglie.

### Profilo di velocità

La velocità a fine tratto è sempre quella con cui parte il successivo, anche dall'ultimo al primo.

| Tratto | Si scrive | Si ricava |
|---|---|---|
| Velocità costante | Velocità con il segno, e durata oppure spazio. Con velocità 0 è una sosta | L'altro dei due |
| Rampa | Accelerazione, senza segno, oppure durata | L'altra delle due, per arrivare alla velocità del prossimo tratto costante |
| Raccordo | Durata e legge di moto | Velocità e accelerazione ai suoi estremi |

- Tra due tratti costanti di velocità diversa ci vuole un raccordo, oppure una rampa con al massimo un raccordo prima e uno dopo.
- Tra due tratti costanti il raccordo regola la **velocità**. Accanto a una rampa regola l'**accelerazione**, che passa da zero a quella della rampa: senza, c'è uno scatto di accelerazione.
- Un raccordo accanto a una rampa le toglie metà della sua durata. Se non resta spazio la modifica non si fa, e si legge quanto possono durare i raccordi.
- **Aggiungi tratto costante** ne mette uno in fondo, già unito agli altri. Togliendo un tratto costante va via anche quello che lo univa al successivo, o al precedente se vanno alla stessa velocità.
- **Chiude il ciclo** sceglie il tratto costante che adatta la sua durata per ottenere la **Corsa totale**: 0, o giri interi per una rotazione. Senza, la posizione finale è quella che viene, e un avviso dice se il ciclo non si chiude.
- Motori in g/min e °/s², corsoi e attuatori in mm/s e m/s², leve in °/s e °/s².
- Se il movimento ricava una camma, il ciclo dura un giro: le velocità cambiano in proporzione, e il pannello dice di quanto.
- Si modifica anche trascinando: vedi [Trascinare un metodo nella finestra Tratti](#trascinare-un-metodo-nella-finestra-tratti).

### Posizionamento

Ogni spostamento parte e arriva fermo, come nei comandi di posizionamento di un asse elettrico. Si scrivono l'arrivo e la sosta che segue; il tempo si ricava.

- **Velocità limite** e **Accelerazione limite** non si superano mai. Se lo spazio è poco la velocità limite non si raggiunge, e accanto allo spostamento si legge a quale arriva.
- **Raccordo dell'accelerazione** è il tempo in cui l'accelerazione sale al massimo o torna a zero, quattro volte per spostamento. Il tempo ottenuto è il più breve con quel raccordo: accorciandolo il moto è più rapido, e più brusco. Con 0 l'accelerazione cambia di colpo.
- Un raccordo lungo rallenta molto gli spostamenti brevi: durano almeno quattro raccordi.
- Un attuatore con velocità e accelerazione scritte nei **Limiti dell'asse** parte da quei valori. Dopo sono dati separati.
- L'ultimo arrivo deve essere 0, o giri interi per una rotazione.

### Trascinare un metodo nella finestra Tratti

Per un profilo o un posizionamento la riga **Velocità** c'è sempre, sotto la posizione. Per un motore è in g/min, come nel pannello.

| Si trascina | Che cosa cambia |
|---|---|
| Un tratto costante nella riga Velocità, in su o in giù | La sua velocità. Con **Aggancia** si ferma sullo zero e sulle velocità degli altri tratti |
| Il nodo alla fine di un tratto, di lato | La durata del tratto. Se è scritto con lo spazio o l'accelerazione, cambia quel valore |
| L'arrivo di uno spostamento, in su o in giù | La posizione. L'ultimo si aggancia a 0, o al giro intero |
| Il nodo alla fine di una sosta, di lato | La durata della sosta |
| La linea tratteggiata | La velocità limite. Si nasconde quando è molto più alta della velocità raggiunta |

- Nel **Ciclogramma** si trascina il bordo destro dei blocchi.
- Il **doppio clic** divide un tratto costante in due alla stessa velocità, uniti da un raccordo: il moto non cambia finché non ne sposti uno. In un posizionamento aggiunge un arrivo.
- Le **frecce** cambiano durata e velocità, o sosta e arrivo, della parte scelta; **Maiusc** dà passi dieci volte più grandi, **Alt** più piccoli. **Canc** la toglie.
- Il nodo grigio è del tratto che chiude il ciclo: la sua durata si ricava. Gli altri tratti lo accorciano o lo allungano, e così un nodo che viene dopo non segue sempre il puntatore.
- Mentre trascini l'asse del tempo resta fermo e si adatta al rilascio. Una modifica impossibile lascia l'ultima valida e dice perché.
- Accelerazione limite, raccordo di un posizionamento e leggi di moto si scrivono nel pannello.

## Movimento voluto

Di solito l'azionamento muove quello che sta a valle. Qui si fa il contrario: si scrive il movimento di un corsoio o di una leva e Motiontrack ricava l'azionamento. Le misure delle aste non cambiano.

1. Scegli un corsoio su guida fissa, o un'asta con una sola cerniera a telaio, e premi **Imponi movimento**.
2. Scrivi i tratti: tempo, posizione, legge. In millimetri per un corsoio, in gradi per una leva. Con **⌖** la posizione si prende con un clic sul foglio.
3. In **Azionamento da ricavare** scegli motore, cilindro, attuatore o camma. Se c'è una camma a disco viene proposta per prima. Sul foglio le posizioni volute sono segnate in magenta.

Sotto la tabella compaiono corsa, velocità e accelerazione massime dell'azionamento. La curva completa è nel CSV: posizione, velocità e accelerazione istante per istante.
Ogni azionamento segue un solo movimento; dal suo pannello, **Comandato da** passa dalla legge propria al movimento voluto. Un movimento senza azionamento è sospeso: resta scritto, ma non comanda niente.

| Azionamento | Che cosa si ottiene |
|---|---|
| Motore, attuatore lineare | La curva esatta. Serve un asse controllato: un motore a giri costanti non può seguirla |
| Camma a disco | Il profilo esatto. Il motore gira a velocità costante |
| Cilindro pneumatico | Solo corsa e tempi, con lo scarto massimo dal movimento voluto. Se le posizioni sono più di due serve un attuatore |

**Fissa** trasforma il risultato in una legge propria e toglie il movimento voluto. Tiene posizioni e velocità a fine tratto e i tempi; lo scarto indicato dice quanto cambia nel mezzo.

Un movimento non sempre ha un azionamento che lo produce:

- **posizione fuori portata**: il meccanismo si ferma e l'avviso dice dove. Riduci la corsa o cambia le misure;
- **punto morto dell'azionamento**: si muove bene se guidato dall'uscita, ma l'azionamento da solo non decide da che parte prosegue. Riduci la corsa o ricavane un altro;
- **punto morto dell'uscita**: vicino a un fine corsa del meccanismo velocità e accelerazione richieste crescono senza limite. Fermati poco prima;
- **camma in sosta**: mentre il cedente è fermo, dal suo movimento non si risale all'albero. Se c'è una camma ricava quella, non il motore che la muove.

### Ricavare una camma

Disegna la camma, il suo cedente e quello che muove, poi imponi il movimento a un corsoio o a una leva a valle, anche dopo altre aste. Può essere anche il cedente stesso.

- I tratti si scrivono in gradi di camma: insieme fanno 360°, e la durata la dà il motore. Allungando un tratto si accorcia il successivo.
- Serve un motore a **rotazione continua** sull'albero, e quello che è collegato alla camma deve ripetersi a ogni giro: se un azionamento ha un'altra durata, l'errore lo nomina. Un motore o un attuatore che muove una parte separata può avere i suoi tempi. Le camme lineari non si ricavano.
- Nel pannello della camma compaiono la legge di alzata che serve, l'angolo di pressione e il raggio di curvatura. Un profilo esatto può essere cattivo da costruire: guarda gli avvisi.
- **Proponi il raggio base** cerca il più piccolo senza avvisi e sposta il cedente. Non conosce il diametro dell'albero né la durata del rullo: se servono, scrivi un raggio più grande.
- **Fissa** trasforma il risultato in una legge a tratti da ritoccare a mano. Se tra camma e uscita ci sono altre aste il movimento si scosta un po', e il pannello dice quanto.
- Con più camme sullo stesso albero, ognuna può avere il suo movimento voluto.

### Traiettoria di un punto

Un punto libero nel piano ha bisogno di **due azionamenti**. Il meccanismo deve avere due gradi di libertà, oppure due camme.

1. Scegli il punto e premi **Imponi traiettoria**. Il pulsante compare se ci sono almeno due azionamenti o camme, e se il punto non è a telaio né su una guida.
2. Scegli primo e secondo azionamento: due tra motori, cilindri e attuatori, oppure due camme a disco. Una camma insieme a un altro azionamento non va bene.
3. In **Metodo** scegli [Tabella dei tratti](#traiettoria-a-tabella), che separa forma e moto, oppure resta **A posizioni**. A posizioni scrivi per ogni tratto tempo, X e Y dalla posizione disegnata, oppure usa **⌖** e fai clic sul foglio. L'ultima posizione deve essere 0, 0.

A posizioni il percorso può essere:

| Percorso | Come si muove il punto |
|---|---|
| Tratti dritti | In linea retta da una posizione all'altra, con la legge scelta. Si ferma in ognuna, tranne dove due tratti sono sulla stessa retta e si sceglie di passare; ripetere una posizione è una sosta |
| Curva continua | Passa per tutte le posizioni senza fermarsi, con velocità e accelerazione senza salti. Tra una e l'altra può uscire un po' dal poligono: guarda la linea magenta |

- Con due motori o attuatori servono assi controllati e coordinati tra loro. Con due camme basta un motore a giri costanti, ma il percorso è fissato nei profili.
- Due camme su alberi diversi devono avere motori alla stessa velocità.
- **Fissa** tiene solo le posizioni a fine tratto: nel mezzo i tratti non sono più dritti, e il pannello dice di quanto. Una curva continua non si può fissare; il comando completo è nel CSV.
- Vicino a dove due aste si allineano il punto perde un grado di libertà e i comandi crescono molto: gli avvisi dicono quando.

### Traiettoria a tabella

Con **Metodo: Tabella dei tratti** i punti danno la forma del percorso e i tratti danno il moto, in millimetri lungo il percorso. Tutto sta nella finestra **Tratti**: il grafico sopra, il percorso sotto, la [tabella](#tabella-dei-tratti) a destra.

**I punti** si chiamano P0, P1, P2… P0 è la partenza: sta nella posizione disegnata e non si sposta.

- Nel disegno del percorso un punto si trascina; con due clic sulla linea se ne aggiunge uno, **Canc** toglie quello scelto e le frecce lo spostano di 1 mm (Maiusc 10, Alt 0,1). **Aggancia** lo allinea agli altri.
- In **Percorso**, sotto i dati ricavati, ci sono X e Y di ogni punto e la sua distanza dalla partenza. **⌖** prende la posizione dal foglio.
- Se sposti un punto, i tratti che arrivano lì lo seguono; gli altri arrivi si spostano in proporzione.

| Voce | Effetto |
|---|---|
| Percorso | Tratti dritti, oppure una curva continua per tutti i punti |
| Raggio degli angoli | Raggio più stretto con cui si gira. Con 0 restano spigoli vivi. Se i lati sono corti il raggio scende, e una nota dice di quanto |
| Dopo l'ultimo punto | Si torna in P0 e il percorso si chiude, oppure ci si ferma e si torna indietro per la stessa strada. Cambiandolo i tratti ripartono da una proposta |

**I tratti** si scrivono come per un attuatore. In **Arriva a** si può scrivere anche il nome di un punto, per esempio P2. Le righe punteggiate del grafico sono le distanze dei punti.

- In uno spigolo vivo bisogna fermarsi. Se ci si passa in corsa c'è un urto: un cerchio rosso lo segna, e **arrotonda gli angoli** mette un raggio di 5 mm. Dove si torna indietro e in P0 non si può arrotondare.
- **Accel. in curva**, nei dati ricavati, è quella verso l'interno della curva. L'accelerazione massima le comprende entrambe; il grafico Accelerazione mostra solo quella lungo il percorso.
- Passando da posizioni a tabella i tratti dritti tengono lo stesso moto. Una curva continua passa dagli stessi punti ma a velocità costante, e un messaggio lo dice. Tornando a posizioni ci si ferma in ognuna.
- Una traiettoria a tabella non si può fissare come leggi proprie: il comando completo dei due azionamenti è nel CSV.

## Tratti: le leggi in fase

**Tratti** (tasto D), o **Modifica nel grafico…** in un pannello, apre una finestra con le leggi di camme, movimenti voluti, traiettorie, motori e attuatori. Si usa in Disegno. Tabelle dei tratti, profili di velocità e posizionamenti hanno gesti loro: vedi [Tabella dei tratti](#tabella-dei-tratti) e [Trascinare un metodo](#trascinare-un-metodo-nella-finestra-tratti).

La finestra si sposta trascinandola per la barra in alto e si ridimensiona da bordi e angoli. Il doppio clic sulla barra, o **⤢**, la fa riempire e poi tornare com'era. Posto e misura restano su questo computer.
Aprendola il disegno si riadatta nello spazio che lascia libero, se è abbastanza.

| Vista | A che serve |
| --- | --- |
| Corsie | Una riga per curva, ognuna con la sua scala. Una traiettoria ne ha due, X e Y |
| Sovrapposte | Tutte le curve in un grafico, per confrontarle. Si modifica quella scelta; le altre sono più larghe e chiare. mm e gradi hanno scale diverse |
| Ciclogramma | Una barra per tratto: si vede chi si muove e chi è fermo |

| Gesto | Effetto |
| --- | --- |
| Trascinare un nodo | Cambia la durata del tratto e la posizione di arrivo. Una sosta si sposta tutta insieme |
| Trascinare un tratto | Lo sposta nel ciclo senza cambiarne la durata |
| Maiusc e trascinare | In una camma a disco sposta l'intera legge, cioè la fase |
| Doppio clic su un tratto | Aggiunge un nodo |
| Canc | Toglie il nodo scelto |
| Frecce | Spostano il nodo scelto; con Maiusc dieci passi alla volta, con Alt un decimo |
| Esc | Annulla il trascinamento |
| Alt e trascinare | Sospende l'aggancio |

- Con **Aggancia** i nodi si fermano su quelli delle altre curve: compare una linea e si legge con quale curva sono in fase.
- Sulla scala in alto si trascina il cursore, e **Avvia** muove il meccanismo. **Come disegnato** lo riporta alla posizione di partenza. Se il meccanismo non è calcolabile Avvia è spento.
- L'asse è in gradi del motore di riferimento, contati dalla posizione disegnata, oppure in secondi.
- Le curve tratteggiate si vedono soltanto: camme ricavate da un movimento voluto, cilindri pneumatici e motori che vanno avanti e indietro. Passandoci sopra si legge dove si modificano.
- Stanno insieme le curve che hanno un ciclo comune di al massimo 12 ripetizioni. Le altre hanno un asse loro, e si scelgono dall'elenco in alto. Una camma lineare ha sempre il suo, in mm di corsa della piastra.
- I nodi pieni sono fissi: sono la partenza di un movimento o di una traiettoria.

### Percorso di una traiettoria

Quando è scelta una traiettoria a posizioni, a destra delle curve compare il suo percorso nel piano, con X e Y nella stessa scala.

- Trascina un punto per cambiarne X e Y insieme: curve, tabella e meccanismo si aggiornano. I tempi non cambiano. Una sosta si sposta intera.
- Con **Aggancia** il punto si allinea agli altri in orizzontale e in verticale; Alt lo sospende.
- Doppio clic su una linea aggiunge un punto, Canc toglie quello scelto. Le quattro frecce lo spostano.
- I numeri sono i tratti che finiscono in quel punto. Se sono più di uno, scegli prima il tratto dalla curva: il suo punto va sopra e si prende quello.
- Il punto pieno è la partenza: sta nella posizione disegnata e non si sposta.
- Con la tabella dei tratti il percorso sta sotto le curve e ha i gesti descritti in [Traiettoria a tabella](#traiettoria-a-tabella).
- Se un punto è fuori dalla portata del meccanismo, lo dice il controllo in alto a destra.

### Tratti a velocità costante

Scegli **Velocità costante** come legge del tratto. Sotto la tabella compaiono:

- **Velocità costante**: il valore, in mm/s o °/s. In una camma vale ai giri attuali del motore, e cambia in proporzione con loro. Se il motore non gira a velocità costante è in mm per grado.
- **Per ottenerla cambia**: la durata del tratto, i raccordi interni o la posizione di arrivo. Se il valore non è raggiungibile si legge fin dove si arriva.
- **Raccordi, nei tratti accanto**: i tratti prima e dopo partono o arrivano già a quella velocità. È la scelta di partenza nelle camme.
- **Raccordi, dentro il tratto**: il tratto si avvia e si ferma da solo nella parte indicata da **Raccordo interno**. È la scelta di partenza nelle traiettorie.

Casi da conoscere:

- Una sosta deve restare ferma e non può raccordare: da quel lato il raccordo sta dentro il tratto. **Separa i raccordi in tratti** ne fa tratti da trascinare.
- Un tratto accanto troppo lungo, con poca corsa o che torna indietro va oltre le posizioni scritte, e un avviso dice di quanto. **Adatta i tratti accanto** ne corregge la durata, quando basta.
- In una traiettoria i raccordi nei tratti accanto piegano il percorso vicino agli angoli: un avviso dice di quanti mm.

### Velocità nei nodi

Di solito un tratto parte e arriva fermo. Dove due tratti proseguono nello stesso verso si può passare dal nodo senza fermarsi: sotto la tabella, in **Velocità nei nodi**, c'è una scelta per ognuno.

| Scelta | Nel nodo |
|---|---|
| Ferma | Ci si ferma. È così nei file salvati con le versioni prima della 0.60.0 |
| Automatica | Si passa a una velocità ricavata da quelle medie dei due tratti. Il moto non torna mai indietro |
| Scritta | Si passa alla velocità che scrivi, senza segno. Se è troppo alta per la corsa di un tratto, un avviso dice di quanto si va oltre le posizioni |

- **Raccorda tutti i nodi** mette su Automatica quelli fermi. Un nodo aggiunto con il doppio clic, o con **Aggiungi tratto**, nasce già così.
- Una sosta e un'inversione restano ferme, quindi non compaiono nell'elenco. Accanto a un tratto a velocità costante decidono i suoi raccordi.
- In una traiettoria si passa solo tra tratti sulla stessa retta, e la velocità è sempre automatica: negli spigoli il punto si ferma.
- Cambiando un tratto cambia anche il moto dei due vicini, perché la velocità nel nodo è in comune.
- Se la posizione intermedia non serve, un tratto unico è migliore: con la cicloidale e due tratti uguali l'accelerazione massima è 6,28 fermandosi, 4,30 passando, 3,14 con un tratto solo.
- Armonica e trapezia si raccordano in velocità, ma i loro scatti di accelerazione restano.

## Carichi e forze

Nel pannello di un punto si scrivono la forza (X e Y), una resistenza che si oppone al moto e una massa. Nel pannello di un'asta, la sua massa:
è distribuita in modo uniforme lungo l'asta o, se i punti non sono allineati, su una piastra con il loro contorno.
Se l'elemento ha un contorno chiuso, baricentro e inerzia sono quelli del contorno, con i vuoti e le asole tolti. Scrivendo anche lo **Spessore** la massa si calcola da area, spessore e densità e si legge soltanto; con spessore 0 torna quella scritta.
I fori delle cerniere si tolgono solo se sono disegnati nel contorno. Lo spessore è uno solo: mozzi, nervature e perni non entrano nel conto.
In Simula compaiono coppia e potenza dei motori, coppia su ogni albero in una trasmissione, spinta e tiro di cilindri e attuatori, reazioni nelle cerniere e nelle guide.
Il peso agisce verso il basso del foglio; si può togliere dal pannello Meccanismo.
Se il meccanismo passa da posizioni con le aste allineate, come un parallelogramma, i massimi delle reazioni non considerano i 3° attorno a quelle posizioni: una nota nei risultati lo ricorda.

### Attrito

Nel pannello Meccanismo, sotto **Forze**, spunta **Attrito nei perni e nelle guide**. La sezione c'è quando il meccanismo ha un carico, una massa, una molla o uno smorzatore: senza forze non c'è niente che prema sui perni.

| Dato | Significato |
|---|---|
| **Attrito nei perni μ** | Coefficiente d'attrito. La coppia che frena è μ × reazione × diametro / 2 |
| **Diametro dei perni** | In mm, uguale per tutti |
| **Attrito nelle guide μ** | Per corsoi e perni nelle asole. La forza che frena è μ × reazione |

Valori indicativi, da sostituire con quelli del fornitore: 0,1 bronzo ingrassato, 0,15 boccole a secco, 0,002 cuscinetti volventi, 0,005 guide a ricircolo.

- Per un punto diverso dagli altri scegli il punto e spunta **Valori diversi in questo punto**. Togliendo l'attrito del meccanismo se ne vanno anche questi, e un messaggio lo dice.
- L'attrito cambia coppie, spinte e reazioni, **non il movimento**. In **Simula**, la sezione **Attrito e smorzatori** mostra lo sforzo massimo senza e con, l'energia persa in un ciclo e la potenza media.
- Se l'attrito è tanto da **impuntare** il meccanismo, una nota dice in che posizione. Lì i valori sono calcolati senza attrito, perché nessuna spinta basterebbe a muoverlo.

Non sono compresi: attrito dello stelo di cilindri e molle a gas, rotolamento dei rulli delle camme, rendimento di cinghie e ingranaggi, spunto da fermo. Un motore scelto su questi valori ha comunque bisogno di un margine.

## Molle

Una molla unisce due punti e aggiunge una forza che dipende dalla loro distanza. **Cambia le forze, non il movimento**: se una camma perde il rullo l'app lo segnala, ma non lo fa saltare.

1. Scegli **Molla** (tasto W) e trascina da un attacco all'altro. Almeno uno deve stare su un elemento che si muove.
2. Nel pannello scegli il **Tipo** e scrivi i dati. Il diagramma mostra la forza secondo la lunghezza, il tratto usato nel ciclo e i limiti.
3. In **Simula** leggi corsa e forza della molla e il confronto **Senza / Con** molle. Il grafico **Forza di molle e smorzatori** ha una curva per molla; in quelli di coppia, spinta e potenza la curva tratteggiata è senza molle.

| Tipo | Dati | Forza nella posizione disegnata |
|---|---|---|
| **Compressione** | **Lo** lunghezza libera, **Lb** lunghezza a pacco o minima di lavoro, **K** rigidezza, **f1** freccia | Spinge con K × f1. È lunga Lo − f1 |
| **Trazione** | **Lo** lunghezza libera, **P** precarico, **K** rigidezza, **f1** freccia | Tira con P + K × f1. È lunga Lo + f1 |
| **A gas** | **L1** lunghezza libera, **C** corsa, **F** forza tutta aperta, **I** aumento della forza a fine corsa, di solito 20-30% | Spinge con F. È lunga L1 |

Le lunghezze sono in mm, le forze in N, la rigidezza in N/mm. Una molla nuova ha lunghezze adatte alla corsa del meccanismo; K, P e F sono valori di esempio, da sostituire con i tuoi.

**Spostare e bloccare.** Ogni dato ha un lucchetto. Un dato bloccato non cambia né a mano né con le proposte.

- Se sposti un attacco cambia **f1**, Lo resta. Nella molla a gas cambia **L1**.
- Se scrivi f1 o L1 si sposta il supporto della molla. Se il supporto non può muoversi, perché è **Fisso** o regge anche altro, f1 cambia Lo e un messaggio lo dice.
- Con **Lo e f1** bloccate, o **L1** nella molla a gas, la molla resta lunga uguale: trascinandola gira, e il supporto segue l'attacco mobile. Se non può seguirlo, la modifica non si fa e un messaggio dice che cosa sbloccare.
- Con solo f1 bloccata, spostando un attacco cambia Lo.
- **Blocca tutti i dati** chiude tutti i lucchetti insieme. In Simula la molla si allunga e si accorcia comunque, perché è così che lavora.

**Proposte**, in fondo al pannello, cambia un solo dato non bloccato e dice quale:

- **Adatta Lb** o **Adatta C alla corsa**: il limite della molla secondo la lunghezza più corta del ciclo;
- **Trova … che tiene il contatto**: la molla più debole che tiene il rullo appoggiato alla camma, con un margine;
- **Trova … che riduce la coppia** o **la spinta**: il valore che abbassa di più lo sforzo massimo degli azionamenti.

**Avvisi.** Nel ciclo una molla a compressione può scendere sotto Lb o superare Lo, dove è scarica; una a trazione può accorciarsi sotto Lo, dove non tira; una a gas può superare la corsa o allungarsi oltre L1. Sul foglio la molla diventa rossa, o sbiadita se è scarica, e il pannello dice dove succede.
Disegna il meccanismo nella posizione in cui la molla a gas è più lunga, perché sul foglio è sempre tutta aperta.

Eliminando una molla se ne va anche il suo supporto, se non regge altro. Per copiarla scegli anche l'elemento a cui è attaccata.
Le molle sono senza massa e senza attrito, che in quelle a gas vere si sente.

### Smorzatori

Uno smorzatore unisce due punti e frena il loro avvicinarsi o allontanarsi, in proporzione alla velocità. Scegli **Smorzatore** (tasto N) e trascina da un attacco all'altro.

| Dato | Significato |
|---|---|
| **L1** lunghezza libera | Con lo stelo tutto fuori, in mm. È la distanza tra gli attacchi sul foglio |
| **C** corsa | In mm |
| **Cc** smorzamento in chiusura | N per ogni m/s mentre si accorcia: 100 N·s/m danno 10 N a 100 mm/s |
| **Ca** smorzamento in apertura | N per ogni m/s mentre si allunga. Con 0 si apre libero |

Uno smorzatore nuovo ha Cc e Ca a 100 N·s/m, un valore di esempio. Lucchetti, supporto che segue e avvisi su L1 e C sono quelli della molla a gas: disegna il meccanismo nella posizione in cui lo smorzatore è più lungo.
Il pannello e **Simula** danno corsa, velocità e forza massima nei due versi. Come le molle, cambia le forze e non il movimento: non rallenta il meccanismo, dice quanto deve spingere di più il motore.

La forza è proporzionale alla velocità. Un ammortizzatore industriale a fine corsa, che ha una forza quasi costante, non si descrive bene così.

### Molle di torsione

Una molla di torsione sta su una cerniera e spinge un elemento a girare, rispetto al telaio o a un altro elemento. Come le altre cambia le forze, non il movimento.

1. Scegli **Molla di torsione** (tasto O) e fai clic sulla cerniera. Se può stare tra elementi diversi un menu chiede tra quali; **Lavora tra** lo cambia dopo.
2. In **Spinge** scegli il verso in cui fa girare l'elemento, orario o antiorario, poi scrivi i dati.
3. In **Simula** leggi freccia e coppia nel ciclo e il confronto **Senza / Con** molle. Il grafico si chiama **Coppia delle molle di torsione**.

| Dato | Significato |
|---|---|
| **αo** angolo libero | Angolo tra i due bracci a molla scarica. Serve al disegno: dice dove appoggia il braccio fisso, non cambia la coppia |
| **αmax** freccia massima | Di quanti gradi si può caricare |
| **K** rigidezza angolare | N·mm per ogni grado |
| **α1** freccia angolare | Di quanti gradi è caricata nella posizione disegnata |

La coppia è K × α1, in N·mm: 1000 N·mm sono 1 N·m, l'unità dei motori. Una molla nuova ha α1 e αmax adatti alla corsa; K è un valore di esempio, da sostituire con il tuo.
Se il catalogo dà la coppia massima, K è quella coppia divisa per αmax.

- Un braccio segue l'elemento, l'altro finisce con un cerchietto: è quello che appoggia sul telaio, o sull'altro elemento. **Direzione braccio fisso** dice a che angolo.
- Se giri l'elemento cambia **α1** e il braccio fisso resta dov'è. Con α1 bloccata il braccio lo segue. Ruota e Specchia non la cambiano.
- **Proposte** cerca α1, o K se α1 è bloccata, come per le altre molle. **Adatta αmax alla corsa** lascia almeno 10° di margine.

**Avvisi.** Oltre αmax la molla diventa rossa. Se l'elemento va oltre l'angolo libero è scarica, non spinge e si sbiadisce. Su un elemento che fa giri interi un avviso dice che una molla vera si romperebbe.

Eliminando uno dei suoi elementi se ne va anche la molla, e un messaggio lo dice. È senza massa e senza attrito, e l'app non controlla se il filo o il diametro stanno attorno al perno.

## Ricerca da traiettoria

1. Nella sezione **Ricerca** premi Disegna la traiettoria. Disegnala a mano libera, oppure fai clic sui punti per cui deve passare; un clic sul primo punto la chiude.
2. Premi Cerca meccanismi. Dura qualche secondo.
3. Fai clic sui risultati per provarli sul foglio: ognuno sostituisce il precedente.

La ricerca propone fino a sei quadrilateri e biella-manovella che fanno il giro completo, con l'angolo di trasmissione sempre sopra 25°.
Per ognuno riporta lo scarto medio e massimo dalla traiettoria disegnata. Le curve con spigoli vengono solo approssimate.
Non si può imporre dove stanno le cerniere a telaio.

## Ricerca da 3 posizioni

Serve quando conta come si presenta un pezzo intero, non la curva di un suo punto: sportelli, coperchi, ribaltatori.

1. Nella sezione **Ricerca**, sotto la ricerca da traiettoria, premi **Disegna le posizioni**. Trascina da un estremo all'altro del pezzo: la prima volta decidi anche la sua lunghezza. Poi disegna le altre due nell'ordine in cui devono essere raggiunte; un clic senza trascinare mette il pezzo parallelo al precedente.
2. Per correggere, premi **Correggi trascinando**: l'estremo pieno sposta il pezzo, quello vuoto lo gira. In **Misure delle posizioni** scrivi i valori esatti.
3. Se serve, scegli quanto lontano dal pezzo possono stare gli attacchi (**Attacchi entro**, all'inizio metà della lunghezza) e, con **Limita la zona dei supporti**, un riquadro per le cerniere a telaio. Senza riquadro i supporti stanno entro una lunghezza del pezzo dall'ingombro delle posizioni.
4. Premi **Cerca quadrilateri** e fai clic sui risultati per provarli: ognuno sostituisce il precedente. In **Simula** le tre posizioni restano visibili finché è aperta la sezione Ricerca.

Il meccanismo è disegnato nella posizione 1. Il motore va avanti e indietro: porta il pezzo alla 3 passando per la 2, senza fermarsi, e torna. Per fermarsi nella 2 cambia il moto del motore in posizioni.

I risultati sono ordinati per **trasmissione minima**, che conta di più, poi per ingombro e corsa del motore. Sotto 30° un quadrilatero spinge male: l'app lo propone, con un avviso, solo se non trova di meglio, e mai sotto 12°.
Se le tre posizioni sono una rotazione attorno a un punto fisso, la prima proposta è una **cerniera semplice**.

**Limiti.** Cerca solo quadrilateri, non biella-manovella. Non controlla se il pezzo o le aste urtano qualcosa. Le posizioni disegnate non si salvano nel progetto.

## Urti

L'app controlla che i pezzi non si tocchino mentre il meccanismo si muove. Il foglio è piano, ma i pezzi veri stanno a profondità diverse, quindi sei tu a dire quali lavorano affiancati.

1. Dai agli elementi la loro forma, con la **Larghezza** o con un contorno (vedi [Contorno](#contorno-di-unasta-fatta-nellapp)). Senza forma contano come aste sottili, e un corpo con tre o più punti come il poligono che li unisce.
2. Scegli un elemento, o più insieme, e nella sezione **Urti** scrivi il **Piano**: un numero da 1 a 99. Chi ha lo stesso numero si controlla. Con 0, il valore iniziale, l'elemento non si controlla.
3. In **Simula** la sezione **Urti** dei Risultati dice, per ogni coppia, dove i pezzi si toccano oppure la distanza minima. **Vai all'urto** porta in quella posizione, e sul foglio i pezzi che si toccano sono rossi. L'avviso compare anche nell'elenco dei problemi.

Per esempio, in un quadrilatero la manovella e il bilanciere stanno spesso sul piano 1 e la biella sul piano 2.

Per controllare anche il telaio disegnalo nello [scheletro](#scheletro-di-riferimento), o importalo da DXF, poi nel pannello Meccanismo spunta **Lo scheletro è un ostacolo**. Vale per tutti gli elementi con un piano, qualunque sia il numero. Gli assi non contano, e nemmeno la parte di scheletro attorno ai supporti dell'elemento, dove il pezzo sta per forza sul telaio. Un ostacolo fermo può essere anche un elemento con tutti i punti a telaio.

**Che cosa non si controlla**

- Due elementi collegati tra loro (stessa cerniera, stesso albero, perno in un'asola): vicino al collegamento si sovrappongono sempre. I Risultati li elencano.
- Camme, ruote, cinghie, cilindri e molle.
- Lo spessore dei pezzi: due elementi su piani diversi non si urtano mai, anche se nella realtà uno è più spesso della distanza tra i piani.

Il controllo è a passi, di solito di 1° di manovella: un contatto più breve di un passo può sfuggire. Guarda anche la distanza minima, e tieni un margine.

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

Il pulsante in alto a destra dice se il meccanismo si muove e con quanti gradi di libertà (GDL). Serve un azionamento (motore, cilindro o attuatore) per ogni grado di libertà.
Con 0 gradi di libertà il meccanismo è bloccato; con più gradi che motori manca un vincolo o un motore.

Un clic sul pulsante apre l'elenco dei problemi. Un clic su un problema sceglie gli elementi di cui parla. Dove c'è una soluzione chiara, sotto il testo un pulsante la applica e **Ctrl+Z** torna indietro:

| Problema | Rimedio |
|---|---|
| Manca il motore, con un solo grado di libertà | Mette un motore a 30 g/min sull'asta più corta tra quelle che girano su un supporto |
| Motore a velocità zero | 30 g/min |
| Una tabella di posizioni non torna alla partenza | Aggiunge un tratto che torna a zero, lungo quanto l'ultimo. Un motore va al giro intero più vicino |
| I tratti di una camma non fanno 360° | La differenza va alla sosta più lunga, o all'ultimo tratto se non ci sono soste |
| Sottotaglio, angolo di pressione alto, nervatura sottile | Cerca il raggio base più piccolo senza avvisi. Se è bloccato dice solo il valore |
| Corsa più lunga del cilindro disegnato con lo stelo fuori | Riduce la corsa a metà della lunghezza, se non è bloccata |
| Motore su un albero vuoto, attuatore su un corsoio vuoto, punto isolato, asta di lunghezza nulla | Li toglie. Se va via anche altro, il pulsante lo dice |

Gli altri problemi si possono risolvere in più modi, quindi la scelta resta a te e il testo dice da dove partire.

## Simulare

- Barra spaziatrice: avvia e ferma. Frecce sinistra e destra: un passo alla volta.
- Trascina un punto del disegno, il cursore in basso o il grafico per scegliere la posizione.
- Le traiettorie sono sempre in primo piano, sopra elementi, nomi e quote. Si nascondono da **Mostra**.
- Le frecce sui punti con traiettoria sono le velocità.
- Il pannello Risultati riporta corsa e punti morti dei corsoi, massimi di velocità e accelerazione, oscillazione delle aste.
- Il grafico mostra una grandezza alla volta: moto dei punti con traiettoria e delle aste, corsa e velocità di cilindri e attuatori, alzata, angolo di pressione e spinta delle camme, forza di molle e smorzatori, coppia di quelle di torsione, angolo di trasmissione, coppie, spinte, potenze, reazioni.
- L'angolo di trasmissione si calcola per quadrilateri e biella-manovella con un solo motore. Sotto 40° compare un avviso.
- Se la manovella non può fare un giro completo, il motore inverte ai due fine corsa e un avviso ne riporta gli angoli.
- Se un cilindro o un motore alternato non può finire la corsa, il meccanismo si ferma dove si blocca e torna indietro. L'avviso dice dopo quanti secondi.
- Se dalla posizione disegnata il meccanismo non parte, l'errore nomina l'azionamento e dice la causa: punto morto, fine corsa, perno in fondo a un'asola, azionamenti che si ostacolano o velocità troppo diverse.
- Se più azionamenti non tornano mai insieme alla partenza, o hanno velocità molto diverse, un avviso lo dice.
- Se la simulazione si ferma per un errore del programma, un messaggio lo dice e riporta il testo da segnalare. Il disegno non cambia: torna a Disegno e salvalo.

## Salvare ed esportare

- I progetti salvati con una versione di prima si aprono come prima. Al contrario no: un file salvato dalla 0.29 non si apre con la 0.28 o precedenti.
- **Salva** conserva il progetto nel browser, solo su quel dispositivo. **Esporta file .motiontrack** serve per copie e altri computer.
- **Salva su file…**, con Chrome ed Edge su computer, scrive il progetto in un file e lo tiene collegato: vedi sotto.
- Il lavoro aperto si ritrova anche senza salvarlo, ricaricando la pagina o riaprendo l'app. Ogni scheda del browser ha la sua bozza. Quelle non salvate delle schede chiuse sono in **File → Progetti…**, in fondo all'elenco.
- Se lo stesso progetto è stato salvato anche da un'altra scheda, **Salva** non lo sovrascrive: crea una copia e lo dice.
- Se la memoria del browser è piena, un avviso in basso resta finché le modifiche non sono al sicuro: da lì si esporta il file.
- **Esporta disegno SVG** è in scala: un millimetro del meccanismo è un millimetro sul foglio.
- **Esporta disegno DXF** è in scala 1:1, in millimetri, con layer separati per aste, asole, cilindri, camme, percorso dell'asse dei rulli (`CAMME_ASSE_RULLO`), trasmissioni, cerniere, guide, traiettorie, quote, nomi e scheletro. I [denti veri](#denti-nel-dxf) degli ingranaggi sono sul layer `INGRANAGGI`. Contiene gli assi delle aste e, per gli elementi che ne hanno uno, il contorno sul layer `CONTORNI`; molle e smorzatori sono sul layer `MOLLE`; le asole hanno il contorno vero.
- **Esporta dati CSV** contiene tutto il ciclo, forze comprese se ci sono carichi, molle o smorzatori, con punto e virgola e virgola decimale, da aprire con Excel.
- **Relazione PDF…** prepara fogli A4 con disegno, dati, risultati e grafici, sempre con i colori chiari. Scegli le parti e i grafici, scrivi se vuoi delle note e premi **Stampa o salva in PDF…**: nella finestra di stampa scegli «Salva come PDF». Il disegno è quello che vedi, con i livelli accesi e nella posizione del momento, adattato al foglio: **non è in scala**. Le leggi di camme, cilindri e motori sono elencate tratto per tratto. Le note non si salvano nel progetto.
- **Video dell'animazione** registra il ciclo intero, 1280 × 720, alla velocità scelta in **Simula**. I cicli corti si ripetono fino ad almeno 4 secondi; oltre 60 secondi il video si ferma, e conviene una velocità più alta. La registrazione dura quanto il video: tieni aperta la scheda, perché in secondo piano il browser rallenta. **Annulla** la ferma senza salvare, e si ferma da sola se modifichi il meccanismo. Il file è MP4 dove il browser lo sa scrivere, altrimenti WebM.

### Salvare in un file del computer

I dati del browser si possono cancellare, per errore o per pulizia, e con loro i progetti. Un file nelle proprie cartelle resta, e segue i salvataggi di sicurezza del computer.

- **File → Salva su file…** chiede dove metterlo. Da lì in poi **Salva** (Ctrl+S) scrive nel browser e aggiorna anche il file. Accanto al nome si legge «Salvato in» con il nome del file.
- **File → Apri file dal computer…** apre un file `.motiontrack` e lo collega. **Importa file .motiontrack…** ne apre invece una copia, e il file non cambia più.
- Il collegamento resta dopo aver chiuso l'app. Il browser può chiedere di nuovo il permesso di scrivere, al primo Salva.
- Se il file non si può scrivere, il progetto viene comunque salvato nel browser. Un messaggio dice perché, e accanto al nome resta «File non aggiornato».
- Se il file è stato cambiato altrove, per esempio da un altro computer in una cartella condivisa, Salva chiede prima di sovrascriverlo. Le due versioni non si uniscono: si sceglie quale tenere, o si salva con un altro nome.
- **Scollega dal file** fa tornare Salva al solo browser. Anche **Salva una copia** e un esempio aperto non sono collegati. Tornando con Ctrl+Z al foglio che c'era prima di aprire il file, il collegamento si toglie e un messaggio lo dice.
- Eliminare un progetto da **Progetti…** non elimina il file.
- Negli altri browser queste voci non ci sono: si usano **Esporta** e **Importa**.

## Installare l'app

- **File → Installa l'app…** mette Motiontrack tra le app del computer o del tablet. Se il browser non apre la richiesta, compaiono le istruzioni.
- Dopo la prima apertura funziona anche senza rete, pure nella scheda del browser.
- Con Chrome ed Edge su computer, l'app installata apre i file `.motiontrack` con doppio clic. Il file prende il posto del foglio aperto; Ctrl+Z lo riporta. Il file resta collegato: **Salva** lo aggiorna.
- Quando esce una versione nuova compare un avviso in basso a destra: **Aggiorna** ricarica la pagina e ritrova il lavoro aperto. Dopo l'aggiornamento si aprono, una volta, le novità.
- La versione in uso è accanto al nome dell'app. Un clic sul numero, o **File → Novità…**, apre le modifiche di ogni versione.
- I progetti restano quelli salvati nel browser da cui si installa.
