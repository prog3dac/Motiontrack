# Registro delle modifiche

Ogni versione pubblicata su https://prog3dac.github.io/Motiontrack/ ha un numero `maggiore.minore.correzione`.
La versione in uso compare accanto al nome dell'app; un clic apre queste note.

## 0.65.0 · 2027-01-02

- **Camme lineari nella tabella dei tratti**: si sceglie in **Metodo** e si apre nella finestra **Tratti**. Si lavora in millimetri di corsa della piastra, e al posto della velocità c'è la pendenza.
- L'ultima alzata è libera e la legge si può allungare senza accorciare altri tratti. Se è più lunga della corsa della piastra, una riga dice quale parte non si usa.
- Nel grafico di una camma lineare la riga della velocità ora si chiama **Pendenza**, e un nodo di troppo all'inizio non c'è più.
- **Corretto**: duplicando una camma scritta a tabella la copia perdeva la tabella. Nelle copie già fatte si può rimettere, scegliendola in **Metodo**.
- **Corretto**: dando una legge di moto alla sosta finale, il movimento prima perdeva il suo arrivo.
- I file già salvati non cambiano.

## 0.64.0 · 2027-01-02

- **Traiettorie nella tabella dei tratti**: i punti danno la forma del percorso, i tratti danno il moto in millimetri percorsi. Si sceglie in **Metodo** e si apre nella finestra **Tratti**.
- **I punti P0, P1, P2… si trascinano** nel disegno del percorso: due clic ne aggiungono uno, **Canc** lo toglie. I tratti che arrivano in un punto lo seguono, e in **Arriva a** si può scrivere P2.
- **Gli angoli si arrotondano** con un raggio, così si passa senza fermarsi. Uno spigolo preso in corsa è segnato in rosso, con il rimedio accanto.
- Il percorso può chiudersi, oppure finire nell'ultimo punto e tornare per la stessa strada. Tra i dati ricavati c'è l'accelerazione in curva.
- **Corretto**: nei dati ricavati di un attuatore a vite i giri del motore che finivano per zero perdevano gli zeri.
- **Corretto**: un riquadro come **Altri dati** poteva richiudersi se cambiavi un valore subito dopo averlo aperto.
- I file già salvati non cambiano. Le camme lineari si scrivono ancora a posizioni.

## 0.63.0 · 2027-01-02

- **Attuatore a vite**, con sfere o trapezia: si sceglie in **Tipo di attuatore** nel pannello di un attuatore lineare, con una taglia da catalogo o misure tue. Leggi giri, coppia e potenza del motore.
- **Dati ricavati** dice se la vite basta: giri e spinta ammessi, durata, pressione, e se da ferma serve un freno. Se non basta propone, quando c'è, la taglia più piccola che va bene.
- **Altri dati** ha supporti, riduttore, anche a vite senza fine, e motore. I valori tipici sono in grigio.
- **Sul foglio la vite si riconosce** da filetti, chiocciola e supporti. L'attuatore generico ora ha due linee lisce, senza i trattini che sembravano filetti.
- I file già salvati non cambiano moto: i loro attuatori restano generici.

## 0.62.0 · 2027-01-02

- **Tabella dei tratti**, nuovo metodo per camme, motori, attuatori e movimenti voluti: una riga per tratto, sosta, velocità costante o legge di moto. Il raccordo prende le velocità dai due tratti accanto, e tu scegli la legge.
- **Il ciclo si chiude da solo**: cambiando un valore si adatta il tratto costante. I valori ricavati sono tratteggiati, e quelli cambiati si colorano.
- Sta nella finestra **Tratti**, accanto al grafico, e segue l'elemento scelto. Tratteggiata resta la curva di prima della modifica.
- **Copia…** ripete uno o più tratti, uguali o al contrario, e prima dice che cosa succederà.
- **360° della camma**: motori e attuatori possono lavorare in gradi del suo giro e restare in fase quando cambiano i giri. Le camme sono sempre in gradi.
- Per ogni tratto si leggono durata, strada, velocità e accelerazioni; per una camma anche angolo di pressione e raggio minimo del profilo.
- I metodi di prima restano e i file già salvati non cambiano. Traiettorie e camme lineari si scrivono ancora a posizioni.

## 0.61.0 · 2027-01-01

- **Profili di velocità e posizionamenti si trascinano** nella finestra **Tratti**. La riga della velocità compare da sola: lì alzi e abbassi i tratti costanti, e il nodo alla fine di ogni tratto ne cambia la durata.
- Di un posizionamento trascini gli arrivi, la fine delle soste e la **velocità limite**, tratteggiata. L'ultimo arrivo si aggancia a dove il ciclo si chiude.
- Il **doppio clic** divide un tratto costante senza cambiare il moto, oppure aggiunge un arrivo. **Canc** toglie, le frecce spostano di poco.
- Se una modifica non è possibile resta l'ultima valida, e si legge perché.
- Togliendo un tratto costante accanto a uno con la stessa velocità, va via l'unione tra i due e resta quella con il tratto successivo.

## 0.60.0 · 2027-01-01

- **Velocità nei nodi** per le leggi a posizioni, comprese quelle delle camme: tra due tratti che proseguono nello stesso verso scegli se fermarti o passare, con una velocità **Automatica** o **Scritta**. Ogni legge di moto si adatta alle velocità ai suoi estremi.
- **Raccorda tutti i nodi** lo fa in un colpo solo. Soste e inversioni restano ferme, e in una traiettoria si passa solo lungo la stessa retta.
- Aggiungendo un nodo, con il doppio clic o con **Aggiungi tratto**, il moto non si ferma più lì.
- **Fissa** tiene anche le velocità nei nodi. I file già salvati non cambiano.

## 0.59.0 · 2027-01-01

- **Posizionamento**, nuovo metodo per motori, attuatori e movimenti voluti: scrivi gli arrivi, le soste e i limiti di velocità e accelerazione, e l'app calcola il tempo più breve con il raccordo scelto.
- Per ogni spostamento si legge quanto dura e se raggiunge la velocità limite. Un attuatore con i limiti dell'asse già scritti parte da quelli.

## 0.58.0 · 2027-01-01

- **Profilo di velocità**, nuovo metodo per motori, attuatori e movimenti voluti di corsoi e leve: scrivi tratti a velocità costante, rampe e raccordi. La velocità a fine tratto è sempre quella con cui parte il successivo, e le posizioni si ricavano.
- **Rampa**: dai l'accelerazione o la durata. I **raccordi** accanto portano l'accelerazione a regime senza scatti, con la legge di moto che scegli.
- **Chiude il ciclo**: un tratto costante adatta la sua durata per ottenere la corsa totale, per esempio un giro.
- I file già salvati non cambiano. Nella finestra Tratti questi profili si vedono soltanto: si modificano dal pannello.

