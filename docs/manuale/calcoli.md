# Come calcola la simulazione

## Incognite e vincoli

Le incognite sono le coordinate dei punti mobili. Ogni elemento scrive le sue equazioni, tutte in millimetri:

| Elemento | Equazione |
|---|---|
| Asta tra A e B | distanza costante: (AB² − L²) / 2L = 0 |
| Altro punto P di un corpo | coordinate costanti rispetto ad A–B: P = A + α·AB + β·AB⊥ (due equazioni) |
| Corsoio su guida fissa | distanza dalla retta della guida = 0 |
| Corsoio lungo A–B | distanza dalla retta A–B uguale a quella disegnata |
| Asola diritta | distanza del perno dall'asse dell'asola = 0 |
| Asola ad arco | distanza del perno dal centro dell'arco = raggio |
| Camma | distanza del punto di contatto del cedente dalla posizione data dalla legge, lungo la normale = 0 |
| Elementi calettati sullo stesso albero | angolo tra le direzioni u e w dei due corpi uguale a quello disegnato θ: [(u × w)·cos θ − (u · w)·sin θ] / S = 0, con S la più lunga delle due basi. Un'equazione per ogni elemento dopo il primo |
| Motore | direzione dell'asta data dall'angolo iniziale più la rotazione al tempo t |
| Cilindro | distanza tra gli attacchi = lunghezza disegnata ± corsa · s(t) |
| Attuatore tra due punti | distanza tra gli attacchi = lunghezza disegnata + s(t) |
| Attuatore su guida | spostamento del corsoio lungo la guida, dalla posizione disegnata = s(t) |
| Movimento voluto | spostamento del corsoio, o rotazione dell'asta, dalla posizione disegnata = s(t). Prende il posto dell'azionamento da ricavare |

## Leggi di moto

Con x da 0 a 1 durante la corsa, s(x) vale:

| Legge | s(x) | Velocità massima | Accelerazione massima |
|---|---|---|---|
| Costante | x | 1 | non definita agli estremi, contata come 0 |
| Armonica | (1 − cos πx) / 2 | 1,57 | 4,93 |
| Cicloidale | x − sin(2πx) / 2π | 2 | 6,28 |
| Polinomiale 3-4-5 | 10x³ − 15x⁴ + 6x⁵ | 1,88 | 5,77 |
| Trapezia (1/3) | 2,25x² nel primo terzo, poi lineare, poi simmetrica | 1,5 | 4,5 |
| Trapezia modificata | accelerazione A costante, con raccordi a quarto di sinusoide lunghi 1/8: A·sin(4πx) fino a 1/8, A fino a 3/8, A·cos(4π(x − 3/8)) fino a 1/2, poi simmetrica; A = 8π/(π + 2) | 2 | 4,89 |
| Seno modificato | accelerazione A·sin(4πx) fino a 1/8, A·cos(4π(x − 1/8)/3) fino a 7/8, poi simmetrica; A = 4π²/(π + 4) | 1,76 | 5,53 |

La velocità va moltiplicata per corsa / tempo, l'accelerazione per corsa / tempo². Il ritorno usa la stessa legge.
La coppia che serve a muovere una massa segue il prodotto di velocità e accelerazione: il suo massimo vale 8,16 per la cicloidale, 8,09 per la trapezia modificata, 6,69 per la 3-4-5 e 5,46 per il seno modificato.

La guida passa per la posizione disegnata del punto. I corsoi non hanno fine corsa: la guida è illimitata.
Il disegno ne mostra il tratto percorso nel ciclo; se il meccanismo non è calcolabile resta il tratto dell'ultimo ciclo riuscito.
Spostando gli elementi sul foglio, un corsoio lungo A–B mantiene la distanza che aveva dalla retta.

### Velocità costante e raccordi

In un tratto di durata T e corsa h, a e b sono le parti usate per avviarsi e fermarsi. La velocità sale e scende come mezza cosinusoide e nel mezzo vale V = 2·(h/T)/(2 − a − b): senza raccordi è h/T.
In partenza, con x = t/T, v(x) = V·[1 − cos(πx/a)]/2; l'accelerazione massima è V·π/(2·a·T). La posizione è l'integrale esatto.

Con i raccordi nei tratti accanto, dal lato in cui il vicino si muove a o b è zero e il vicino diventa un polinomio di quinto grado, con accelerazione nulla agli estremi e le velocità v₀ e v₁ dei tratti costanti che tocca:
s(x) = s₀ + v₀T·x + A·x³ + B·x⁴ + C·x⁵, con A = 10h − 6v₀T − 4v₁T, B = −15h + 8v₀T + 7v₁T, C = 6h − 3(v₀T + v₁T). Senza tratti costanti accanto è la legge scelta.
Un vicino fermo, o a velocità costante con i raccordi dentro, non raccorda.

Il polinomio può superare le posizioni ai suoi estremi: l'alzata massima di una camma ne tiene conto. Se la corsa è h e la velocità da raggiungere è V, **Adatta i tratti accanto** usa la durata 2h/V.
In una traiettoria X e Y hanno velocità agli estremi diverse, quindi il raccordo non è una retta; lo scostamento indicato è la distanza massima dalla retta.

### Velocità nei nodi

Un tratto di corsa h e durata T, che parte a v₀ e arriva a v₁, usa la sua legge p due volte, per cambiare la velocità e per completare la corsa:
v(t) = v₀ + (v₁ − v₀)·p(x) + (k/T)·p′(x), con k = h − (v₀ + v₁)·T/2 e x = t/T.
La posizione è s₀ + v₀·t + (v₁ − v₀)·T·P(x) + k·p(x), dove P è l'integrale di p. Con v₀ = v₁ = 0 è la legge di sempre. Finché v₀ e v₁ non superano il doppio di h/T la velocità non cambia segno.

