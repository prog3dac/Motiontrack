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
| Motore | direzione dell'asta data dall'angolo iniziale più la rotazione al tempo t |
| Cilindro | distanza tra gli attacchi = lunghezza disegnata ± corsa · s(t) |

## Leggi di moto

Con x da 0 a 1 durante la corsa, s(x) vale:

| Legge | s(x) | Velocità massima | Accelerazione massima |
|---|---|---|---|
| Costante | x | 1 | non definita agli estremi, contata come 0 |
| Armonica | (1 − cos πx) / 2 | 1,57 | 4,93 |
| Cicloidale | x − sin(2πx) / 2π | 2 | 6,28 |
| Polinomiale 3-4-5 | 10x³ − 15x⁴ + 6x⁵ | 1,88 | 5,77 |
| Trapezia (1/3) | 2,25x² nel primo terzo, poi lineare, poi simmetrica | 1,5 | 4,5 |

La velocità va moltiplicata per corsa / tempo, l'accelerazione per corsa / tempo². Il ritorno usa la stessa legge.

La guida passa per la posizione disegnata del punto. I corsoi non hanno fine corsa: la guida è illimitata.
Il disegno ne mostra il tratto percorso nel ciclo; se il meccanismo non è calcolabile resta il tratto dell'ultimo ciclo riuscito.
Spostando gli elementi sul foglio, un corsoio lungo A–B mantiene la distanza che aveva dalla retta.

## Posizioni

Il sistema si risolve con il metodo di Newton-Raphson, partendo dalla posizione precedente, a passi di 1° del motore più veloce
e di almeno 60 passi per ogni corsa alternata
(passi più larghi solo oltre 6000 posizioni per ciclo). La tolleranza è un miliardesimo dell'asta più lunga.
La previsione viene dalle ultime tre posizioni o, quando un movimento parte o si ferma, dalla tangente.
Se la soluzione si allontana dalla previsione, il passo si dimezza fino a 8 volte, per non saltare all'altra configurazione di montaggio.
Se nemmeno così si trova una posizione vicina, quello è il fine corsa: il motore inverte. L'angolo di fine corsa si trova per bisezione, con uno scarto sotto 0,01° sul caso di prova;
l'animazione si ferma all'ultimo passo intero.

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
- bilanciere: W ruota di s gradi attorno alla sua cerniera, sempre allontanandosi.

In una camma interna l'alzata va invece verso il centro. In una lineare φ è la corsa della piastra in mm e l'alzata allontana dalla sua guida.

**Rullo.** Togliendo a W il moto della camma si ha la **curva primitiva**, cioè il percorso del centro del rullo visto dalla camma. Il **profilo** è la curva
parallela, più interna del raggio del rullo; più esterna in una camma interna. Una gola ha tutte e due le curve.

- Angolo di pressione: tra la normale alla curva e la direzione in cui si muove il rullo. Per una punteria tan α = |s′ − e| / h, con s′ derivata dell'alzata
  in mm/rad, e disassamento (positivo dal lato in cui la rotazione solleva) e h altezza del rullo sul centro, misurata lungo la guida. Per una lineare tan α = |s′| se la guida è perpendicolare alla piastra.
- Raggio di curvatura del profilo: quello della curva primitiva meno il raggio del rullo, dov'è convessa vista dal materiale. Se è negativo c'è sottotaglio. Di una gola si controllano i due fianchi.

**Faccia piana.** Il profilo è l'inviluppo delle posizioni della faccia. Con h distanza della faccia dal centro e θ angolo della sua normale visto dalla camma, il
contatto sta a h lungo la normale e a dh/dθ lungo la faccia; il raggio di curvatura è h + d²h/dθ² e se è negativo c'è sottotaglio. Per una punteria diventano:
contatto a s′ dall'asse, raggio di curvatura = raggio base + s + s″.

**Coniugate.** Il secondo rullo è fissato al cedente dalla parte opposta e la sua camma si ricava con le stesse formule. La distanza tra i rulli, o l'angolo tra i bracci,
è quella che lo porta sul raggio base 2 quando il primo è all'alzata massima.

**A quadro.** Le due facce distano due raggi base più l'alzata. Perché la camma le tocchi sempre entrambe deve valere s(φ + 180°) = alzata − s(φ).

Massimi e minimi si cercano ogni mezzo grado, o ogni 1/720 della corsa. Lo spigolo che una legge a velocità costante lascia a fine salita conta come sottotaglio.

Il vincolo agisce lungo la normale nel punto di contatto, quindi la sua forza è la spinta e il suo momento sul cedente è compreso: la spinta fuori asse di un piattello si
ritrova nelle reazioni delle guide. Se la guida impedisce di girare ma lo stelo non ha un secondo punto guidato, quel momento non viene calcolato.
Non ci sono attriti, né massa del rullo, e il contatto non si interrompe mai: una spinta negativa segnala il distacco, ma il moto resta quello della legge.
Nelle camme coniugate e a quadro, dove la spinta sarebbe negativa, le forze si ricalcolano con il contatto opposto, che ha un altro punto e un'altra normale.
Sugli spigoli delle leggi a velocità costante l'accelerazione è infinita e non viene contata.

## Quote di un elemento