## 0.57.0 · 2026-12-31

- **Controllo degli urti**: nel pannello di un elemento, o di più elementi scelti insieme, scrivi il **Piano** in cui lavora. Quelli sullo stesso piano si controllano tra loro lungo tutto il ciclo.
- In Simula leggi dove si urtano, con un pulsante che ci porta, oppure la distanza minima. Sul foglio i pezzi che si toccano diventano rossi, e l'urto compare anche tra i problemi.
- **Lo scheletro è un ostacolo**, nel pannello Meccanismo: controlla gli stessi elementi anche contro il telaio disegnato o importato da DXF.

## 0.56.0 · 2026-12-31

- **Ricerca da 3 posizioni**, nella sezione Ricerca: disegni uno sportello o un ribaltatore in tre posizioni e l'app propone fino a sei quadrilateri che ce lo portano, già con il motore. Puoi limitare la zona dei supporti e la distanza degli attacchi.
- Le soluzioni che si bloccano, o che andrebbero smontate lungo la corsa, sono scartate. Se basta una cerniera semplice, lo dice.

## 0.55.0 · 2026-12-31

- **Relazione PDF…**, nel menu File: disegno, dati, leggi di moto, risultati e grafici su fogli A4, con le tue note. Scegli che cosa mettere, poi dalla stampa del browser la salvi in PDF.
- **Video dell'animazione**, nel menu File: registra il ciclo in un file video, alla velocità scelta in Simula. Il formato è MP4 dove il browser lo sa scrivere, altrimenti WebM.

## 0.54.0 · 2026-12-31

- **Attrito** nei perni e nelle guide: si accende nel pannello Meccanismo, sotto **Forze**, con i coefficienti e il diametro dei perni. Un punto può avere valori suoi, per esempio un cuscinetto. Se l'attrito impunta il meccanismo, i risultati dicono dove.
- **Smorzatore**, nuovo elemento (tasto N): frena in proporzione alla velocità, con valori separati in chiusura e in apertura. Dati e lucchetti funzionano come nelle molle.
- In Simula il confronto **Senza / Con** attrito e smorzatori, l'energia persa in un ciclo e la potenza media. Le due potenze perse sono anche nel CSV.
- Senza attrito né smorzatori i risultati sono quelli di prima. Il grafico Forza delle molle ora si chiama **Forza di molle e smorzatori**.

## 0.53.0 · 2026-12-31

- **DXF degli ingranaggi**: il file contiene il contorno vero dei denti, a evolvente con angolo di pressione di 20°, sul layer nuovo `INGRANAGGI`. Comprende il raccordo al piede, il sottotaglio sotto 17 denti e le corone interne. Le ruote sono orientate per ingranare, nella posizione mostrata.
- Il resto del file DXF e il disegno sul foglio non cambiano.

## 0.52.0 · 2026-12-31

- **Rimedi**: nell'elenco dei problemi, accanto a quelli che hanno una soluzione chiara c'è un pulsante che la applica, per esempio mettere il motore che manca o completare i 360° di una camma. Il pulsante dice che cosa cambia, e Ctrl+Z torna indietro.
- **Gerarchia**: dal tasto destro su una riga, «Seleziona tutto il ramo».
- **Camme coniugate e a nervatura**: il secondo rullo e il suo percorso hanno un colore e un tratto diversi dal primo.
- **Tablet**: tenendo premuto il dito su una riga dei pannelli compare la sua spiegazione. Sul foglio si apre il menu, anche su iPad, con la voce **Informazioni**.

## 0.51.0 · 2026-12-31

- Due leggi di moto in più, **Trapezia modificata** e **Seno modificato**, per camme, motori, cilindri, attuatori e movimenti voluti. Partono e arrivano senza scatti.
- La trapezia modificata ha l'accelerazione massima più bassa tra le leggi dolci, 4,89 contro 6,28 della cicloidale. Il seno modificato richiede meno coppia per muovere le masse, circa un terzo in meno della cicloidale.

## 0.50.0 · 2026-12-31

- **Salva su file…** nel menu File, con Chrome ed Edge su computer: scrive il progetto in un file del computer e lo tiene collegato. Da lì in poi **Salva** aggiorna il browser e anche il file. Senza un file collegato Salva funziona come prima.
- **Apri file dal computer…** apre un file .motiontrack e lo collega allo stesso modo. **Importa** continua ad aprirne una copia. **Scollega dal file** torna al solo browser.
- Accanto al nome si legge in quale file è salvato il lavoro, o che il file non è aggiornato.
- Se il file è stato cambiato altrove, Salva non lo sovrascrive senza chiederlo.
- Nell'app installata, un file aperto con doppio clic resta collegato: Salva lo aggiorna, dopo il permesso chiesto dal browser.

## 0.49.0 · 2026-12-31

- **Misure bloccate** per cilindri e attuatori lineari: un lucchetto accanto a **lunghezza** e **corsa**, e **Blocca tutte le misure** nel pannello o con il tasto destro.
- Con la lunghezza bloccata il cilindro resta lungo uguale quando trascini: gira, e il suo supporto lo segue. Se il supporto è Fisso si adattano le aste collegate; se non basta la modifica non si fa e si legge perché.
- **Disegnato con** su un cilindro bloccato lo porta dall'altra parte della corsa, senza cambiarne le misure.
- La corsa bloccata non cambia nemmeno con **Fissa**. Per gli attuatori si blocca la **Corsa utile**, anche su guida.

## 0.48.0 · 2026-12-31

- **Molla di torsione** (tasto O): un clic su una cerniera, e spinge un elemento a girare rispetto al telaio o a un altro elemento. Cambia le forze, non il movimento.
- I dati sono **αo** angolo libero, **αmax** freccia massima, **K** rigidezza angolare e **α1** freccia angolare, ognuno con il suo lucchetto. Il verso si sceglie in **Spinge**.
- Girando l'elemento cambia α1 e il braccio fisso resta dov'è. Con α1 bloccata il braccio lo segue.
- **Proposte** trova il valore che tiene il rullo appoggiato alla camma o che riduce coppia e spinta. In Simula c'è il grafico **Coppia delle molle di torsione**.

## 0.47.0 · 2026-12-31

