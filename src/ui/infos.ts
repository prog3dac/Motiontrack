/**
 * Testi delle informazioni al passaggio del mouse: che cosa significa ogni valore e ogni voce di una scelta.
 * Non dipende dal browser: `hover.ts` legge dal pannello di che valore si tratta e chiede qui la spiegazione.
 * Un campo nuovo ha bisogno della sua riga: lo controlla `test/informazioni.test.ts`.
 */

/** `field` numero o testo da scrivere, `choice` elenco, `check` casella, `value` valore che si legge, `button` pulsante */
export type AskKind = "field" | "choice" | "check" | "value" | "button";
export interface InfoAsk {
  kind: AskKind;
  label: string;
  unit?: string;
  /** id e titolo del pannello in cui sta */
  panel?: string;
  /** ultimo titolo di sezione sopra il valore */
  section?: string;
}
type Rule = [kinds: string, label: RegExp, text: string, where?: { unit?: string; panel?: RegExp; section?: RegExp }];

/** vale la prima regola che corrisponde: le più precise stanno sopra */
const RULES: Rule[] = [
  // --- nomi
  ["field", /^Nome dell'albero$/, "Sigla dell'albero, diversa da tutte le altre. Per far girare insieme più elementi non serve lo stesso nome: si usa «Calettato su»."],
  ["field", /^Nome del motore$/, "Sigla del motore, diversa da tutte le altre. Per dare a due motori lo stesso comando si usa «Comando»."],
  ["field", /^Nome$/, "Nome del progetto: è anche quello dei file esportati.", { panel: /Meccanismo/ }],
  ["field", /^Nome/, "Nome scritto sul foglio, nei risultati e nei file esportati. Due elementi dello stesso tipo non possono avere lo stesso nome."],

  // --- sfondo
  ["field", /^[XY]$/, "Posizione sul foglio dell'angolo in alto a sinistra dell'immagine.", { panel: /Immagine di sfondo/ }],
  ["field", /^Larghezza$/, "Larghezza dell'immagine sul foglio. L'altezza la segue, in proporzione. Se conosci una distanza dell'immagine conviene «Imposta la scala».", { panel: /Immagine di sfondo/ }],
  ["field", /^Opacità$/, "Quanto l'immagine è visibile, dal 5 al 100%. Più è bassa, meglio si legge il disegno."],
  ["field", /^Distanza$/, "Distanza reale tra i due punti scelti: l'immagine si ingrandisce o si riduce di conseguenza.", { panel: /Immagine di sfondo/ }],

  // --- punti
  ["field value", /^X$/, "Posizione orizzontale sul foglio, positiva verso destra. È anche quella di partenza in Simula. Cambiarla modifica le misure libere degli elementi collegati."],
  ["field value", /^Y$/, "Posizione verticale sul foglio, positiva verso l'alto. È anche quella di partenza in Simula. Cambiarla modifica le misure libere degli elementi collegati."],
  ["choice", /^Vincolo$/, "Come si può muovere il punto."],
  ["check", /^Fisso: /, "La cerniera non si sposta né trascinandola né cambiando altre misure. Il moto non cambia: un supporto è fermo comunque."],
  ["field", /^Direzione guida$/, "Inclinazione della guida rispetto all'orizzontale, positiva in senso antiorario. 0° è orizzontale, 90° verticale."],
  ["check", /^Mostra traiettoria e grafico$/, "Disegna il percorso del punto e ne riporta posizione, velocità e accelerazione nel grafico e nei Risultati. Non cambia il calcolo."],
  ["field", /^Forza X$/, "Forza costante sul punto in orizzontale, positiva verso destra. Serve per coppie, spinte e reazioni: non cambia il moto."],
  ["field", /^Forza Y$/, "Forza costante sul punto in verticale, positiva verso l'alto. Un peso appeso è negativo. Serve per coppie, spinte e reazioni: non cambia il moto."],
  ["field", /^Resistenza$/, "Forza che si oppone sempre al movimento del punto, come un attrito o una lavorazione. Non può essere negativa."],
  ["field", /^Massa$/, "Massa concentrata nel punto. Dà inerzia e, se il peso è attivo, una forza verso il basso.", { panel: /Punto|Corsoio/ }],
  ["choice", /^Materiale$/, "Sceglie la densità per calcolare la massa. Per un materiale che non c'è scrivi la densità."],
  ["field", /^Densità$/, "Massa di un metro cubo di materiale. L'acciaio è attorno a 7850 kg/m³."],
  ["value", /^Massa$/, "Calcolata da contorno, spessore e densità. Per scriverla a mano togli lo spessore."],
  ["field", /^Massa$/, "Massa dell'elemento, da cui dipendono inerzia e peso. 0 la trascura. Non cambia il moto, solo le forze."],

  // --- molle
  ["field value", /^Lo lungh\. libera$/, "Lunghezza della molla scarica. Non cambia quando sposti gli attacchi, a meno che sia bloccata solo f1."],
  ["field value", /^f1 freccia$/, "Di quanto la molla è schiacciata, o allungata, rispetto a Lo nella posizione disegnata. Segue gli attacchi. Se la scrivi si sposta il supporto della molla."],
  ["field value", /^L1 lungh\. libera$/, "Lunghezza della molla a gas con lo stelo tutto fuori. È la distanza tra gli attacchi sul foglio: se la scrivi si sposta il supporto. Bloccata, la molla resta lunga uguale anche trascinandola."],
  ["field", /^Lb lungh\. minima$/, "Lunghezza a pacco, o minima di lavoro. Se nel ciclo la molla va sotto compare un avviso."],
  ["field", /^K rigidezza$/, "Quanto cambia la forza per ogni millimetro di corsa."],
  ["field", /^P precarico$/, "Forza che serve per cominciare ad allungare la molla di trazione. Oltre Lo la forza è P + K × allungamento."],
  ["field", /^C corsa$/, "Corsa dello stelo. Chiusa del tutto la molla è lunga L1 − C."],
  ["field", /^F forza$/, "Forza con lo stelo tutto fuori."],
  ["field", /^I incremento$/, "Quanto aumenta la forza a fine corsa, in percentuale di F. Di solito 20-30%."],
  ["value", /^(Margine su Lb|Corsa usata|Forza a fine corsa)$/, "Quanto la molla è lontana dai suoi limiti nel ciclo."],
  ["value", /^Contatto minimo camma$/, "La spinta più bassa tra camma e rullo nel ciclo. Se è negativa il rullo si stacca."],
  ["value", /^Forza$/, "Forza della molla nella posizione disegnata."],

  // --- aste, corpi e asole
  ["field value", /^Lungh\. alla partenza$/, "Distanza tra i due attacchi nella posizione disegnata, da cui si misurano le posizioni della tabella."],
  ["field value", /^Lungh\. chiuso$/, "Distanza tra i due attacchi con lo stelo tutto dentro. La lunghezza massima è questa più la corsa."],
  ["field value", /^Lungh\. aperto$/, "Distanza tra i due attacchi con lo stelo tutto fuori. La lunghezza minima è questa meno la corsa."],
  ["value", /^(Asta|Corpo) /, "Ampiezza dell'oscillazione, cioè l'angolo tra i due estremi. Gli elementi che fanno giri completi non compaiono.", { section: /Oscillazione/ }],
  ["field value", /^(Lunghezza .+–.+|(Asta|Corpo) .*)$/, "Distanza tra i centri delle due cerniere. Cambiandola le altre aste restano uguali e il meccanismo si riassesta; se non si chiude resta la misura di prima."],
  ["field value", /^Inizio lungo /, "Centro del primo estremo dell'asola, misurato lungo la base dell'elemento. Cambiandolo si sposta tutta l'asola."],
  ["field value", /^Inizio di lato$/, "Distanza del primo estremo dell'asola dalla base dell'elemento. 0 la mette sull'asse."],
  ["field value", /^.+ lungo .+–.+$/, "Posizione del punto misurata lungo la base dell'elemento, a partire dalla prima delle due cerniere.", { panel: /Asta|Corpo|Meccanismo/ }],
  ["field value", /^.+ di lato$/, "Distanza del punto dalla base dell'elemento, positiva a sinistra guardando dalla prima alla seconda cerniera."],
  ["field", /^Larghezza$/, "Larghezza del pezzo, con le estremità tonde attorno ai punti. Il contorno segue la lunghezza e non cambia il moto. 0 torna alla vista schematica.", { section: /^Contorno$/ }],
  ["field value", /^Larghezza$/, "Larghezza dell'asola, cioè il diametro del perno che ci scorre. Serve al disegno: la corsa del perno dipende dall'interasse."],
  ["field value", /^Interasse$/, "Distanza tra i centri dei due estremi dell'asola: è la corsa disponibile per il perno."],
  ["field value", /^Raggio$/, "Raggio della linea media dell'asola ad arco."],
  ["field value", /^Apertura$/, "Angolo tra i due estremi dell'asola ad arco, visto dal suo centro. Meno di 180°."],
  ["choice", /^Forma( dell'asola)?$/, "Asola diritta, oppure ad arco attorno a un altro punto dello stesso elemento."],
  ["field value", /^Angolo di (?!pressione)/, "Angolo dell'elemento rispetto al primo dell'albero, in senso antiorario. Resta bloccato mentre l'albero gira."],
  ["field value", /^Angolo$/, "Inclinazione dell'elemento nella posizione disegnata, rispetto all'orizzontale e in senso antiorario. Cambiandola il meccanismo si porta lì, con le stesse misure."],
  ["field value", /^Da .* a /, "Angolo tra i due elementi, positivo in senso antiorario. Cambiandolo si muove il meccanismo: le aste restano uguali."],
  ["field", /^Distanza$/, "Distanza tra i due punti. Cambiandola si muove il meccanismo, con le aste uguali; tra due supporti si sposta il secondo."],
  ["value", /^Orizzontale$/, "Distanza tra i due punti misurata in orizzontale."],
  ["value", /^Verticale$/, "Distanza tra i due punti misurata in verticale."],
  ["value", /^Elemento$/, "Asta o corpo in cui è ricavata l'asola."],
  ["value", /^Perni$/, "Punti di altri elementi che scorrono in questa asola."],
  ["value", /^Telaio /, "Distanza tra i due supporti. Si cambia spostandoli, o scegliendoli insieme e scrivendo la distanza."],

  // --- cilindri e attuatori
  ["choice", /^Tipo$/, "Come si comanda la distanza tra i due attacchi.", { panel: /Cilindro|Attuatore/ }],
  ["field", /^Corsa$/, "Angolo tra i due estremi del moto alternato. Con il segno meno parte in senso orario.", { unit: "°" }],
  ["field", /^Corsa$/, "Di quanto lo stelo esce o rientra rispetto alla posizione disegnata."],
  ["choice", /^Disegnato con$/, "Posizione dello stelo nel disegno, che è quella di partenza. Decide se la prima corsa allunga o accorcia il cilindro."],
  ["field", /^Attesa$/, "Tempo fermo prima dell'andata, da 0 a 3600 s. Serve a mettere in sequenza più movimenti."],
  ["field", /^Andata$/, "Durata della prima corsa. Più è breve, più crescono velocità, accelerazione e forze d'inerzia."],
  ["field", /^Sosta$/, "Tempo fermo in fondo alla corsa, prima del ritorno. Può essere 0."],
  ["field", /^Ritorno$/, "Durata della corsa di ritorno alla posizione disegnata."],
  ["field", /^Sosta finale$/, "Tempo fermo a fine ciclo, prima che ricominci. Serve anche a dare a più movimenti la stessa durata."],
  ["choice", /^(Legge di moto$|Legge del tratto )/, "Come cambia la velocità lungo la corsa. A parità di tempo cambiano velocità massima, accelerazione e strappi."],
  ["field", /^Corsa utile$/, "Corsa massima dell'asse, dal suo catalogo. Facoltativa: vuota non si controlla, superata dà un avviso."],
  ["field", /^Velocità$/, "Velocità massima dell'asse, dal suo catalogo. Facoltativa: vuota non si controlla, superata dà un avviso.", { unit: "mm/s" }],
  ["field", /^Accelerazione$/, "Accelerazione massima dell'asse, dal suo catalogo. Facoltativa: vuota non si controlla, superata dà un avviso."],
  ["field", /^Spinta$/, "Spinta massima dell'asse, dal suo catalogo. Facoltativa, e si controlla solo se ci sono dei carichi."],

  // --- alberi e motori
  ["choice", /^Calettato su$/, "Albero su cui è fissato l'elemento. Gli elementi dello stesso albero girano insieme, con l'angolo tra loro bloccato."],
  ["choice", /^Caletta qui$/, "Fissa su questo albero un elemento che ora gira per conto suo sullo stesso centro."],
  ["choice", /^Un solo albero$/, "Riunisce gli elementi su un albero solo. Un albero ha un solo motore: gli altri vanno via."],
  ["choice", /^Un solo comando$/, "Il motore scelto tiene il suo comando e gli altri lo seguono. Restano motori separati, ognuno con la sua coppia."],
  ["choice", /^Comando$/, "Un motore può avere un comando suo, o seguirne un altro: stesso moto, ma coppia e potenza restano le sue."],
  ["check", /^Gira al contrario di /, "Stesso comando del motore seguito, con il verso opposto."],
  ["check", /^Moss[oa] da un motore$/, "Mette sull'albero un motore a 30 g/min, o lo toglie. Ogni motore è un azionamento: ne serve uno per grado di libertà."],
  ["choice", /^Moto$/, "Che movimento fa il motore."],
  ["field", /^Velocità$/, "Giri al minuto del motore, sempre positivi: il verso si sceglie sotto. Decide la durata del ciclo; la forma delle traiettorie non cambia.", { unit: "g/min" }],
  ["choice", /^Verso$/, "Senso di rotazione visto sul foglio."],
  ["value", /^Moto$/, "Chi fa girare l'albero, dal motore in poi. Il numero dopo una trasmissione dice quanti giri fa l'albero per ogni giro di quello prima; con il meno il verso si inverte."],

  // --- movimenti voluti e tabelle dei tratti
  ["choice", /^Comandato da$/, "Con «Legge propria» si scrive il moto dell'azionamento. Con un movimento voluto si ricava da quello che deve fare l'elemento a valle."],
  ["choice", /^(Primo|Secondo) azionamento$/, "Uno dei due azionamenti ricavati dalla traiettoria. Ne servono due dello stesso genere: due tra motori, cilindri e attuatori, oppure due camme a disco."],
  ["choice", /^Azionamento da ricavare$/, "Motore, cilindro, attuatore o camma che deve produrre questo movimento. Senza, il movimento resta scritto ma non comanda niente."],
  ["choice", /^Percorso$/, "Come il punto va da una posizione alla successiva."],
  ["field", /^Velocità costante/, "Velocità nella parte a velocità costante del tratto. In una camma vale ai giri attuali del motore: se li cambi, cambia in proporzione. Se poi sposti il tratto si ricalcola."],
  ["choice", /^Per ottenerla cambia$/, "Che cosa si adatta quando scrivi la velocità. Il resto della legge non cambia."],
  ["choice", /^Raccordi$/, "Dove la velocità sale da zero al valore costante, e torna a zero. Cambiando scelta la velocità resta uguale e si adatta la durata."],
  ["field", /^Raccordo interno/, "Parte del tratto usata per avviarsi, e altrettanta per fermarsi, dove il raccordo sta dentro. Da 0 a 50%: con 0 c'è un urto."],
  ["button", /^Modifica nel grafico/, "Apre la finestra dei tratti: le leggi di camme e movimenti in fase, da modificare trascinando."],
  ["button", /^Adatta i tratti accanto$/, "Dà ai raccordi la durata che porta alla velocità del tratto senza superare le posizioni scritte."],
  ["button", /^Separa i raccordi in tratti$/, "I raccordi interni diventano tratti a sé, da trascinare e modificare come gli altri. Il moto cambia pochissimo."],
  ["field", /^Tempo del tratto /, "Durata del tratto, in secondi. La somma dei tratti è la durata del ciclo."],
  ["field", /^Gradi del tratto /, "Rotazione della camma in questo tratto. In tutto fanno 360°: allungandolo si accorcia il successivo."],
  ["field", /^Corsa del tratto /, "Di quanto avanza la piastra in questo tratto."],
  ["field", /^Alzata a fine tratto /, "Di quanto il cedente si è alzato alla fine del tratto, rispetto al raggio o all'altezza base. Uguale al tratto prima vuol dire sosta."],
  ["field", /^Posizione a fine tratto /, "Posizione alla fine del tratto, misurata da quella disegnata. Uguale al tratto prima vuol dire sosta. L'ultima chiude il ciclo: 0, o giri interi per una rotazione."],
  ["field", /^X a fine tratto /, "Spostamento in orizzontale dalla posizione disegnata, alla fine del tratto. L'ultimo deve essere 0."],
  ["field", /^Y a fine tratto /, "Spostamento in verticale dalla posizione disegnata, alla fine del tratto. L'ultimo deve essere 0."],
  ["value", /^Ricava$/, "Azionamenti che si calcolano da questo movimento."],

  // --- camme
  ["choice", /^Tipo( di camma)?$/, "Come la camma tocca il cedente, e se lo trattiene anche al ritorno.", { panel: /Camma|Elementi/ }],
  ["choice", /^Cedente$/, "Il pezzo mosso dalla camma."],
  ["field value", /^Raggio base$/, "Distanza del profilo dal centro quando l'alzata è zero. Più grande: angolo di pressione più basso e meno rischio di sottotaglio, ma più ingombro. Cambiandolo si sposta il cedente."],
  ["field value", /^Altezza base$/, "Altezza del profilo sulla guida della piastra quando l'alzata è zero. Cambiandola si sposta il cedente."],
  ["check", /^Blocca (il raggio|l'altezza) base$/, "Tiene fermo questo valore qualunque cosa si sposti: si adatta la posizione del cedente. Finché è bloccato si legge soltanto."],
  ["field", /^Raggio base 2$/, "Raggio base della seconda camma coniugata. Da qui si ricava la distanza tra i due rulli, o l'angolo tra i bracci."],
  ["field", /^Spessore$/, "Spessore del pezzo. Con il contorno e il materiale dà la massa, che allora non si scrive più. 0 torna alla massa scritta.", { section: /^Contorno$/ }],
  ["field", /^Spessore$/, "Spessore della nervatura. Con il diametro dei rulli dà la distanza tra i loro centri."],
  ["field", /^Raggio rullo$/, "Raggio del rullo del cedente; 0 per una punta. Se è più grande della curvatura del profilo c'è sottotaglio."],
  ["field", /^Parte da$/, "Punto della legge in cui si trova la camma nella posizione disegnata. Cambiandolo la camma gira, o il profilo si sposta sulla piastra."],
  ["choice", /^Avanza verso$/, "Verso in cui si muove la piastra leggendo i tratti dal primo all'ultimo."],
  ["choice", /^Alzata in$/, "Unità in cui si scrive l'alzata di una leva. Cambiandola i valori si convertono e il profilo resta uguale."],
  ["value", /^Alzata( massima)?$/, "Massimo spostamento del cedente rispetto al raggio base. Per una leva è scritto sia in gradi sia in millimetri al rullo."],
  ["value", /^Disassamento$/, "Distanza della guida del cedente dal centro della camma. Cambia l'angolo di pressione tra salita e discesa. Si modifica spostando il cedente di lato."],
  ["value", /^Lunghezza della leva$/, "Distanza tra la cerniera della leva e il centro del rullo."],
  ["value", /^Angolo di pressione$/, "Angolo tra la spinta della camma e il movimento del rullo, nel punto peggiore. Meglio sotto 30° per una punteria e 45° per una leva: oltre, il cedente può impuntarsi."],
  ["value", /^Raggio minimo profilo$/, "Curvatura più stretta del profilo. «Sottotaglio» vuol dire che il rullo è troppo grande e il profilo vero non darebbe la legge scritta: serve un rullo più piccolo o un raggio base più grande."],
  ["value", /^Distanza tra i rulli$/, "Distanza tra i centri dei due rulli del cedente. È fissa: è una misura da costruire."],
  ["value", /^Angolo tra i bracci$/, "Angolo tra i due bracci della leva che portano i rulli."],
  ["value", /^Spessore reale$/, "Spessore minimo e massimo della nervatura. Si assottiglia dove la spinta è inclinata, per restare a contatto con entrambi i rulli. Sotto la metà di quello scritto compare un avviso."],
  ["value", /^Un giro$/, "Durata di un giro della camma, data dalla velocità del motore."],
  ["value", /^Corsa del cedente$/, "Differenza tra la posizione più alta e la più bassa del cedente nel ciclo."],

  // --- trasmissioni e ingranaggi
  ["choice", /^Motrice$/, "Centro da cui arriva il moto. Cambiandola il motore si sposta su quell'albero e le velocità restano uguali."],
  ["field", /^Modulo$/, "Diametro primitivo diviso per i denti: dice quanto sono grandi i denti ed è uguale per tutte le ruote del treno. Cambiandolo cambiano gli interassi e i supporti si spostano."],
  ["field", /^Denti/, "Numero intero, da 6 a 2000. Il rapporto dipende dai denti: 20 su 40 dimezza i giri. Cambiandoli cambia l'interasse e un supporto si sposta. Sotto 17 denti c'è rischio di sottotaglio."],
  ["choice", /^Dentatura/, "Denti all'esterno o all'interno della ruota."],
  ["field", /^Diametro$/, "Diametro su cui lavora la cinghia; per una catena quello primitivo. Il rapporto dipende dai diametri: da 40 a 80 mm i giri si dimezzano."],
  ["choice", /^Cinghia/, "Da che parte la cinghia passa attorno alla puleggia: decide il verso di rotazione."],
  ["choice", /^Montata su/, "Albero su cui sta la ruota. Scegliendone un altro la ruota ci passa e l'albero scelto resta dov'è."],
  ["value", /^Lunghezza della cinghia$/, "Sviluppo della cinghia attorno a tutte le pulegge, sui diametri scritti. È teorico: per l'acquisto scegli la misura di catalogo più vicina e adatta un interasse."],
  ["value", /^Diametro primitivo$/, "Modulo per denti. Due ruote ingranano quando le loro circonferenze primitive si toccano."],
  ["value", /^Interasse /, "Distanza tra i centri delle due ruote, fissata da modulo e denti: metà somma dei diametri primitivi, o metà differenza con una corona."],
  ["value", /^Velocità$/, "Velocità e verso di questo albero: si ricavano dal motore e dai rapporti."],
  ["value", /^Giri per ogni giro della motrice$/, "Rapporto di trasmissione. Sotto 1 l'albero va più piano della motrice, sopra 1 più veloce."],
  ["value", /^Avvolgimento$/, "Angolo della puleggia toccato dalla cinghia. Più è grande, meglio la cinghia trascina; un tenditore lo aumenta."],

  // --- meccanismo
  ["value", /^Tipo$/, "Famiglia del meccanismo, riconosciuta da aste, cerniere e guide."],
  ["value", /^Gradi di libertà$/, "Movimenti indipendenti del meccanismo. Serve un azionamento per ognuno; con 0 è bloccato."],
  ["value", /^Azionamenti$/, "Motori, cilindri e attuatori che muovono il meccanismo. Devono essere tanti quanti i gradi di libertà."],
  ["check", /^Il peso agisce verso il basso$/, "Aggiunge il peso di tutte le masse, con 9,81 m/s². Toglilo se il meccanismo lavora in un piano orizzontale."],

  // --- risultati
  ["value", /^Ciclo$/, "Tempo dopo cui il meccanismo torna alla posizione di partenza e il movimento si ripete."],
  ["value", /^Corsa del motore$/, "Angolo tra i due fine corsa: la manovella non fa il giro completo e il motore inverte."],
  ["value", /^Corsa del perno$/, "Tratto di asola percorso dal perno nel ciclo."],
  ["value", /^Margine all'inizio$/, "Quanto manca al perno per toccare il primo estremo dell'asola. Vicino a 0 il perno rischia di urtare."],
  ["value", /^Margine alla fine$/, "Quanto manca al perno per toccare il secondo estremo dell'asola. Vicino a 0 il perno rischia di urtare."],
  ["value", /^Corsa( \S+)?$/, "Distanza, o angolo, tra le due posizioni estreme raggiunte nel ciclo."],
  ["value", /^Posizioni$/, "Posizione minima e massima nel ciclo, misurate da quella disegnata."],
  ["value", /^Lunghezza$/, "Distanza minima e massima tra i due attacchi nel ciclo."],
  ["value", /^Punto morto /, "Angolo di manovella in cui il corsoio si ferma e inverte. Lì una spinta sul corsoio non fa girare la manovella."],
  ["value", /^Velocità max/, "Velocità più alta del punto nel ciclo."],
  ["value", /^Velocità massima$/, "Valore più alto nel ciclo, senza segno, e dove cade: in gradi di manovella o in secondi."],
  ["value", /^(Accelerazione massima|Acceler\. max)/, "Valore più alto nel ciclo, senza segno. Le forze d'inerzia crescono con questa: a velocità doppia diventa quattro volte tanto."],
  ["value", /^Ingombro X × Y$/, "Larghezza e altezza della traiettoria del punto. Non comprende le dimensioni dei pezzi."],
  ["value", /^(Minimo|Trasmissione min)$/, "Angolo di trasmissione più basso nel ciclo. A 90° la spinta passa tutta; sotto 40° il meccanismo spinge male e può incepparsi."],
  ["value", /^Coppia (massima|max)$/, "Coppia più alta richiesta al motore nel ciclo, dai carichi e dalle masse scritti. Attriti e rendimenti non ci sono: per scegliere il motore lascia un margine."],
  ["value", /^Coppia su /, "Coppia più alta che la trasmissione porta a questo albero. Serve per scegliere cinghia o ruote."],
  ["value", /^Potenza massima$/, "Potenza più alta richiesta all'azionamento nel ciclo: coppia per velocità, senza attriti e rendimenti."],
  ["value", /^Spinta massima$/, "Forza più alta che la camma dà al cedente, perpendicolare al profilo.", { section: /^Camma/ }],
  ["value", /^Spinta minima$/, "Forza più bassa tra camma e cedente. Se è negativa il cedente si stacca: serve una molla più forte o una camma che lo trattiene."],
  ["value", /^Spinta sull'altro /, "Forza più alta sul contatto opposto, quello che tira indietro il cedente."],
  ["value", /^Spinta /, "Forza più alta richiesta nel ciclo, dai carichi e dalle masse scritti. Attriti non compresi."],
  ["value", /^Tiro massimo$/, "Forza più alta con cui lo stelo tira, invece di spingere."],
  ["value", /^Supporto /, "Forza più alta che il supporto scarica sul telaio. Serve per scegliere cuscinetti e fissaggi."],
  ["value", /^Cerniera /, "Forza più alta sul perno tra gli elementi. Serve per dimensionare perno e boccole."],
  ["value", /^Guida di /, "Forza più alta tra corsoio e guida, perpendicolare alla guida."],

  // --- viste e livelli
  ["check", /^Griglia$/, "Mostra le righe della griglia. L'aggancio funziona anche a griglia nascosta."],
  ["check", /^Aggancio alla griglia/, "I punti si posano sulle righe della griglia, il cui passo segue lo zoom."],
  ["check", /^Traiettorie$/, "Percorsi dei punti con la spunta «Mostra traiettoria e grafico»."],
  ["check", /^Percorso dell'asse del rullo/, "Linea a tratto e punto che il centro del rullo percorre rispetto alla camma. Da nascosta non entra in SVG e DXF."],
  ["check", /^Nomi dei punti$/, "Lettere accanto a cerniere e punti."],
  ["check", /^Sigle di motori/, "Riquadri con le sigle: M motori, AL alberi, T trasmissioni, K camme, C cilindri, A attuatori."],
  ["check", /^Lunghezze delle aste$/, "Misura accanto a ogni asta, in Disegno."],
  ["check", /^Vettori velocità/, "Frecce della velocità sui punti con traiettoria. Quella massima del ciclo è lunga 70 pixel, uguale per tutti."],
  ["check", /^Carichi$/, "Frecce delle forze scritte nei pannelli dei punti."],
  ["check", /^Immagine di sfondo$/, "Mostra l'immagine da ricalcare, senza toglierla dal progetto."],
  ["check", /^Colori dei livelli/, "Ogni elemento prende il colore del suo livello. Serve con almeno due livelli."],
  ["check", /^Elementi nascosti in trasparenza$/, "Quello che livelli e filtri nascondono si vede appena, ma non si può toccare."],
  ["check", /^Informazioni al passaggio del mouse$/, "Questo riquadro. La scelta resta in questo browser."],
  ["check", /^(Scheletro di riferimento|Mostra sul foglio)$/, "Mostra lo scheletro. Da nascosto non aggancia e non entra in SVG e DXF."],
  ["check", /^(Scheletro in primo piano|In primo piano)$/, "Disegna lo scheletro sopra gli elementi."],
  ["check", /^Traiettoria chiusa$/, "Il punto torna alla partenza e ripete il percorso. Senza spunta il percorso ha un inizio e una fine."],
  ["check", /./, "Mostra o nasconde questo livello. Il calcolo comprende sempre tutto il foglio.", { panel: /^layer-menu-body/ }],
  ["check", /./, "Mostra o nasconde tutti gli elementi di questo tipo. Il calcolo comprende sempre tutto il foglio.", { panel: /^kind-menu-body/ }],
  ["check", /./, "Mette la selezione in questo livello, o la toglie. Un elemento può stare in più livelli e si vede se almeno uno è visibile.", { section: /^Livelli$/ }],

  // --- simulazione
  ["choice", /^Velocità della simulazione$/, "Quanto va veloce l'animazione rispetto al vero. I risultati non cambiano."],
  ["choice", /^Grandezza del grafico$/, "Che cosa disegna il grafico lungo il ciclo."],
  ["choice", /^Esempi$/, "Apre un meccanismo pronto in un foglio nuovo. Ctrl+Z torna a quello di prima."],

  // --- Editor e scheletro
  ["field", /^Lati$/, "Numero di lati del prossimo poligono, da 3 a 24."],
  ["check", /^Fa parte del contorno/, "La geometria diventa un bordo dell'elemento, sul foglio e in Simula. Quando i bordi si chiudono danno il pieno; un giro interno è un vuoto."],
  ["check", /^Asse o costruzione/, "Disegna la geometria a tratto e punto. Gli agganci restano gli stessi."],
  ["field", /^(Orizzontale|Verticale) /, "Quota misurata lungo un solo asse dell'Editor."],
  ["field", /^Diametro /, "Quota del diametro. Dalla casella accanto alla quota si può passare al raggio."],
  ["field", /^Raggio /, "Quota del raggio."],
  ["field", /^Angolo /, "Quota dell'angolo tra le due linee, in gradi."],
  ["field", /^Distanza /, "Quota della distanza tra i due elementi. La modifica è rifiutata se le altre quote non la permettono."],
  ["field", /^Lunghezza /, "Quota della lunghezza della linea."],

  // --- pulsanti che non si spiegano da soli
  ["button", /^Apri Editor$/, "Quote e vincoli di questo elemento. Vale anche il doppio clic sul foglio."],
  ["button", /^Inverti attacchi$/, "Scambia l'attacco della camicia con quello dello stelo. Le misure restano uguali."],
  ["button", /^Imponi movimento$/, "Scrivi come deve muoversi questo elemento, e il programma ricava motore, cilindro, attuatore o camma."],
  ["button", /^Imponi traiettoria$/, "Scrivi le posizioni per cui deve passare il punto, e il programma ricava i due azionamenti."],
  ["button", /^Proponi il raggio base$/, "Cerca il raggio base più piccolo senza avvisi su angolo di pressione e sottotaglio, e sposta il cedente. Non conosce il diametro dell'albero."],
  ["button", /^Fissa /, "Trasforma il comando ricavato in una legge propria, che si può ritoccare, e toglie il movimento voluto."],
  ["button", /^Aggiungi tratto$/, "Divide in due un tratto della tabella, senza cambiare la durata totale."],
  ["button", /^Rendi folle$/, "Mette l'elemento su un albero suo: gira libero, senza seguire questo."],
  ["button", /^Muovi con un attuatore lineare$/, "Mette sul corsoio un asse elettrico che segue una tabella di posizioni."],
  ["button", /^Unisci in un corpo rigido$/, "Blocca tra loro le aste e i punti scelti: si muovono come un pezzo solo."],
  ["button", /^Aggiungi (un altro|un) albero$/, "Mette su questo supporto un albero vuoto, pronto per un motore, una ruota o un'asta."],
  ["button", /^Cambia modulo e denti insieme/, "Per avere un altro rapporto lasciando lo stesso interasse, o scegliere tutto prima di spostare i supporti."],
  ["button", /^Aggiungi una ruota$/, "Mette una ruota in fondo al treno: poi fai clic sul suo supporto."],
  ["button", /^Aggiungi un centro$/, "Mette un'altra puleggia nella trasmissione: poi fai clic sul suo supporto."],
  ["button", /^Salva come variante$/, "Conserva una copia del meccanismo com'è ora, nello stesso progetto."],
  ["button", /^(Confronta|Togli confronto)$/, "Mostra la variante tratteggiata sul foglio e nel grafico, con i valori affiancati nei Risultati."],
  ["button", /^Imposta la scala/, "Scegli due punti dell'immagine e scrivi la loro distanza reale."],
  ["button", /^Un livello per meccanismo$/, "Divide il livello in cui stai disegnando: ogni gruppo di elementi collegati riceve il suo."],
];

export function infoFor(a: InfoAsk): string | null {
  const label = a.label.trim().replace(/\s+/g, " ");
  for (const [kinds, re, text, where] of RULES) {
    if (!kinds.split(" ").includes(a.kind) || !re.test(label)) continue;
    if (where?.unit !== undefined && where.unit !== a.unit) continue;
    if (where?.panel && !where.panel.test(a.panel ?? "")) continue;
    if (where?.section && !where.section.test(a.section ?? "")) continue;
    return text;
  }
  return null;
}

/** voci degli elenchi: il browser non dice quale si sta indicando nell'elenco aperto, quindi si spiegano insieme prima */
const OPTIONS: [RegExp, string][] = [
  [/^Mobile/, "libero nel piano, collegato solo agli altri elementi"],
  [/^Cerniera a telaio/, "supporto fermo attorno a cui si gira"],
  [/^Corsoio su guida fissa/, "scorre in linea retta su una guida del telaio"],
  [/^Corsoio lungo /, "scorre lungo quell'asta, che si muove"],
  [/^Perno nell'asola /, "scorre dentro l'asola e si ferma ai suoi estremi"],
  [/^Cicloidale/, "parte e arriva senza strappi"],
  [/^Polinomiale 3-4-5/, "come la cicloidale, con massimi un po' più bassi"],
  [/^Armonica/, "accelerazione più bassa, ma già presente alla partenza"],
  [/^Trapezia/, "un terzo del tempo accelera, un terzo va costante, un terzo frena"],
  [/^Velocità costante/, "parte e si ferma di colpo"],
  [/^Sosta$/, "l'elemento resta fermo"],
  [/^Rotazione continua/, "gira sempre nello stesso verso, a giri costanti"],
  [/^Avanti e indietro/, "va e torna di un angolo scelto, con i suoi tempi"],
  [/^A posizioni/, "segue una tabella di tempi e angoli"],
  [/^Antiorario/, "contrario alle lancette dell'orologio"],
  [/^Orario/, "come le lancette dell'orologio"],
  [/^Cilindro pneumatico/, "va da un fine corsa all'altro, con corsa e tempi"],
  [/^Attuatore lineare/, "asse elettrico: si ferma in qualsiasi posizione, con una tabella"],
  [/^Stelo dentro/, "la prima corsa allunga"],
  [/^Stelo fuori/, "la prima corsa accorcia"],
  [/^Rullo$/, "rullo sul bordo del disco; serve una molla che lo tenga a contatto"],
  [/^Rullo in gola/, "il rullo corre in una gola, guidato nei due versi"],
  [/^A nervatura/, "due rulli stringono una nervatura del disco, senza molla"],
  [/^Coniugate/, "due camme e due rulli: una spinge all'andata, l'altra al ritorno"],
  [/^Rullino singolo/, "appoggia sul profilo della piastra; serve una molla"],
  [/^Rullino in cava/, "corre in una cava della piastra, guidato nei due versi"],
  [/^Doppio rullino/, "due rullini stringono una nervatura della piastra, senza molla"],
  [/^Punteria/, "scorre in linea retta"],
  [/^Leva oscillante/, "oscilla attorno a una cerniera a telaio"],
  [/^Gradi della leva/, "l'alzata resta in gradi se cambi la lunghezza della leva"],
  [/^Millimetri al rullo/, "misurati lungo l'arco del rullo"],
  [/^Diritta/, "il perno scorre in linea retta rispetto all'elemento"],
  [/^Arco con centro/, "il perno scorre lungo un arco attorno a quel punto"],
  [/^Esterna/, "due ruote esterne girano al contrario l'una dell'altra"],
  [/^Interna/, "la ruota vicina gira dentro la corona, nello stesso verso"],
  [/^Nei tratti accanto$/, "i tratti prima e dopo portano alla velocità: questo è costante dall'inizio alla fine"],
  [/^Dentro il tratto$/, "il tratto parte e si ferma da solo, e la velocità è costante nella parte centrale"],
  [/^La durata del tratto$/, "corsa e raccordi restano uguali; il tempo si prende dal tratto accanto"],
  [/^I raccordi interni$/, "durata e corsa restano uguali"],
  [/^(L'arrivo del tratto|La posizione di arrivo)$/, "la durata resta uguale e cambia la corsa"],
  [/^Dentro/, "lato normale: gira nello stesso verso delle altre"],
  [/^Fuori/, "la cinghia preme dall'esterno: gira al contrario"],
  [/^Tratti dritti/, "in linea retta, fermandosi a ogni posizione"],
  [/^Curva continua/, "passa per tutte le posizioni senza fermarsi"],
  [/^Suo$/, "il motore ha il comando scritto qui"],
  [/^Segue /, "stesso moto di quel motore, con coppia propria"],
  [/^Legge propria/, "il moto è quello scritto nel suo pannello"],
  [/^Movimento voluto/, "il moto si ricava da quello dell'elemento a valle"],
  [/^Posizione X/, "coordinata orizzontale dei punti con traiettoria"],
  [/^Posizione Y/, "coordinata verticale dei punti con traiettoria"],
  [/^Velocità X/, "parte orizzontale della velocità, con il segno"],
  [/^Velocità Y/, "parte verticale della velocità, con il segno"],
  [/^Velocità \[/, "velocità dei punti con traiettoria, senza segno"],
  [/^Accelerazione \[/, "accelerazione dei punti con traiettoria, senza segno"],
  [/^Angolo aste/, "inclinazione di ogni elemento rispetto all'orizzontale"],
  [/^Velocità angolare/, "quanto in fretta gira ogni elemento, positiva in senso antiorario"],
  [/^Accelerazione angolare/, "quanto cambia la velocità angolare di ogni elemento"],
  [/^Corsa cilindri/, "quanto è uscito ogni asse, dalla sua posizione più bassa: mostra le fasi di una sequenza"],
  [/^Velocità cilindri/, "velocità di cilindri e attuatori, con il segno"],
  [/^Alzata camme/, "spostamento di ogni cedente lungo il ciclo"],
  [/^Angolo di pressione camme/, "angolo tra la spinta e il moto del rullo; meglio sotto 30° per una punteria, 45° per una leva"],
  [/^Angolo di trasmissione/, "quanto bene passa la spinta: ideale 90°, da evitare sotto 40°"],
  [/^Coppia motori/, "coppia richiesta a ogni motore, dai carichi e dalle masse"],
  [/^Spinta cilindri/, "forza di cilindri e attuatori, negativa quando tirano"],
  [/^Forza delle molle/, "positiva quando la molla spinge, negativa quando tira"],
  [/^Spinta delle camme/, "forza sul cedente; negativa dove si staccherebbe o lavora il contatto opposto"],
  [/^Potenza/, "potenza richiesta a ogni azionamento; negativa quando il carico lo trascina"],
  [/^Reazioni nelle cerniere/, "forza su ogni cerniera, senza segno"],
];
export const optionInfo = (text: string): string | null => OPTIONS.find(([re]) => re.test(text.trim()))?.[1] ?? null;

/** vincoli dell'Editor: che cosa fanno e che cosa scegliere prima */
export const RULE_INFO: Record<string, string> = {
  horizontal: "Mette in orizzontale una linea, o due punti alla stessa altezza. Scegli prima una linea o due punti.",
  vertical: "Mette in verticale una linea, o due punti uno sopra l'altro. Scegli prima una linea o due punti.",
  parallel: "Tiene parallele due linee. Scegli prima le due linee.",
  perpendicular: "Tiene due linee ad angolo retto. Scegli prima le due linee.",
  coincident: "Tiene un punto sopra un altro punto, una linea o un cerchio. Scegli prima i due elementi, almeno uno dei quali è un punto.",
  tangent: "Fa toccare senza incrociarsi una linea e un cerchio, o due cerchi. Scegli prima i due elementi.",
  equal: "Dà la stessa lunghezza a due linee, o lo stesso raggio a due cerchi. Scegli prima i due elementi.",
  midpoint: "Tiene un punto a metà di una linea. Scegli prima il punto e la linea.",
  concentric: "Dà lo stesso centro a due cerchi o archi. Scegli prima i due elementi.",
  symmetric: "Tiene due punti a specchio rispetto a una linea. Scegli prima i due punti e la linea.",
  fix: "Tiene un punto dov'è. Scegli prima uno o più punti, o le figure di cui fermare gli estremi.",
};
