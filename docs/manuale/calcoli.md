# Come calcola la simulazione

## Incognite e vincoli

Le incognite sono le coordinate dei punti mobili. Ogni elemento scrive le sue equazioni, tutte in millimetri:

| Elemento | Equazione |
|---|---|
| Asta tra A e B | distanza costante: (AB² − L²) / 2L = 0 |
| Altro punto P di un corpo | coordinate costanti rispetto ad A–B: P = A + α·AB + β·AB⊥ (due equazioni) |
| Corsoio su guida fissa | distanza dalla retta della guida = 0 |
| Corsoio lungo A–B | distanza dalla retta A–B uguale a quella disegnata |
| Motore | direzione dell'asta data dall'angolo iniziale più ω·t |

La guida passa per la posizione disegnata del punto. I corsoi non hanno fine corsa: la guida è illimitata.

## Posizioni

Il sistema si risolve con il metodo di Newton-Raphson, partendo dalla posizione precedente, a passi di 1° del motore più veloce
(passi più larghi solo oltre 6000 posizioni per ciclo). La tolleranza è un miliardesimo dell'asta più lunga.
Se la soluzione si allontana dalla previsione, il passo si dimezza fino a 8 volte, per non saltare all'altra configurazione di montaggio.
Se nemmeno così si trova una posizione vicina, quello è il fine corsa: il motore inverte. L'angolo di fine corsa si trova per bisezione, con uno scarto sotto 0,01° sul caso di prova;
l'animazione si ferma all'ultimo passo intero.

## Velocità e accelerazioni

Vengono dalle equazioni derivate rispetto al tempo, non da differenze tra posizioni: J·v = −∂Φ/∂t e J·a = γ, dove J è la matrice delle derivate
dei vincoli e γ raccoglie i termini centripeti e di Coriolis. Nei punti di cambio, per esempio un parallelogramma con le aste allineate, il sistema è
singolare e si interpolano le posizioni vicine.

## Gradi di libertà

Sono il numero di incognite meno il rango di J, senza i motori. A differenza della formula di Grübler, il conto è giusto anche con
vincoli ridondanti, come tre manovelle parallele. Vale per la posizione disegnata: se è una posizione singolare, con le aste tutte allineate,
può risultare un grado in più.

## Ciclo

Il ciclo dura un giro del motore, oppure il numero di giri dopo cui tutti i motori tornano insieme alla partenza (fino a 20 giri del più lento).
Se dopo quel tempo il meccanismo è in un'altra configurazione, il calcolo prosegue fino a 4 volte tanto.

## Misure modificate

Quando si cambia una quota, la nuova posizione si trova con gli stessi vincoli, portando la misura dal vecchio al nuovo valore in 40 passi
e tenendo ferma la manovella.

## Verifiche

I test confrontano biella-manovella (40 e 120 mm, con disassamento 0, 10 e −30 mm) e quadrilatero (40, 120, 80 e telaio 100 mm) con le formule esatte:
lo scarto massimo ammesso sulle posizioni è 0,0000001 mm.