- **Molle** (tasto W) a compressione, a trazione e a gas, tra due punti del meccanismo. Cambiano le forze, non il movimento.
- I dati sono quelli di catalogo: **Lo**, **Lb**, **K** e **f1** a compressione; **Lo**, **P**, **K** e **f1** a trazione; **L1**, **C**, **F** e **I** a gas. Un diagramma mostra la forza e il tratto usato nel ciclo.
- Ogni dato ha un **lucchetto**. Con le lunghezze bloccate la molla non cambia misura quando la trascini: gira, e il suo supporto la segue.
- **Proposte**: il valore che tiene il rullo appoggiato alla camma, o quello che riduce coppia o spinta degli azionamenti.
- In Simula c'è il confronto senza e con le molle, e il grafico **Forza delle molle**. Le molle hanno la loro voce in livelli, **Tipi** e Gerarchia, ed escono in SVG, DXF e CSV.

## 0.46.0 · 2026-12-31

- **Percorso della traiettoria** nella finestra **Tratti**: accanto alle curve X e Y si vede il percorso nel piano, e i suoi punti si trascinano. Si allineano agli altri in orizzontale e in verticale.
- La finestra **Tratti** si sposta trascinandola per la barra e si ridimensiona dai bordi e dagli angoli. Posto e misura restano per la volta dopo; il doppio clic sulla barra la fa riempire.
- Doppio clic su una linea del percorso aggiunge un punto, Canc lo toglie. Un pallino segue il moto con **Avvia**.

## 0.45.0 · 2026-12-31

- **Tratti** (tasto D): una finestra sotto il foglio con le leggi di camme, traiettorie, movimenti voluti e attuatori sullo stesso asse, in fase. Nodi e tratti si trascinano, e si agganciano a quelli delle altre curve.
- Tre viste: **Corsie**, **Sovrapposte** e **Ciclogramma**. Si possono aggiungere i grafici di velocità e accelerazione, e muovere il meccanismo mentre si modifica.
- **Velocità costante** con il suo valore: si scrive in mm/s e si sceglie se adattare la durata, i raccordi o l'arrivo.
- **Raccordi**: il moto arriva alla velocità costante senza urto, usando i tratti accanto oppure una parte del tratto stesso. I file già salvati si comportano come prima.
- Avvisi nuovi quando un raccordo supera l'alzata scritta, piega una traiettoria o la velocità salta tra due tratti.

## 0.44.0 · 2026-12-29

- **Taglia** (tasto X), nell'Editor e nello scheletro: un clic toglie il tratto di linea, arco o cerchio tra due incroci. In rosso si vede prima quale sparisce.
- Gli estremi tagliati restano legati alla geometria che li taglia. Quote e vincoli ancora validi si conservano; se qualcuno cade, si legge prima quanti e poi quali.
- Con **Taglia** due figure sovrapposte diventano un contorno solo.

## 0.43.0 · 2026-12-29

- **Contorno automatico**: nel pannello di un'asta scrivi la **Larghezza** e l'elemento si disegna in misura, con le estremità tonde. Segue la lunghezza, e l'asta si modifica come prima.
- **Contorno disegnato**: nell'Editor scegli linee, archi e cerchi e spunta **Fa parte del contorno**. Si quotano come le altre geometrie, e i giri interni sono vuoti.
- **Massa dal contorno**: con spessore e materiale la massa si calcola da sola. Baricentro e inerzia sono quelli della forma vera, con fori e asole tolti.
- Cambia un risultato: se una parte da DXF ha una massa scritta, ora è distribuita sul suo contorno e non più tra i punti. Forze e coppie possono variare.
- Gli elementi senza contorno si disegnano e si calcolano come prima.

## 0.42.0 · 2026-12-29

- **Parti da DXF**: **Parte da DXF…** apre nell'Editor il disegno di una parte. Metti fori e asole sui suoi centri, e con Fine la parte arriva sul foglio con il suo contorno.
- **Contorno su un elemento che c'è già**: nell'Editor, **Importa DXF…** e poi **Allinea…** per portare due punti del disegno sui fori dell'elemento.
- Il contorno si muove con l'elemento anche in Simula ed esce in SVG e DXF. Da **Mostra** si torna alla vista schematica.
- Un elemento con il contorno non si allunga sul foglio: la forma si cambia nell'Editor. Gli elementi senza contorno funzionano come prima.
- **Allinea…** c'è anche per le geometrie importate nello scheletro.

## 0.41.0 · 2026-12-29

- **DXF nello scheletro**: **Importa DXF…** porta nello scheletro le geometrie di un disegno CAD. Prima di importare scegli layer, unità e posizione, e vedi le dimensioni.
- **Riferimenti a cui agganciarsi**: le geometrie importate si eliminano una per una, si spostano e si ruotano. Aste e cerniere si agganciano a estremi, centri, punti medi e incroci.
- **Rendi quotabile**: trasforma quelle che scegli in geometrie dello scheletro, da quotare e vincolare. Niente viene riconosciuto o vincolato in automatico.
- Il resto dello scheletro e dell'Editor funziona come prima.

## 0.40.0 · 2026-12-29

- **Lo sfondo non si perde più**: dopo Salva e una ricarica della pagina l'immagine spariva, e salvando di nuovo si perdeva anche dal progetto.
- **Una bozza per ogni scheda**: due schede aperte non si sovrascrivono più. Le bozze non salvate delle schede chiuse si ritrovano in **File → Progetti…**. Se un progetto è stato salvato da un'altra scheda, Salva crea una copia.
- **Memoria del browser piena**: un avviso resta visibile finché le modifiche non sono al sicuro, con il pulsante per esportare il file.
- **Masse più corrette**: un punto lungo l'asta non cambia più le forze, e un corpo con più punti pesa come una piastra. **Coppie e reazioni dei progetti con masse su questi corpi cambiano.**
- **Aste allineate**: nel parallelogramma e nei casi simili le reazioni non mostrano più valori enormi e la coppia non ha più un falso avvallamento. Una nota nei risultati spiega che cosa si esclude.
- **Camme con tratti brevi**: il massimo dell'accelerazione era fino al 13% più basso del vero con tratti di 3°, e nullo con 2°. Ora lo scarto è sotto l'1%.
- **Più motori**: il ciclo comune si trova anche quando è lungo, e un avviso dice se non esiste o se le velocità sono troppo diverse.
- **Se il meccanismo non parte** l'errore dice quale azionamento e perché, invece di parlare sempre di punto morto.
- **Trascinamento più veloce** nei meccanismi con molti punti.
- Corretto un errore in Simula con le camme a doppio rullino senza stelo.

## 0.39.0 · 2026-12-29

- **Informazioni al passaggio del mouse**: fermandosi su un valore, una scelta, una casella o un risultato, un riquadro dice che cosa significa e che cosa cambia. Per le scelte spiega le voci dell'elenco.
- **Anche sul foglio e nell'Editor**: su un punto, un'asta, un cilindro, una camma o un altro elemento compaiono misure, vincoli, collegamenti ed eventuali problemi. In Simula ci sono i valori dell'istante, come velocità e accelerazione.
- Si disattivano da **Mostra**, «Informazioni al passaggio del mouse». La scelta resta in questo browser.