Ogni quota e ogni vincolo è un'equazione nelle coordinate di punti, nodi e raggi; gli angoli sono moltiplicati per la dimensione dell'elemento, così hanno la
stessa scala delle distanze. Le equazioni si risolvono con il metodo di Newton, scegliendo a ogni passo lo spostamento più piccolo. Le quote che mancano sono le incognite meno il
rango delle equazioni. Un valore nuovo si raggiunge in 12 passi, per restare nella stessa configurazione.

Sul foglio lo stesso metodo tiene rigidi gli elementi bloccati e quelli con asole mentre si trascina un punto. L'errore ammesso è un miliardesimo della dimensione.

## Scheletro di riferimento

Lo scheletro usa le stesse equazioni, nelle coordinate del foglio e senza un riferimento già fermo: per definirlo del tutto servono anche tre quote o vincoli di posizione, per esempio
dagli assi, oppure Fisso. Un arco ha un'equazione in più, che tiene i due estremi alla stessa distanza dal centro. Un poligono regolare ha i vertici su una
circonferenza e i lati uguali. Lo scheletro non aggiunge vincoli né gradi di libertà al meccanismo.

## Forze

Noti il moto e i carichi, le forze dei vincoli λ risolvono Jᵀ·λ = M·a − F (dinamica inversa). Da λ si ricavano:

- coppia del motore: forza del vincolo per il braccio; potenza: coppia per velocità angolare;
- spinta del cilindro, positiva quando lo stelo spinge;
- reazione in una cerniera a telaio: risultante sul telaio. Nelle altre cerniere: la più grande tra le forze che le aste collegate esercitano sul perno.

Un'asta di due punti ha massa uniforme, con la sua inerzia di rotazione. Gli estremi delle asole non contano e il materiale tolto non si sottrae. La massa di un corpo con più punti è divisa in parti uguali sui suoi punti: è
un'approssimazione. La gravità è 9,80665 m/s². Le cerniere e le guide sono senza attrito. La resistenza di un punto si oppone alla sua velocità e si annulla
con continuità quando il punto si ferma. Con vincoli ridondanti le coppie e le spinte sono giuste, ma la ripartizione delle reazioni tra gli appoggi non è
unica: si riporta quella di norma minima.

## Angolo di trasmissione

Nel quadrilatero è l'angolo tra biella e bilanciere, nel biella-manovella quello tra biella e perpendicolare alla guida, riportato tra 0° e 90°.

## Ricerca da traiettoria

Si confronta la curva disegnata con quelle di 14.000 meccanismi campione (circa quattro quinti quadrilateri, gli altri biella-manovella), scelti sempre allo stesso
modo: stessa curva, stessi risultati. Il confronto è a punti equidistanti e non dipende da posizione, rotazione, scala e verso. Per una curva aperta si prova anche
quale tratto della traiettoria le somiglia di più. I 60 migliori si affinano con il metodo di Nelder–Mead. Si scartano i biella-manovella con il punto di
traccia quasi sul corsoio, che danno sempre una retta.

## Gradi di libertà

Sono il numero di incognite meno il rango di J, senza motori e cilindri. A differenza della formula di Grübler, il conto è giusto anche con
vincoli ridondanti, come tre manovelle parallele. Vale per la posizione disegnata: se è una posizione singolare, con le aste tutte allineate,
può risultare un grado in più.

## Ciclo

Il ciclo dura un giro del motore o un ciclo del cilindro. Con più azionamenti dura il tempo dopo cui tornano tutti insieme alla partenza (fino a 20 volte il ciclo più lungo).
Se dopo quel tempo il meccanismo è in un'altra configurazione, il calcolo prosegue fino a 4 volte tanto.

## Misure modificate

Quando si cambia una quota, la nuova posizione si trova con gli stessi vincoli, portando la misura dal vecchio al nuovo valore in 40 passi
e tenendo ferma la manovella.

## Verifiche

I test confrontano biella-manovella (40 e 120 mm, con disassamento 0, 10 e −30 mm) e quadrilatero (40, 120, 80 e telaio 100 mm) con le formule esatte:
lo scarto massimo ammesso sulle posizioni è 0,0000001 mm.
Per le forze confrontano la coppia del biella-manovella con il lavoro virtuale, il peso e la forza centrifuga di una manovella con le formule, la coppia J·α di un'asta
accelerata e la spinta di un cilindro con l'equilibrio dei momenti. Per la ricerca controllano che una curva nota si ritrovi entro il 2% della sua larghezza.
Per le asole confrontano velocità e accelerazione angolare della leva con le formule del glifo oscillante, e gli angoli di arresto con quelli geometrici.
Per le quote controllano fori, angoli e tangenze con i valori esatti, il rifiuto delle quote ripetute o incompatibili e che un elemento bloccato resti uguale trascinandone i punti.
Per ogni tipo di camma, nei due versi, controllano che il profilo tocchi il rullo o la faccia piana in tutto il ciclo e che la potenza dell'azionamento sia quella di carichi e inerzia.
Per le camme a rullo confrontano moto, velocità e accelerazione del cedente con la legge, nei due versi di rotazione; la distanza tra rullo e profilo con il raggio del
rullo; l'angolo di pressione con la formula; la spinta con l'equilibrio della punteria e la potenza con il lavoro virtuale.