La velocità automatica è la media armonica delle velocità medie dei due tratti, 2·m₁·m₂/(m₁ + m₂): è sempre sotto il doppio della più bassa. Due tratti di una traiettoria sono sulla stessa retta se le direzioni differiscono meno di 2°.
Accanto a un tratto a velocità costante resta il polinomio di quinto grado descritto sopra, con la velocità del nodo dall'altra parte.

### Tabella dei tratti

Ogni riga è una sosta, un tratto costante o una legge di moto. Una legge tra le velocità v₀ e v₁, con durata T e spazio h, è quella delle [velocità nei nodi](#velocità-nei-nodi): il cambio di velocità, più la stessa legge da fermo a fermo per lo spazio che manca, k = h − (v₀ + v₁)·T/2.
Se l'arrivo non è scritto k = 0, e la velocità va da v₀ a v₁ senza superarle. Una riga segnala il contrario quando le supera di più del 2%.

- Sono **punti fissi** gli arrivi scritti e la fine del ciclo, cioè l'ultimo tratto che si muove. Il tratto costante che li precede assorbe la differenza: con la velocità v scritta dura (spazio che resta)/v; con la durata scritta v si ricava tenendo conto che cambiano anche gli spazi dei raccordi accanto.
- La velocità di passaggio ricavata tra due leggi è quella che azzera in media il termine k nei due tratti; è 0 se tornano indietro.
- I valori dipendono l'uno dall'altro anche in cerchio, perché l'ultimo tratto tocca il primo: si ripete il calcolo finché non cambiano più, entro 10⁻¹¹ in proporzione. Se non si fermano, o un tratto durerebbe meno di 5 ms, la modifica non si fa.
- Con il limite di accelerazione A un raccordo dura c₁·|v₁ − v₀|/A e un movimento √(c₂·|h|/A), con c₁ e c₂ le accelerazioni massime della legge per un cambio di velocità e per una corsa unitari.
- La **Rampa** ha accelerazione costante, che cresce e cala con un raccordo cicloidale nel primo e nell'ultimo quarto del tratto. Da fermo a fermo accelera per metà e frena per metà.
- In una camma, o con il riferimento a 360°, la somma delle durate è fissa: chi si allunga prende il tempo dalla sosta che segue o dall'ultimo tratto.
- In una camma lineare le durate sono mm di corsa e le velocità pendenze ds/dx. Non c'è il legame tra ultimo e primo tratto: la pendenza è 0 ai due capi, l'alzata parte da 0 e quella finale è un punto fisso scelto da chi disegna. Un tratto è lungo almeno 0,2 mm.

La legge di un altro metodo diventa una tabella solo se lo scarto tra le due curve, controllato in 2000 istanti, resta sotto un millesimo della corsa. Per ogni tratto di camma l'angolo di pressione e il raggio minimo sono quelli del profilo, cercati solo nei suoi gradi.

### Profilo di velocità

Con x = t/T, p(x) la legge scelta, P e Q i suoi integrali primo e secondo da 0 a x:

| Tratto | Velocità | Spazio |
|---|---|---|
| Velocità costante | v | v·T |
| Rampa | v₀ + (v₁ − v₀)·x | (v₀ + v₁)·T/2 |
| Raccordo tra velocità costanti | v₀ + (v₁ − v₀)·p(x) | (v₀ + v₁)·T/2, perché le leggi sono simmetriche |
| Raccordo accanto a una rampa | v₀ + T·[a₀·x + (a₁ − a₀)·P(x)], con accelerazione a₀ + (a₁ − a₀)·p(x) | v₀·T + T²·[a₀/2 + (a₁ − a₀)·Q(1)] |

P e Q si calcolano con la formula di Gauss a 8 punti su ogni pezzo della legge, con errore trascurabile.

Una rampa con accelerazione A tra le velocità V₀ e V₁, con raccordi lunghi T₁ e T₂, dura |V₁ − V₀|/A − (T₁ + T₂)/2: ogni raccordo cambia la velocità di A·T/2. Se si scrive la durata D, A = (V₁ − V₀)/(D + (T₁ + T₂)/2).
Il tratto che chiude il ciclo dura (corsa totale − spazio degli altri tratti)/v.

### Posizionamento

Con velocità limite V, accelerazione limite A e raccordo b, l'avviamento dura V/A + b e percorre V·(V/A + b)/2; la frenata è uguale. Uno spostamento h dura quindi h/V + V/A + b.

- Se h < V·(V/A + b) la velocità raggiunta è V' = A·[√(b² + 4h/A) − b]/2.
- Se V' < A·b la rampa sparisce e l'accelerazione massima resta sotto A: V' = h/(2b), e lo spostamento dura 4b.
- Se è il limite V a essere sotto A·b, l'accelerazione massima è V/b.

Rampe e raccordi sono gli stessi del profilo di velocità.

**Tratti in fase.** Le leggi stanno sullo stesso asse se c'è un tempo multiplo di tutti i loro periodi, con al massimo 12 ripetizioni della più breve. Una camma parte dal punto della legge della posizione disegnata.

## Posizioni

Il sistema si risolve con il metodo di Newton-Raphson, partendo dalla posizione precedente, a passi di 1° del motore più veloce
e di almeno 60 passi per ogni corsa alternata e 24 per ogni tratto di camma in cui l'alzata cambia, così il massimo dell'accelerazione si trova a meno dell'1%
(passi più larghi solo oltre 6000 posizioni per ciclo). La tolleranza è un miliardesimo dell'asta più lunga.
La previsione viene dalle ultime tre posizioni o, quando un movimento parte o si ferma, dalla tangente.
Se la soluzione si allontana dalla previsione, il passo si dimezza fino a 8 volte, per non saltare all'altra configurazione di montaggio.
Se nemmeno così si trova una posizione vicina, quello è il fine corsa: il motore inverte. L'angolo di fine corsa si trova per bisezione, con uno scarto sotto 0,01° sul caso di prova;
l'animazione si ferma all'ultimo passo intero.
Mentre si trascina un punto i passi sono di 3°; al rilascio il ciclo si ricalcola per intero.

## Velocità e accelerazioni

Vengono dalle equazioni derivate rispetto al tempo, non da differenze tra posizioni: J·v = −∂Φ/∂t e J·a = γ, dove J è la matrice delle derivate
dei vincoli e γ raccoglie i termini centripeti e di Coriolis. Nei punti di cambio, per esempio un parallelogramma con le aste allineate, il sistema è
singolare e si interpolano le posizioni vicine.

## Asole

La posizione del perno si misura lungo l'asse, da un centro all'altro. Quando uscirebbe dai due estremi il passo non è accettato e il fine corsa si trova per
bisezione, come per una manovella che non fa il giro. Il gioco tra perno e asola è zero: la larghezza conta solo per il disegno e per il DXF.

## Camme

La legge dà l'alzata s in funzione dell'angolo di camma φ. Da s si ricava la posizione W(φ) del cedente sul foglio:

- punteria: W = W₀ + s·u, con u direzione della guida, dalla parte che allontana dal centro;
- leva oscillante: W ruota di s gradi attorno alla sua cerniera, sempre allontanandosi. Un'alzata scritta in mm è un arco: s = mm · 180 / (π·R), con R distanza del rullo dalla cerniera.

In una lineare φ è la corsa della piastra in mm e l'alzata allontana dalla sua guida.

**Rullo.** Togliendo a W il moto della camma si ha la **curva primitiva**, cioè il percorso del centro del rullo visto dalla camma. Il **profilo** è la curva
parallela, più interna del raggio del rullo. Una gola ha tutte e due le curve.
La curva primitiva è la linea a tratto e punto disegnata sulla camma; con due rulli ce n'è una per ciascuno, ricavata allo stesso modo dal percorso del suo centro.

- Angolo di pressione: tra la normale alla curva e la direzione in cui si muove il rullo. Per una punteria tan α = |s′ − e| / h, con s′ derivata dell'alzata
  in mm/rad, e disassamento (positivo dal lato in cui la rotazione solleva) e h altezza del rullo sul centro, misurata lungo la guida. Per una lineare tan α = |s′| se la guida è perpendicolare alla piastra.
- Raggio di curvatura del profilo: quello della curva primitiva meno il raggio del rullo, dov'è convessa vista dal materiale. Se è negativo c'è sottotaglio. Di una gola si controllano i due fianchi.

**A nervatura.** I due rulli sono fissati al cedente nella direzione in cui si muove, a distanza spessore + 2·raggio del rullo. Il fianco esterno è la parallela interna
al percorso del primo rullo, quello interno la parallela esterna al percorso del secondo. Dove l'angolo di pressione è α lo spessore è circa (spessore + 2r)·cos α − 2r.

**Coniugate.** Il secondo rullo è fissato al cedente dalla parte opposta e la sua camma si ricava con le stesse formule. La distanza tra i rulli, o l'angolo tra i bracci,
è quella che lo porta sul raggio base 2 quando il primo è all'alzata massima.

**Raggio base bloccato.** Normalmente il raggio base si ricava dal disegno: distanza del rullo dal centro ad alzata zero, meno il raggio del rullo. Se è bloccato, dopo ogni modifica che lo sposta di oltre un milionesimo di mm
si porta il cedente sulla posizione che lo rispetta, con le aste rigide e con motori e altre camme fermi. Con più camme bloccate, o con una legge ricavata, si ripete fino a sei volte; se una non ci arriva la modifica è annullata.

**Lunghezza bloccata di un cilindro.** Dopo ogni modifica la distanza tra gli attacchi deve restare quella bloccata, entro un milionesimo di mm. Se un attacco regge solo il cilindro si porta a quella distanza dall'altro,
nella direzione in cui si trova. Altrimenti la distanza entra tra i vincoli del disegno insieme alle quote degli elementi, e se non si può rispettare la modifica è annullata. Nel moto non cambia niente: vale sempre lunghezza disegnata ± corsa · s(t).

Massimi e minimi si cercano ogni mezzo grado, o ogni 1/720 della corsa. Lo spigolo che una legge a velocità costante lascia a fine salita conta come sottotaglio.

Il vincolo agisce lungo la normale, quindi la sua forza è la spinta di contatto.
Tra camma e rullo non c'è attrito, né massa del rullo, e il contatto non si interrompe mai: una spinta negativa segnala il distacco, ma il moto resta quello della legge.
Nelle camme coniugate e a nervatura, dove la spinta sarebbe negativa, le forze si ricalcolano con il contatto opposto, che ha un altro punto e un'altra normale.
Sugli spigoli delle leggi a velocità costante l'accelerazione è infinita e non viene contata.

## Quote di un elemento

Ogni quota e ogni vincolo è un'equazione nelle coordinate di punti, nodi e raggi; gli angoli sono moltiplicati per la dimensione dell'elemento, così hanno la
stessa scala delle distanze. Le equazioni si risolvono con il metodo di Newton, scegliendo a ogni passo lo spostamento più piccolo. Le quote che mancano sono le incognite meno il
rango delle equazioni. Un valore nuovo si raggiunge in 12 passi, per restare nella stessa configurazione.

L'origine è il primo punto dell'elemento e non è un'incognita. Se nessuna equazione impedisce all'elemento di girare intero attorno all'origine, l'inclinazione della retta dai primi due punti
non dice niente sulla forma e si toglie dal conto. Per saperlo si guarda il rango in una posizione girata di 0,7 radianti, perché con i punti proprio sugli assi una rotazione piccola sembrerebbe sempre permessa.
La soluzione tiene ferma quella direzione, e la cambia solo se le quote lo richiedono o se si trascina il secondo punto.

Un elemento è vincolato del tutto quando le equazioni determinano la posizione di ogni suo punto: le geometrie di costruzione non contano.
Sul foglio lo stesso metodo, mentre si trascina un punto, tiene rigidi gli elementi vincolati del tutto e quelli con asole. Per quelli vincolati in parte aggiunge le equazioni delle loro quote,
con nodi e raggi di costruzione tra le incognite, e l'inclinazione se le quote si riferiscono agli assi. L'errore ammesso è un miliardesimo della dimensione.

## Scheletro di riferimento

Lo scheletro usa le stesse equazioni, nelle coordinate del foglio e senza un riferimento già fermo: per definirlo del tutto servono anche tre quote o vincoli di posizione, per esempio
dagli assi, oppure Fisso. Un arco ha un'equazione in più, che tiene i due estremi alla stessa distanza dal centro. Un poligono regolare ha i vertici su una
circonferenza e i lati uguali. Lo scheletro non aggiunge vincoli né gradi di libertà al meccanismo.

Le geometrie importate da un DXF non entrano nelle equazioni dello scheletro. Coordinate e raggi sono arrotondati a 0,00001 mm.
Ellissi, spline e cerchi con scale diverse sui due assi diventano spezzate, con uno scarto intorno a 1/8000 dell'ingombro della curva (0,025 mm su 200 mm).
Nel contorno di un elemento gli estremi a meno di 0,01 mm si considerano uniti, per trovare i bordi chiusi. Una geometria disegnata due volte conta una volta. Il contorno non cambia il moto; entra nelle forze attraverso la massa.
Rendendole quotabili, gli estremi a meno di 0,00003 mm diventano lo stesso punto.

## Movimento voluto

Il sistema resta quadrato: la riga dell'azionamento da ricavare si toglie e al suo posto entra quella del movimento imposto. Posizioni, velocità e accelerazioni si
risolvono come sempre, e la legge dell'azionamento si legge dal risultato: angolo dell'asta per un motore, distanza tra gli attacchi per un cilindro, posizione lungo la guida per un attuatore.
Velocità e accelerazione vengono dalle derivate esatte dei vincoli, non da differenze tra i passi.

La legge a posizioni è fatta di tratti con s(t) = s₀ + (s₁ − s₀) · p(t/T), dove p è la legge di moto scelta. Se finisce su un numero intero di giri, i giri si sommano da un ciclo all'altro.

**Traiettoria.** Un punto libero dà due equazioni, x = x₀ + X(t) e y = y₀ + Y(t), al posto di quelle dei due azionamenti da ricavare. Nei tratti dritti X e Y hanno la stessa legge, quindi il percorso è una retta.
La curva continua è una spline cubica periodica nel tempo per ognuna delle due coordinate: passa per le posizioni agli istanti scritti e ha velocità e accelerazione continue, anche tra la fine e l'inizio del ciclo. Lo scarto è la distanza nel piano.

**Traiettoria a tabella.** La legge dà la distanza s(t) percorsa; il percorso dà, a quella distanza, posizione, direzione **τ** e curvatura **κ**. Velocità **τ**·s′, accelerazione **τ**·s″ + **κ**·s′²: il secondo termine è l'accelerazione in curva.

- Un angolo arrotondato è una curva di Bézier di quinto grado con curvatura nulla agli estremi, così l'accelerazione non salta all'ingresso. Il raggio scritto è il minimo lungo la curva. Comincia a una distanza dallo spigolo proporzionale al raggio, che non supera il lato, o metà lato se è arrotondato anche l'altro angolo.
- La curva continua è una spline cubica con parametro la radice della distanza tra i punti, periodica se il percorso si chiude.
- Le lunghezze si calcolano con la formula di Gauss a 5 punti su 24 parti di ogni curva. La distanza di un punto arrotondato è quella a metà della sua curva.
- Il passo del ciclo si riduce fino ad avere circa 12 istanti nell'angolo più corto alla velocità massima, nei limiti del numero massimo di passi.
- Uno spigolo è preso in corsa se lì la velocità supera l'1% della massima.
- Spostando un punto, gli arrivi scritti si riportano tra i due punti vicini in proporzione alla distanza. Una traiettoria a posizioni diventa tabella se lo scarto nel piano, controllato in 500 istanti, resta sotto un millesimo della distanza del punto più lontano.

**Forze.** Nelle equazioni di equilibrio l'azionamento agisce dove è montato davvero, non dove è imposto il movimento: coppia e spinta sono quelle che deve dare.

**Punti morti.** A ogni passo si calcola di quanto si muove l'azionamento per ogni unità del movimento voluto (il determinante, se i movimenti sono più di uno).
Dove passa per zero l'azionamento sta fermo mentre l'uscita si muove; dove cresce senza limite è l'uscita a stare ferma. Nei due casi compare un avviso.

**Fissa e scarto.** Le posizioni dell'azionamento a fine tratto diventano la sua legge, con gli stessi tempi. Il meccanismo si ricalcola con quella legge e lo scarto è la distanza massima, sui passi del ciclo,
tra il movimento che ne esce e quello voluto. Per un cilindro pneumatico la legge si riduce a corsa e tempi; con più di due posizioni non esiste.

**Camma ricavata.** Si toglie la camma e al suo posto si impone il movimento, con l'albero mosso dal suo motore; un ciclo dura un giro. Si calcolano solo le parti collegate alle camme da ricavare attraverso aste, cilindri, guide, camme e trasmissioni: le altre hanno i loro tempi, e il ciclo della simulazione li comprende tutti. Ogni grado, e ai due lati di ogni cambio di tratto, si leggono spostamento,
velocità e accelerazione del cedente: divisi per la velocità dell'albero danno l'alzata e le sue due derivate rispetto a φ. L'alzata zero è il punto più basso. Tra un punto e l'altro si interpola con un polinomio di quinto grado, che
rispetta tutti e tre i valori ai due estremi. Da qui il profilo segue le formule delle [camme](#camme). La simulazione usa la camma ricavata, non il movimento imposto: se l'uscita si scosta di oltre lo 0,1% della corsa compare un avviso.

**Raggio base proposto.** Si prova da un raggio pari a metà dell'alzata, a passi del 5% arrotondati al mezzo millimetro in più, e ci si ferma al primo senza sottotaglio e con l'angolo di pressione nei limiti. A ogni prova il cedente si sposta con le aste uguali e la legge si ricava di nuovo.

**Limiti dell'asse.** Si confrontano con i massimi in valore assoluto sui passi del ciclo.

## Forze

Noti il moto e i carichi, le forze dei vincoli λ risolvono Jᵀ·λ = M·a − F (dinamica inversa). Da λ si ricavano:

- coppia del motore: forza del vincolo per il braccio; potenza: coppia per velocità angolare. Con una trasmissione comprende quella che gli alberi condotti chiedono al suo;
- su un albero con più elementi calettati la coppia del motore comprende il carico di tutti, e ognuno riceve la sua parte attraverso il vincolo di calettamento;
- spinta di cilindri e attuatori tra due punti, positiva quando lo stelo spinge; per l'attuatore su guida è positiva nel verso della guida;
- reazione in una cerniera a telaio: risultante sul telaio. Nelle altre cerniere: la più grande tra le forze che le aste collegate esercitano sul perno.

Con un **contorno chiuso** la massa è distribuita sul suo pieno. Area A, baricentro e momento polare si calcolano con le formule del poligono (teorema di Green), con gli archi divisi in tratti di 1°: l'area di un cerchio è esatta entro lo 0,01%.
Un giro contenuto in un numero dispari di altri è un vuoto. Un'asola si toglie se il suo centro cade nel pieno; se è già disegnata nel contorno non si toglie due volte.
Il contorno automatico di larghezza w è l'insieme dei punti entro w/2 dal poligono convesso dei punti: per un'asta di lunghezza L vale A = L·w + π·w²/4.
Con lo spessore s la massa è m = A·s·ρ. Le densità proposte, in kg/m³: acciaio 7850, acciaio inox 7900, alluminio 2700, ottone 8500, POM 1410, nylon 1140; sono valori tipici, quella del materiale vero si scrive.

Senza contorno valgono le regole che seguono.

Un'asta di due punti ha massa uniforme, con la sua inerzia di rotazione. Gli estremi delle asole non contano e il materiale tolto non si sottrae. Se i punti sono allineati vale lo stesso, tra i due estremi: aggiungere un punto lungo
l'asta non cambia le forze. Un corpo con punti non allineati è una piastra uniforme con il contorno dei punti esterni: contano il suo baricentro e la sua inerzia. Se il pezzo vero
è distribuito in un altro modo, si lascia vuota la sua massa e si mettono masse concentrate sui punti. La gravità è 9,80665 m/s². Le cerniere e le guide sono senza attrito, se non lo si accende ([Attrito](#attrito)). La resistenza di un punto si oppone alla sua velocità e si annulla
con continuità quando il punto si ferma. Con vincoli ridondanti le coppie e le spinte sono giuste, ma la ripartizione delle reazioni tra gli appoggi non è
unica: si riporta quella di norma minima.

Nei punti di cambio, con le aste allineate, un modello di aste perfettamente rigide dà reazioni che crescono senza limite. Quelle vere dipendono da giochi ed elasticità, che qui non ci sono.
Entro 3° da un punto di cambio le forze si interpolano dai valori ai due lati, e un avviso nei risultati lo dice. Il punto si riconosce anche se cade tra due passi. Coppie e potenze non ne risentono; le reazioni massime
sono quelle del resto del ciclo.

### Attrito

Vale la legge di Coulomb. In un perno di diametro d, con reazione N e velocità angolare relativa ω, la coppia sui due elementi è ∓ μ·N·d/2, contro ω. In una guida o in un'asola la forza è μ·N contro la velocità di scorrimento; quella opposta va all'elemento che porta la guida, nel punto di contatto.
Su un supporto si gira rispetto al telaio, e gli elementi calettati sullo stesso albero premono insieme. Su un corsoio si gira rispetto al cursore. In un perno tra più aste ognuna striscia sulla prima.
Il verso cambia con continuità quando la velocità scende sotto un millesimo della sua massima nel ciclo: da fermo l'attrito è zero.

N dipende dall'attrito e l'attrito da N. Per ogni posizione si cerca x = g(x), con x reazioni in tutti i contatti e g quelle che risultano mettendo l'attrito di x: prima per sostituzione, al massimo 30 volte, poi con il metodo di Newton, con tolleranza relativa di 10⁻⁹.
Se una soluzione non si trova, il meccanismo si **impunta**: in quella posizione i valori sono senza attrito e un avviso lo dice.

La potenza persa è la somma di μ·N·(d/2)·|ω| e di μ·N·v. In un ciclo chiuso è uguale all'aumento della potenza media degli azionamenti: i test lo verificano su più di 20 esempi.

### Smorzatori

La forza è S = −c·dL/dt, con c = Cc quando L diminuisce e Ca quando aumenta, positiva se spinge. dL/dt si ricava dalle velocità dei due attacchi. La potenza persa è c·(dL/dt)².

### Molle

Una molla tra i punti A e B, distanti L, applica ai due attacchi due forze uguali e opposte lungo la loro congiungente. S è positiva se spinge. Non aggiunge vincoli né incognite: entra in F come un carico, e non cambia posizioni, velocità e accelerazioni.

| Tipo | Forza | Limiti |
|---|---|---|
| Compressione | S = K·(Lo − L), zero se L > Lo | L ≥ Lb |
| Trazione | S = −[P + K·(L − Lo)], zero se L < Lo | |
| A gas | S = F·[1 + (I/100)·(L1 − L)/C], ferma a F·(1 + I/100) oltre la corsa, zero se L > L1 | L1 − C ≤ L ≤ L1 |

La freccia è f1 = Lo − L₀ a compressione e L₀ − Lo a trazione, con L₀ distanza degli attacchi nel disegno, e non scende sotto zero. A gas L1 = L₀.
Fuori dai limiti la forza si calcola lo stesso e un avviso lo dice: una molla a pacco o a fine corsa fermerebbe il meccanismo vero. La potenza della molla è S·dL/dt e si ritrova, cambiata di segno, in quella degli azionamenti.

Una molla di torsione dà all'elemento B la coppia T = K·α nel verso scelto, e a quello opposto, se non è il telaio, la coppia −T. La freccia è α = α1 − s·(Δθ_B − Δθ_A), con s = ±1 per il verso
(antiorario positivo) e Δθ rotazione dalla posizione disegnata, contata anche oltre il giro. Se α < 0 la molla è scarica e T = 0; oltre αmax la coppia si calcola lo stesso e un avviso lo dice.
La coppia entra nel calcolo come due forze opposte T/L sui due punti base del corpo, distanti L. La sua potenza è s·T·(ω_B − ω_A).

Le proposte cercano un solo dato per volta. Per le molle di torsione è α1, fermata dove la freccia arriva ad αmax, o K. Per il contatto, con 18 bisezioni, il valore più debole che lascia una spinta minima pari al 10% di quella che mancava senza la molla; per lo sforzo, il minimo del massimo |coppia| o |spinta| nel ciclo, su 25 valori e poi per dimezzamenti attorno al migliore. Il risultato si arrotonda a due cifre dalla parte della molla più forte.

## Angolo di trasmissione

Nel quadrilatero è l'angolo tra biella e bilanciere, nel biella-manovella quello tra biella e perpendicolare alla guida, riportato tra 0° e 90°.

## Ricerca da traiettoria

Si confronta la curva disegnata con quelle di 14.000 meccanismi campione (circa quattro quinti quadrilateri, gli altri biella-manovella), scelti sempre allo stesso
modo: stessa curva, stessi risultati. Il confronto è a punti equidistanti e non dipende da posizione, rotazione, scala e verso. Per una curva aperta si prova anche
quale tratto della traiettoria le somiglia di più. I 60 migliori si affinano con il metodo di Nelder–Mead. Si scartano i biella-manovella con il punto di
traccia quasi sul corsoio, che danno sempre una retta.

## Ricerca da 3 posizioni

Un attacco scelto sul pezzo occupa tre punti del foglio, uno per posizione: la sua asta può essere solo quella che ha il supporto nel centro della circonferenza per quei tre punti.
Si provano circa mille attacchi attorno al pezzo e, al contrario, circa mille supporti nella zona permessa, da cui si ricava l'attacco. Si scartano le aste più corte di un decimo della
lunghezza del pezzo o più lunghe di quattro volte. Ogni coppia di aste è un quadrilatero, provato con il motore su ognuna delle due.

Un quadrilatero è valido se il motore raggiunge le posizioni 1, 2 e 3 girando sempre nello stesso verso e per meno di un giro, se biella e bilanciere restano dalla stessa parte nelle tre posizioni,
e se lungo tutta la corsa l'angolo di trasmissione non scende sotto 30° (12° se non c'è di meglio). L'angolo peggiore è esatto: si ha agli estremi della corsa o con la manovella in linea con il telaio.

La classifica somma (90° − trasmissione minima)/60°, 0,18 volte la somma di manovella, bilanciere e telaio divisa per la lunghezza del pezzo, e una penalità per corse del motore sotto 25° o sopra 150°.
I migliori si affinano spostando gli attacchi, che poi si arrotondano a 1 mm (0,1 mm sotto i 100 mm di lunghezza). I supporti non si arrotondano, altrimenti le posizioni non sarebbero più esatte.
Se i centri di rotazione tra le posizioni coincidono, entro lo 0,5% della lunghezza, si propone una cerniera semplice.

## Gradi di libertà

Sono il numero di incognite meno il rango di J, senza azionamenti né movimenti voluti. A differenza della formula di Grübler, il conto è giusto anche con
vincoli ridondanti, come tre manovelle parallele. Vale per la posizione disegnata: se è una posizione singolare, con le aste tutte allineate,
può risultare un grado in più.

Un motore che ne segue un altro ha la propria equazione, con la stessa legge nel tempo, cambiata di segno se gira al contrario. Conta come un azionamento a parte, e coppia e potenza sono solo le sue. Gli alberi collegati da una trasmissione invece hanno un grado di libertà solo, e un azionamento solo.

Supporti, corsoi e alberi vuoti non aggiungono incognite né equazioni: un motore o un attuatore che non muove niente si lascia fuori dal calcolo, con un avviso. Fa eccezione un albero in una trasmissione, che ha il suo angolo anche se è vuoto.

## Trasmissioni flessibili

Una trasmissione è un vincolo tra gli angoli degli alberi. Ogni albero che ne ha una aggiunge un'incognita, la sua rotazione ψ dalla posizione disegnata, che conta anche i giri interi, e due tipi di equazione:

- un elemento dell'albero ne segue l'angolo: cos(θ₀ + ψ)·Δy − sin(θ₀ + ψ)·Δx = 0, dove Δ va dal centro al suo punto più lontano e θ₀ è la direzione disegnata;
- tra due alberi ψ₂ − i·ψ₁ = 0. Tra due pulegge di diametro d₁ e d₂

i = ω₂ / ω₁ = ± d₁ / d₂

con il segno meno se la cinghia passa da lati opposti. Con più stadi i rapporti si moltiplicano. Un motore su uno di questi alberi impone ψ. Se non c'è, ψ lo dà il resto del meccanismo: un bilanciere, un cilindro, un movimento voluto.
Nel calcolo ψ è moltiplicato per la dimensione del meccanismo, così è in mm come le altre incognite. Velocità, accelerazioni e forze si ricavano dalle stesse equazioni. Il vincolo trasmette solo coppia: la potenza che esce da un albero entra nell'altro, senza perdite.

**Percorso.** Ogni puleggia ha raggio r e lato s, +1 dentro e −1 fuori. Il tratto dritto dalla i alla j, con i centri a distanza D nella direzione φ, ha direzione θ = φ − arcsin[(sⱼ·rⱼ − sᵢ·rᵢ) / D].
L'angolo avvolto è la variazione di θ su ogni puleggia, contata nel suo verso; la lunghezza è la somma di archi e tratti dritti. Il percorso è valido se fa un giro solo (Σ s·avvolgimento = 360°), i rami non si incrociano e nessuno attraversa un'altra puleggia;
fa eccezione la cinghia incrociata tra due centri. L'ordine si ricava: le pulegge interne attorno al loro baricentro, poi ognuna di quelle esterne dove allunga meno la cinghia.

## Ingranaggi

Valgono le stesse equazioni delle trasmissioni flessibili, con i denti al posto dei diametri. Tra due ruote che ingranano, con modulo m e denti z₁ e z₂:

i = ω₂ / ω₁ = − z₁ / z₂, con diametri primitivi d = m·z e interasse a = m·(z₁ + z₂) / 2

Con una corona interna i = + z₁ / z₂ e a = m·|z₁ − z₂| / 2. La circonferenza di testa disegnata ha diametro d + 2m, o d − 2m per una corona.

**Denti nel DXF.** Con r = m·z / 2, α = 20° e raggio di base r_b = r·cos α, il fianco è l'evolvente: al raggio R il dente ha mezzo angolo

ψ(R) = π / (2z) + inv α − inv(arccos(r_b / R)), con inv x = tan x − x

Sul primitivo il dente è spesso π·m / 2, senza gioco. La testa arriva a r + m, o dove i due fianchi si incontrano. Il piede, a r − 1,25 m, è l'inviluppo di una dentiera con lo spigolo arrotondato di 0,38 m (ISO 53, profilo A) che rotola sul primitivo.
Se r·sin²α ≥ m il raccordo arriva tangente al fianco; altrimenti lo attraversa, e il punto si cerca per bisezione: è il sottotaglio.
In una corona il vano ha la forma del dente esterno, il fondo sta a r + 1,25 m con un raccordo di 0,25 m, o meno se il vano è stretto. La testa sta a r − m, ma non sotto r_b né sotto il raggio che toccherebbe il raccordo del pignone.
Il contorno è una spezzata: con modulo 2 il profilo si scosta da quello esatto di pochi millesimi di millimetro.

Gli interassi sono vincoli del disegno, risolti insieme alle quote tra i centri spostando il meno possibile. Poi le cerniere vanno al loro posto a piccoli passi, con i corpi rigidi: se in un passo il meccanismo non si chiude, la modifica si rifiuta.
Modulo e denti non si ricavano mai dalla posizione dei supporti: sono dati, e l'interasse ne segue. Tra due supporti fissi a una distanza diversa da a non c'è soluzione e la modifica si rifiuta.

## Attuatore a vite

Dal moto del carrello (velocità v, accelerazione a) e dalla spinta F delle [forze](#forze) si passa al motore (`src/sim/screw.ts`). L è l'avanzamento a ogni giro, passo per principi.

| Grandezza | Formula |
|---|---|
| Giri della vite | 60·v/L, e per il motore moltiplicati per il rapporto i |
| Coppia sulla vite | F·L/(2π·η) se la vite spinge, F·L·η′/(2π) se è il carico a spingere; più J·α della vite e la coppia a vuoto |
| Coppia del motore | Quella sulla vite diviso i·η_r, o per η_r′/i al contrario, più J_m·α_m |
| Inerzia della vite | ρ·π·d⁴·ℓ/32, con ρ = 7850 kg/m³ |
| Rendimento della trapezia | η = (1 − μ·tan β)/(1 + μ/tan β), η′ = (1 − μ/tan β)/(1 + μ·tan β), con tan β = L/(π·d₂) e d₂ = d − P/2 |
| Rendimento a sfere e del riduttore | Quello scritto; al contrario η′ = 2 − 1/η |
| Giri critici ammessi | 0,8·60·λ²/(2π·ℓ²)·√(E·I/(ρ·A)), sul nocciolo |
| Carico di punta ammesso | 0,5·n·π²·E·I/ℓ², con E = 206000 N/mm² |
| Limite del nocciolo | 147 N/mm² per la sua area |
| Limite della chiocciola a sfere | d·giri ≤ 90000 |
| Durata a sfere | (C/(1,5·F_m))³ milioni di giri, con F_m media cubica della spinta pesata sui giri |
| Pressione sulla chiocciola trapezia | 2·F/(π·d₂·lunghezza), al massimo 5 N/mm²; per la velocità di strisciamento al massimo 300 N/mm²·m/min |

Un η′ negativo vuol dire che la vite non torna indietro da sola: il motore deve spingere anche per scendere, e da ferma non serve coppia.

| Supporti | n | λ |
|---|---|---|
| Un capo libero | 0,25 | 1,875 |
| Due appoggi | 1 | 3,142 |
| Fisso e appoggio | 2 | 3,927 |
| Fissi ai due capi | 4 | 4,730 |

Valori usati se il campo è vuoto: distanza tra i supporti pari alla corsa più 4 diametri, arrotondata ai 10 mm superiori; rendimento 0,9 a sfere; μ = 0,11; chiocciola trapezia lunga 1,5 diametri; riduttore a vite senza fine 10:1 con rendimento 0,7, cinghia o ingranaggi 2:1 con 0,95.
Le formule sono quelle dei cataloghi MISUMI, NTN-SNR e ZIMM. I test le confrontano con i loro esempi: velocità critica entro l'1%, rendimento delle trapezie entro 0,01; e controllano che il lavoro del motore sia quello del carrello.

## Ciclo

Il ciclo dura un giro del motore, un ciclo del cilindro o la somma dei tempi di una tabella di posizioni. Con più azionamenti dura il tempo dopo cui tornano tutti insieme alla partenza (almeno fino a 20 volte il ciclo più lungo, e
oltre finché bastano 6000 passi con l'albero più veloce a non più di 6° per passo). Per esempio due motori a 30 e 31 g/min tornano insieme dopo un minuto. Un moto a posizioni si ripete finché ogni albero trascinato ha fatto un numero intero di giri. Oltre il limite un avviso dice che alla ripetizione c'è un salto. Un altro avviso compare se le velocità sono tanto diverse che il passo supera 6°.
Se una trasmissione prende il moto dal meccanismo, quanto girano i suoi alberi si sa solo dopo averlo mosso: il calcolo si ripete più fitto se uno supera 6° per passo, e il ciclo si allunga finché tutti hanno fatto un numero intero di giri, sempre entro 6000 passi.
Se dopo quel tempo il meccanismo è in un'altra configurazione, il calcolo prosegue fino a 4 volte tanto.

## Urti

Si confrontano le coppie di elementi con lo stesso piano (`src/sim/collisions.ts`), nelle posizioni già calcolate del ciclo: tutte fino a 1440, oltre una ogni tante a passi uguali.
La forma è il contorno, con gli archi divisi in tratti di 5° al massimo (scarto fino a 0,1% del raggio); senza contorno è il segmento tra i due punti, o il poligono convesso tra più punti. Le asole contano come piene.
Due pezzi si toccano se la distanza tra i bordi è sotto 0,001 mm o se uno sta nel pieno dell'altro; un pezzo dentro un vuoto non lo tocca. La distanza minima è quella tra i tratti dei due bordi, nella posizione calcolata più vicina.
Dello scheletro contano linee, archi e geometrie importate, tranne gli assi e quello che sta attorno ai supporti dell'elemento, entro 1,5 volte la distanza tra il supporto e il bordo del pezzo (almeno 1 mm). Conta come linee e non come pieno: un pezzo dentro un telaio chiuso è libero finché non ne tocca il bordo.

## Misure modificate

Quando si cambia una quota, la nuova posizione si trova con gli stessi vincoli, portando la misura dal vecchio al nuovo valore in 40 passi
e tenendo ferma la manovella.

## Verifiche

I test confrontano biella-manovella (40 e 120 mm, con disassamento 0, 10 e −30 mm) e quadrilatero (40, 120, 80 e telaio 100 mm) con le formule esatte:
lo scarto massimo ammesso sulle posizioni è 0,0000001 mm.
Per le forze confrontano la coppia del biella-manovella con il lavoro virtuale, il peso e la forza centrifuga di una manovella con le formule, la coppia J·α di un'asta
accelerata, il peso, la forza centrifuga e l'inerzia di una piastra e la spinta di un cilindro con l'equilibrio dei momenti. Per la ricerca controllano che una curva nota si ritrovi entro il 2% della sua larghezza.
Per le molle confrontano la spinta sul rullo di una camma con m·(g + a) più la forza della molla, e la potenza dell'azionamento con quella che la molla assorbe o restituisce, per i tre tipi. Lo stesso confronto vale per quelle di torsione, verso il telaio e tra due aste.
Per gli urti confrontano la distanza minima tra una manovella e un montante, e gli angoli in cui si toccano, con i valori geometrici.
Per il parallelogramma controllano che coppia e reazioni restino regolari alle aste allineate. Provano anche varianti casuali degli esempi, che devono dare un moto valido o una spiegazione.
Per le asole confrontano velocità e accelerazione angolare della leva con le formule del glifo oscillante, e gli angoli di arresto con quelli geometrici.
Per le quote controllano fori, angoli e tangenze con i valori esatti, il rifiuto delle quote ripetute o incompatibili e che un elemento vincolato resti uguale trascinandone i punti.
Per ogni tipo di camma, nei due versi, controllano che il profilo tocchi il rullo in tutto il ciclo e che la potenza dell'azionamento sia quella di carichi e inerzia.
Per le camme a rullo confrontano moto, velocità e accelerazione del cedente con la legge, nei due versi di rotazione; la distanza tra rullo e profilo con il raggio del
rullo; l'angolo di pressione con la formula; la spinta con l'equilibrio della punteria e la potenza con il lavoro virtuale.
Per le trasmissioni confrontano lunghezza e avvolgimento con le formule della cinghia aperta e incrociata, la velocità di ogni albero con il rapporto, la durata del ciclo (anche 21:40 e 17:43) e la potenza del motore con quella chiesta da carichi, masse e pesi, calcolata a parte.
Per le trasmissioni mosse da un bilanciere, da un cilindro o da un movimento voluto controllano il rapporto a ogni passo per angolo, velocità e accelerazione, le derivate con le differenze finite e la potenza dell'azionamento.
Per gli ingranaggi controllano rapporto e verso con ruote esterne, ruote folli e corone, gli interassi dopo un cambio di denti anche con centri fissi, quote e più stadi, e la coppia al motore.