## 0.38.3 · 2026-12-29

- **Motore dell'attuatore più chiaro**: è un blocco nero con una «M», al posto del rettangolo azzurro. Vale per l'attuatore tra due punti e per quello su guida.
- Il nome del punto d'attacco passa a sinistra quando a destra coprirebbe il motore.

## 0.38.2 · 2026-12-29

- **Attuatore o cilindro con i due attacchi a telaio**: ora un errore lo nomina e dice come rimediare. Prima, con le camme ricavate da un movimento voluto, gli errori parlavano solo delle camme.
- **Tempi liberi per ciò che non è collegato alle camme ricavate**: un attuatore, un cilindro o un motore che muove una parte separata può avere una durata diversa dal giro della camma.
- Se invece è collegato e la durata non va bene, l'errore dice quale azionamento è e quanto dura.

## 0.38.1 · 2026-12-29

- **Simula funziona anche con il motore su un albero vuoto**, per esempio quando porta solo la puleggia di una cinghia che muove le camme. Prima il foglio restava fermo senza spiegazioni.
- In questo caso l'angolo di manovella parte da 0° nella posizione disegnata, perché non c'è un'asta da cui misurarlo.
- Se la simulazione si ferma per un errore del programma, ora un messaggio lo dice.

## 0.38.0 · 2026-12-28

- **Frecce aumenta e diminuisci** nei campi dei valori: un clic cambia di 1 mm, e tenendo premuto si ripete. Ci sono nei pannelli, nell'Editor, nello scheletro e nei dati degli ingranaggi.
- Con Maiusc il passo è dieci volte più lungo, con Alt dieci volte più corto. Dentro il campo valgono anche i tasti ↑ e ↓.
- Anche gradi, giri e newton vanno di 1. Secondi e kg vanno di 0,1, il modulo di 0,5, i denti restano interi.
- Nelle tabelle dei tratti le frecce compaiono sul campo in uso.
- I passi di seguito sullo stesso campo si annullano con un solo Ctrl+Z.

## 0.37.0 · 2026-12-28

- **Percorso dell'asse del rullo**: su ogni camma, a disco o lineare, una linea a tratto e punto mostra la curva che il centro del rullo percorre rispetto alla camma. Gira o trasla con lei, in Disegno e in Simula.
- Nelle camme a nervatura e coniugate ce n'è una per ogni rullo. Con raggio rullo 0 la curva è il profilo stesso, e non si ripete.
- Si nasconde dal menu **Mostra**. Se è visibile entra anche nell'SVG e nel DXF, qui sul layer a parte `CAMME_ASSE_RULLO`.

## 0.36.0 · 2026-12-28

- **Blocca il raggio base**, nel pannello della camma e nel menu del tasto destro: il valore resta quello qualunque cosa sposti. Nelle camme lineari vale per l'altezza base.
- Trascinando il cedente lungo la guida il rullo resta alla sua distanza dalla camma; di lato cambia solo il disassamento. Spostando il supporto della camma il cedente la segue.
- Se il cedente non può arrivare a quel raggio la modifica non si fa, e un messaggio dice quale camma la ferma.
- Da bloccato il valore si legge soltanto: per cambiarlo si toglie il blocco. **Proponi il raggio base** dice il valore ma non lo applica.

## 0.35.0 · 2026-12-28

- **Tasto destro nella Gerarchia**: su una riga apre gli stessi comandi che l'elemento ha sul foglio. Con più elementi scelti la selezione resta, e i comandi valgono per tutti.
- Ci sono anche i comandi della riga: isola, livello, nascondi o mostra.
- Righe che sul foglio non hanno un menu loro: l'**albero** mette o toglie il motore, il **motore** e l'**attuatore** si tolgono, da una **ruota** si toglie il suo centro.
- **Elimina** toglie solo l'elemento della riga, non il ramo che porta. Se va via anche altro, la voce lo dice prima.

## 0.34.0 · 2026-12-28

- **Pulegge e ruote dentate si montano su alberi e supporti che ci sono già**: non ne portano più uno con sé. Nel vuoto un messaggio dice di mettere prima il supporto; su un supporto vuoto nasce l'albero.
- **Montata su**, nel pannello di ogni ruota, elenca tutti gli alberi del disegno: scegliendone uno la ruota ci passa, anche su un altro supporto. Prima bisognava eliminare la trasmissione e ridisegnarla.
- **L'interasse degli ingranaggi lo danno modulo e denti**, che non si adattano più al posto dei supporti. Disegnandoli si scrivono prima i dati, e si legge l'interasse e quale supporto si sposta.
- Si sposta il supporto senza **Fisso**. Se sono fissi tutti e due la modifica è rifiutata, e il messaggio dice quale interasse serve.
- **Cambia modulo e denti insieme** permette un altro rapporto anche tra due supporti fissi, se l'interasse resta quello.
- Passando a **corona interna** i denti restano quelli scritti e cambia l'interasse. Se la corona non ha più denti della ruota vicina la modifica è rifiutata.
- Eliminando una trasmissione, o togliendone un centro, restano sul foglio i supporti e anche gli alberi vuoti.
- Nell'**Editor** un centro nuovo si aggiunge solo su un supporto che c'è già.
- I progetti di prima si aprono come erano.

## 0.33.0 · 2026-12-28

- **Trasmissioni flessibili e ingranaggi hanno un livello loro**: si sceglie dal loro pannello, con le stesse spunte di aste e cilindri. Prima seguivano gli elementi collegati e non si potevano nascondere da soli.
- Sul foglio e nell'SVG prendono il **colore** del livello, e nella finestra Livelli contano tra gli elementi. **Un livello per meccanismo** li porta con quello che muovono.
- Nella **Gerarchia** il quadratino sulla riga di una ruota sposta tutta la trasmissione. Spostando un ramo la trasmissione resta dov'è, perché ne unisce più di uno, e un messaggio lo dice.
- Se una modifica cambia o toglie una trasmissione nascosta, un avviso dice quale.
- I progetti di prima si aprono con la stessa vista: ogni trasmissione riceve i livelli degli elementi che collega.

## 0.32.1 · 2026-12-28

- Corretto: due elementi su supporti **sovrapposti** con il vincolo **Fisso** non si potevano calettare, perché il programma credeva che una cerniera si spostasse. Ora i due supporti diventano uno solo, nello stesso posto e ancora fisso. Vale anche per gli elementi quotati del tutto.

## 0.32.0 · 2026-12-28

- **Scelta dell'albero mentre disegni**: se il supporto porta già altri alberi, accanto all'asta nuova compare **Albero nuovo** o **Calettata su AL1**. Si può ignorare: l'asta resta su un albero folle suo.
- Anche **pulegge e ruote dentate** chiedono su quale albero andare, se il supporto ne porta più di uno. Prima andavano da sole su quello con il motore.
- Indicando un albero nella domanda, sul foglio si **evidenzia** con tutto quello che porta.
- **Simboli**: perno pieno per gli alberi con moto, bianco per quelli folli. Se un supporto porta più alberi si vedono tutti i nomi, e quelli folli hanno il bordo a trattini.
- Lo strumento **Motore** non toglie più il motore che trova: dice che l'albero ne ha già uno. Su una cerniera mobile tra due aste non mette più il motore a una delle due.
- **Rifiuti più chiari**: un collegamento non ammesso dice che cosa hai scelto e dove va l'elemento. Nel manuale c'è la tabella «Chi si collega con chi».
- Prima di togliere un supporto o una guida il programma **elenca tutto quello che va via** e aspetta conferma, anche con un secondo Canc.
- Corretto: Esc subito dopo aver aperto un menu dal foglio lasciava il menu aperto.

## 0.31.1 · 2026-12-28

- Trascinando un'asta calettata gira anche la **camma** sullo stesso albero: la fase avanza dello stesso angolo e il cedente si porta alla nuova alzata, con lo stesso raggio base. Prima la camma restava ferma e il suo angolo con l'asta cambiava.
- Fa eccezione la camma ricavata da un movimento voluto, che resta legata alla posizione disegnata.

## 0.31.0 · 2026-12-28

- **Gerarchia**, nella barra a sinistra: chi è collegato a chi, dal supporto all'albero agli elementi. Un clic sceglie l'elemento sul foglio, e viceversa. C'è anche la ricerca per nome.
- Ogni ramo si può **isolare**, **spostare in un livello** o **nascondere**; **Mostra tutto** riporta la vista intera. Cambia solo quello che si vede, mai il calcolo.
- **Pannello del supporto**: un elenco per ogni albero, con motore, elementi calettati e ruote. Accanto al nome c'è scritto se l'albero è **folle** o con moto.
- **Angolo bloccato** tra elementi calettati: trascinando un elemento gira tutto l'albero. L'angolo di uno solo si scrive nel pannello dell'albero. Prima trascinare una punta lo cambiava.
- Il **rullo folle** di una trasmissione, o tenditore, ha un albero folle suo, come tutto quello che gira sul telaio. Due trasmissioni sullo stesso centro vuoto stanno su un albero solo e il moto passa.
- I movimenti e le forze dei progetti di prima non cambiano.

## 0.30.1 · 2026-12-28

- **Supporto a telaio** e **Corsoio su guida**, usati su un punto che lo è già, lo selezionano soltanto. Prima lo toglievano, con motore, camme e attuatore.
- Se una modifica toglie un supporto, l'avviso nomina anche le **camme** che vanno via con lui.
- Una **camma** disegnata sul supporto di una manovella non la fa più sparire dal foglio: ha un corpo suo, calettato sullo stesso albero.
- Se il supporto porta più alberi, scegli **su quale va la camma**, o un albero nuovo. Un messaggio dice con che cosa gira e se è stato aggiunto un motore.
- Nei progetti in cui la manovella era già sparita, ridisegnala dal supporto e calettala sull'albero della camma.

## 0.30.0 · 2026-12-28

- **Trasmissioni e ingranaggi prendono il moto anche dal meccanismo**: da un bilanciere, da una leva spinta da un cilindro, da un elemento con un movimento voluto. Prima serviva sempre un motore su uno degli alberi.
- **Movimento voluto su un albero condotto**: si ricava il motore a monte, anche attraverso più stadi.
- La trasmissione è un vincolo vero del calcolo: due manovelle ingranate possono chiudere un cinque aste con un motore solo, e se una trasmissione blocca il meccanismo l'errore lo dice.
- La coppia e la potenza di un motore comprendono quelle che le trasmissioni chiedono al suo albero. Nel CSV c'è una colonna sola per la coppia di ogni motore.
- Collegando un albero mosso dal meccanismo a uno che aveva un motore, quel motore va via e un messaggio lo dice.
- La catena del moto comincia con «Meccanismo» quando non parte da un motore. In Simula girano anche le ruote di un albero vuoto.
- I movimenti e le forze dei progetti di prima non cambiano.

## 0.29.0 · 2026-12-28

- **Supporti e guide sono elementi**: si mettono anche nel vuoto, hanno un pannello e un filtro, e restano sul foglio se elimini quello che portano. Nei Risultati la reazione sul telaio è accanto al supporto.
- **L'albero è un elemento**, con un pannello suo: supporto, elementi calettati, ruote, motore e catena del moto. Può essere vuoto: un'asta disegnata dal suo supporto lo ritrova, con il motore.
- Lo strumento **Motore** funziona anche su un supporto vuoto. Eliminando un'asta o una camma il motore resta sull'albero.
- **Un motore può seguirne un altro**: stesso comando, anche al contrario, ma ognuno con la sua coppia. Sul foglio si legge «M2 = M1». Sostituisce i motori con lo stesso nome, che sommavano le coppie come se fossero uno solo.
- **Nomi unici** per motori, alberi e altri elementi: scrivere un nome già usato non collega più niente, e un messaggio dice che cosa fare.
- Una **trasmissione** passa anche da un albero intermedio senza elementi.
- I progetti di prima si aprono con gli stessi movimenti. I file salvati da questa versione non si aprono con quelle precedenti.

## 0.28.0 · 2026-12-28

- **Filtro per tipo**: il menu **Tipi**, in basso a destra, mostra o nasconde aste, alberi, motori, cilindri, attuatori, camme, trasmissioni, ingranaggi, guide e movimenti voluti. **Solo** lascia un tipo soltanto.
- Il numero accanto a ogni tipo **seleziona** tutti i suoi elementi.
- Il filtro si somma ai livelli e vale anche in Simula, nei risultati, nei grafici, in SVG e DXF. Il calcolo comprende sempre tutto.
- Se una modifica cambia o toglie elementi nascosti dal filtro, un avviso dice quali.

## 0.27.0 · 2026-12-28

- **Collegamenti completi**: ogni pannello elenca anche albero, trasmissioni e rinvii. Senza niente di selezionato c'è l'elenco degli **alberi**.
- **Catena del moto** in una riga, per esempio «M1 → AL1 → T1 (×0,5) → AL2»: si vede da dove arriva il moto e con quale rapporto.
- **Nuovi simboli**: l'albero è un perno pieno con una tacca verso ogni elemento calettato, un anello bianco segnala un elemento folle, l'arco del motore distingue rotazione, avanti e indietro e posizioni. Gli ingranaggi hanno i denti.
- **Un significato per colore**: blu quello che muove, arancione la selezione, magenta carichi e movimento voluto. Le traiettorie usano blu e arancione per ultimi.
- **Sigle** sul foglio per motori, alberi, camme, trasmissioni, cilindri e attuatori. Si nascondono da **Mostra**.
- Il **motore** su una cerniera con più elementi folli chiede quale albero muovere. Prima sceglieva da solo.
- Se togliendo una cerniera spariscono un motore o il centro di una trasmissione, il pannello lo dice prima e un messaggio lo conferma.
- Una **camma** nello stesso corpo di un'asta lo dice, invece di «gira da solo».
- Una trasmissione che parte da un albero già mosso dal meccanismo non consiglia più un motore di troppo.
- I punti dopo Z si chiamano AA, AB: A1 e C1 restano ad attuatori e cilindri. Un elettrocilindro nuovo si chiama A1, non C1. I nomi già salvati non cambiano.

## 0.26.0 · 2026-12-28

- **Ingranaggi** (I) tra due o più alberi, con **modulo** e **numero di denti**. Due ruote esterne girano al contrario; un rinvio in mezzo rimette lo stesso verso.
- L'**interasse** lo fissano i denti. Se li cambi le ruote si spostano da sole con quello che c'è montato, e il pannello dice prima quali. Il vincolo **Fisso** tiene fermo un centro.
- **Corona interna**: la ruota vicina ci gira dentro, nello stesso verso. Scegliendola i denti si adattano e i centri restano dove sono.
- Trascinata sul foglio, una ruota gira attorno a quella vicina restando a contatto.
- Più stadi in cascata, anche insieme a una cinghia: cambiando il primo gli altri seguono.
- **Editor** degli ingranaggi: aggiungi ruote, cambia modulo e denti, quota la direzione tra i centri.
- Si disegnano circonferenze di testa e primitive, non i denti. Gioco, rendimento e spinta sui perni non sono calcolati.
- Nuovo meccanismo pronto: riduttore a due stadi.

## 0.25.0 · 2026-12-28

- **Trasmissione flessibile** (B), cinghia o catena, tra due o più alberi: un motore solo muove più camme e cinematismi, ognuno alla sua velocità. Un clic sul centro che muove, uno su quello mosso.
- I **diametri** danno i rapporti. Se la cinghia passa **fuori** dalla puleggia l'albero gira al contrario. Un centro senza niente montato fa da rinvio o tenditore.
- Pulegge e cinghia sono in scala, con lunghezza e angoli di avvolgimento. Se si toccano o la cinghia non può passare, un errore lo dice.
- **Editor** della trasmissione: aggiungi centri, quota le posizioni e cambia i diametri con il meccanismo in trasparenza. Quello che è montato su un centro lo segue.
- Si possono mettere più trasmissioni in cascata. Un albero trascinato non ha un motore suo: se lo aveva, un messaggio dice quale va via.
- Il ciclo dura finché tutti gli alberi tornano alla partenza; un avviso segnala i rapporti che lo allungano molto.
- La coppia del motore comprende quella di tutti gli alberi, secondo il rapporto. Slittamento e tiro sui perni non sono calcolati.
- Nuovo meccanismo pronto: biella e camma con un motore solo.

## 0.24.0 · 2026-12-28

- **Alberi con nome**: ogni asta o camma che gira su una cerniera a telaio sta su un albero, AL1, AL2 e così via. Gli elementi sullo stesso albero sono **calettati**: girano insieme, con l'angolo disegnato, anche senza motore.
- Si sceglie dal pannello con **Calettato su**, dal tasto destro, o con **Un solo albero** se selezioni la cerniera o più elementi con lo stesso centro. **Rendi folle** li separa.
- Un albero ha un centro solo e al massimo un motore. Se calettando se ne incontrano due, resta quello dell'albero scelto e un messaggio dice quale va via.
- Il motore è dell'albero: se elimini l'elemento a cui l'avevi dato, passa a un altro calettato con lui.
- Scrivere il nome di un albero che c'è già non caletta niente. **Duplica** crea un albero nuovo.
- Nei progetti salvati gli elementi con la stessa cerniera restano folli, come prima.

## 0.23.0 · 2026-12-28

- **Nell'Editor anche il secondo punto di un'asta è libero**: si trascina ovunque e si quota in orizzontale e in verticale. Prima restava sull'asse X. Il primo punto è l'origine e non si muove.
- L'inclinazione si salva con l'elemento e non lo gira sul foglio. A un'asta semplice basta ancora la lunghezza.
- Se quoti altri punti rispetto agli assi serve anche l'inclinazione dei primi due, per esempio con **Orizzontale**: il pannello dell'Editor lo dice.
- I progetti salvati si aprono uguali. Dove le quote usavano l'asse X compare il vincolo Orizzontale tra i primi due punti, che ora si può togliere.
- Togliendo il punto di origine dal foglio restano le quote orizzontali e verticali tra gli altri punti.

## 0.22.0 · 2026-12-28

- **Nell'Editor e nello scheletro il mouse funziona come sul foglio**: trascinando dal vuoto si sceglie con un riquadro, con Maiusc si aggiunge alla selezione. Prima si spostava la vista.
- La vista si sposta con Spazio e trascinamento o con il tasto centrale, e su tablet con due dita, che fanno anche lo zoom.
- Più geometrie scelte si trascinano insieme. Se un punto è fermo per quote e vincoli non si deforma niente: un messaggio dice quale.
- Eliminando una selezione che comprende i due punti di riferimento dell'elemento, quelli restano e il resto va via. Prima non si eliminava niente.
- Spostare la vista con il tasto centrale a metà di un'asta o di una linea non la conclude più, anche sul foglio.

## 0.21.0 · 2026-12-27

- **Un motore per più cinematismi**: i motori hanno un nome, e quelli con lo stesso nome sono uno solo. Giri, verso e legge si cambiano una volta per tutti, anche tra assi e meccanismi diversi.
- Tre camme sullo stesso asse con tre motori si collegano in un passaggio: senza niente di selezionato, **Un solo motore** nel pannello fa scegliere quale resta. Posizione, fase e legge di ogni camma non cambiano.
- Un albero può girare al contrario del suo motore, o tornare ad averne uno separato.
- Nei Risultati, nel grafico e nel CSV coppia e potenza di un motore in comune sono la somma dei suoi alberi.
- **Duplica** lascia la copia sullo stesso motore, e lo dice. Prima ne creava uno nuovo.
- Portando un albero sull'asse di un altro con un motore diverso, un messaggio lo segnala.
- I messaggi lunghi restano visibili più a lungo.

## 0.20.0 · 2026-12-27

- **Griglia a righe** al posto dei punti, con una riga più marcata ogni 10, 50, 100… mm secondo lo zoom.
- Ogni riga è una posizione di aggancio. Prima, ad alcuni ingrandimenti, i punti ne mostravano solo una su due.

## 0.19.0 · 2026-12-27

- **Finestra Livelli** (L) al posto della sezione nella palette: resta sul foglio mentre lavori, si sposta trascinandone il titolo e si apre anche in Simula.
- **Un colore per ogni livello**, sugli elementi del foglio e nell'SVG. Un elemento in più livelli visibili ne alterna i colori; con un livello solo il disegno resta com'era.
- Il numero di elementi di un livello li seleziona tutti.
- **Scheletro in primo piano**: dalla sezione Scheletro o dal menu Mostra passa sopra gli elementi, sotto le traiettorie. Questa scelta e quella di nasconderlo si salvano nel progetto. Da nascosto non entra più nel DXF.

## 0.18.1 · 2026-12-27

- Spostando più elementi con una camma, anche solo dai suoi punti, si sposta tutta la camma. Prima il suo riferimento nascosto restava indietro.
- Se nella selezione c'è una cerniera con il vincolo **Fisso** non si deforma più il resto: un messaggio dice quale cerniera la tiene ferma, e **Togli Fisso** nel pannello le libera tutte insieme.
- Maiusc e clic seguiti subito da un trascinamento non aprono più l'Editor.

## 0.18.0 · 2026-12-27

- **Palette a scomparsa**, come in Pneutrack: un clic sulla sezione già aperta della barra a sinistra la nasconde, un clic su una sezione qualsiasi la riapre. La scelta resta salvata nel browser.
- Nascondendo o riaprendo la palette il disegno resta fermo sullo schermo, con lo stesso ingrandimento.

## 0.17.0 · 2026-12-27

- **Menu del tasto destro**: sul foglio apre i comandi adatti a punto, asta, cilindro, asola, camma, selezione di più elementi o foglio vuoto. C'è anche in Simula, nell'Editor e nello scheletro.
- Dal menu si comincia un'asta o un cilindro nel punto scelto, e si prendono le aste coperte da altri elementi.
- Le voci che portano via anche altro lo dicono prima.
- Mentre si disegna, il clic destro interrompe come Esc. Prima poteva concludere l'asta in corso.

## 0.16.0 · 2026-12-27

- **Novità dentro l'app**: un clic sul numero di versione accanto al nome, o **File → Novità…**, apre l'elenco delle modifiche di ogni versione, con quella in uso segnata.
- Dopo un aggiornamento le novità si aprono da sole, una volta.

## 0.15.0 · 2026-12-27

- **Traiettoria voluta**: un punto libero segue un percorso nel piano e si ricavano insieme due azionamenti, motori, cilindri o attuatori, oppure due camme sullo stesso albero.
- Il percorso è a tratti dritti, ognuno con la sua legge e con eventuali soste, oppure una curva continua che passa per le posizioni senza fermarsi. Le posizioni si scrivono in X e Y o si prendono dal foglio.
- «Fissa» riduce i due comandi a leggi proprie, con lo scarto del punto.
- Più camme sullo stesso albero si vedono tutte: di quelle coperte resta il contorno tratteggiato.
- Con più azionamenti uno può restare fermo per tutto il ciclo.
- Due meccanismi pronti: punta su traiettoria con due motori, traiettoria con due camme.

## 0.14.0 · 2026-12-27

- **Frecce della tastiera** in Disegno: spostano gli elementi selezionati di 1 mm, con Maiusc di 10 mm, con Alt di 0,1 mm. Quote, vincoli e cerniere con il vincolo Fisso valgono come nel trascinamento.
- Più passi di seguito si annullano con un solo Ctrl+Z.
- Con più elementi selezionati il trascinamento li sposta tutti insieme anche afferrandoli da una cerniera. Prima la selezione si perdeva e si muoveva solo la cerniera.
- **Duplica** mette le copie nel livello attivo, non più in quelli degli originali.

## 0.12.0 · 2026-12-27

- Alzata delle camme con leva oscillante in gradi della leva o in millimetri al rullo, a scelta. Cambiando unità i valori si convertono e il profilo resta uguale.
- Il pannello di queste camme riporta l'alzata massima in tutte e due le unità.

## 0.11.0 · 2026-12-27

- **Camma dal movimento voluto**: si impone il movimento di un corsoio o di una leva a valle e il profilo si ricava, anche attraverso altre aste. Vale per tutte le camme a disco mosse da un motore a rotazione continua.
- I tratti si scrivono in gradi di camma, su 360°. Il profilo si aggiorna quando cambiano movimento o misure, e si rimette in moto per controllare che l'uscita sia quella chiesta.
- «Proponi il raggio base» cerca il più piccolo che rispetta angolo di pressione e sottotaglio, per ogni camma a disco.
- «Fissa» trasforma la camma ricavata in una legge a tratti modificabile, con lo scarto.
- Un meccanismo pronto: camma dal movimento voluto.

## 0.10.0 · 2026-12-27

- **Movimento voluto**: si scrive il movimento di un corsoio o di una leva, a tratti di tempo e posizione, e si ricava il motore, il cilindro o l'attuatore che lo produce. Le posizioni si possono prendere dal foglio.
- «Comandato da» sceglie per ogni azionamento tra legge propria e movimento voluto. «Fissa» trasforma il risultato in una legge propria.
- Per un cilindro pneumatico si ottengono corsa e tempi, con lo scarto massimo dal movimento voluto.
- **Attuatore lineare** (X): su guida, per muovere un corsoio, oppure tra due punti come elettrocilindro. Va in più posizioni e ha limiti facoltativi di corsa, velocità, accelerazione e spinta.
- Motori con legge a posizioni, oltre alla rotazione continua e al moto avanti e indietro.
- Avvisi per posizioni irraggiungibili, punti morti e limiti superati.
- Grafico della velocità di cilindri e attuatori. Posizione, velocità e accelerazione degli azionamenti nel CSV.
- Tre meccanismi pronti: leva con attuatore, sollevatore a posizioni, corsoio a posizioni.

## 0.9.0 · 2026-12-27

- Camme: strumento Camma (E), dal centro di rotazione al cedente. Muovono una punteria su guida, anche disassata, o una leva oscillante con il rullo in punta; si scambiano dal pannello.
- Camme a disco di quattro tipi: rullo, rullo in gola, a nervatura tra due rulli (detta anche a verme), coniugate con due rulli.
- Camme lineari di tre tipi, su una piastra che trasla: rullino singolo, rullino in cava, doppio rullino.
  Il tipo si sceglie con lo strumento e si cambia dal pannello.
- Legge di alzata a tratti: gradi, alzata e legge di moto di ognuno. Il profilo si ricava da lì e si aggiorna subito.
- Raggio base, raggio del rullo e punto di partenza; angolo di pressione, raggio minimo del profilo, avvisi di sottotaglio e di impuntamento.
- Spinta della camma sul cedente, con avviso dove si staccherebbe; per i tipi che guidano nei due versi, la spinta su ognuno dei due lati. Grafici di alzata, angolo di pressione e spinta.
- Profilo della camma nel DXF, sul layer CAMME, e nell'SVG. Alzata e angolo di pressione nel CSV.
- Legge polinomiale 3-4-5, anche per motori alternati e cilindri.
- Otto meccanismi pronti con camme, almeno uno per tipo.

## 0.8.0 · 2026-12-27

- Via Blocca e Sblocca: contano solo quote e vincoli. Un elemento senza quote si ridimensiona sul foglio, uno vincolato del tutto non cambia forma, uno vincolato in parte cambia solo dove è libero.
- L'ambiente per quotare un elemento si chiama **Editor** (Q o doppio clic). Quote e vincoli si mettono, si cambiano e si tolgono solo lì.
- Trascinando sul foglio le quote non cambiano più valore: si muove quello che resta libero, e la costruzione segue.
- Nel pannello le misure libere si scrivono e ridimensionano, senza diventare quote. Quelle determinate da quote e vincoli si leggono soltanto.
- Un elemento vincolato si può eliminare intero. I suoi punti e le sue asole quotati si tolgono dall'Editor.
- Per le cerniere a telaio il vincolo **Fisso** sostituisce Blocca posizione.
- I progetti di prima si aprono uguali: gli elementi bloccati ricevono le quote che mancano.

## 0.6.1 · 2026-12-27

- Le traiettorie stanno sempre in primo piano: aste, cilindri, guide, nomi e quote non le coprono più, sul foglio e nell'SVG. Sopra restano solo il punto che le percorre e la sua velocità.

## 0.6.0 · 2026-12-27

- Livelli (L): gruppi di elementi da mostrare o nascondere, in Disegno e in Simula. Cambiano solo la vista, il calcolo comprende sempre tutto il foglio.
- Un elemento può stare in più livelli insieme e si vede se almeno uno è visibile. I punti seguono gli elementi che uniscono.
- «Un livello per meccanismo» divide da solo i meccanismi non collegati tra loro. «Solo» isola un livello con un clic.
- I livelli nascosti si possono lasciare in trasparenza. Non si selezionano, non si agganciano e non compaiono in misure, risultati e grafici.
- Se una modifica cambia anche un elemento nascosto, un avviso dice quale. Canc non elimina i punti che servono a elementi nascosti.

## 0.5.3 · 2026-12-27

- Collegamenti: il pannello di aste, cilindri, asole e punti elenca a che cosa sono legati. Passando su una riga il punto e gli elementi si evidenziano sul foglio.
- Ogni collegamento si toglie dalla sua riga senza eliminare niente e senza cambiare misure, quindi anche tra elementi bloccati.
- Canc su una cerniera che unisce più aste prima le separa. Premuto di nuovo elimina il punto.
- Tra due punti sovrapposti si trascina quello dell'elemento scelto, e i nomi non si coprono più.

## 0.5.2 · 2026-12-27

- Canc su un punto con una cerniera a telaio o una guida toglie prima il vincolo, e le aste restano. Premuto di nuovo elimina il punto.
- Nel pannello del punto ci sono due pulsanti: uno toglie la cerniera o la guida, l'altro elimina il punto e dice quali elementi vanno via con lui.

## 0.5.1 · 2026-12-27

- Corretto: unendo una cerniera a telaio a un altro punto sparivano le guide di tutti i corsoi del foglio.
- Un corsoio non si unisce più a una cerniera a telaio o a un altro corsoio: perdeva la guida senza avviso.
- La guida resta disegnata per tutta la corsa anche quando il meccanismo non è calcolabile, per esempio con un'asta sciolta sul foglio.
- Il corsoio lungo un'asta resta sulla sua guida quando si spostano gli elementi, e la guida copre tutta la corsa anche oltre l'asta.

## 0.5.0 · 2026-12-27

- Scheletro di riferimento: punti, linee, polilinee, assi, circonferenze, archi, rettangoli e poligoni regolari, con quote e vincoli.
- Si modifica solo nel suo ambiente. Sul foglio resta sotto il meccanismo, senza poter essere scelto o spostato.
- Aste, cerniere, corsoi e punti si agganciano allo scheletro; una guida posata su una sua linea ne prende la direzione.
- Vincoli nuovi, anche per gli elementi: concentriche e simmetrici. Raggi quotabili come diametro. Arco, rettangolo e poligono di costruzione.
- Lo scheletro è nel DXF, sul layer SCHELETRO, e nell'SVG.

## 0.4.0 · 2026-12-27

- App installabile da Chrome, Edge e Safari: si apre in una finestra sua e funziona anche senza rete.
- I file .motiontrack si aprono con doppio clic nell'app installata, dove il browser lo consente.
- Icona propria e avviso quando è pronta una versione nuova.

## 0.3.0 · 2026-12-27

- Asole nelle leve, diritte o ad arco, con il perno che scorre e si ferma agli estremi.
- Ambiente per quotare un elemento: distanze, angoli, raggi, vincoli, linee e cerchi di costruzione, fori e asole.
- Blocco della forma di un elemento e della posizione di una cerniera a telaio.
- Angolo tra due aste e distanza tra due punti, da scrivere nel pannello.
- Meccanismo pronto «Leva con asola», già quotato e bloccato. Asole nel DXF.

## 0.2.0 · 2026-12-27

- Cilindri con corsa, tempi e legge di moto; più cilindri in sequenza; motori anche avanti e indietro.
- Carichi, masse e peso: coppia e potenza dei motori, spinta dei cilindri, reazioni nelle cerniere e nelle guide.
- Ricerca di quadrilateri e biella-manovella a partire da una traiettoria disegnata.
- Varianti dello stesso meccanismo, con confronto nel disegno, nei grafici e nei risultati.
- Angolo di trasmissione, con avviso sotto 40°.
- Immagine di sfondo con scala, esportazione DXF.
- Tre meccanismi pronti nuovi: sollevatore, pressa a ginocchiera, cilindri in sequenza.
- Lo specchio inverte anche il verso dei motori.

## 0.1.0 · 2026-12-26

- Prima versione: disegno di manovellismi piani, simulazione cinematica, grafici, nove meccanismi pronti, salvataggio ed esportazione.
