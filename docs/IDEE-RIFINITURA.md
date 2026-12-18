# Idee per la rifinitura (Fase 10)

Qui si annotano idee estetiche e miglioramenti **non urgenti** emersi durante le fasi (di Claude o dell'utente).
Non si implementano subito: si valutano tutti insieme nella **Fase 10 – Rifinitura** (regola 12 di `CLAUDE.md`;
era la Fase 8 fino al cambio di priorità del 2026-12-18).
Durante le fasi si correggono subito solo i bug che impediscono l'uso (layout rotto, pagina bianca, testo illeggibile,
errori).

Formato: data, dove, idea, chi l'ha proposta. Quando un'idea viene fatta (o scartata) si sposta in fondo, in
"Fatte o scartate", con l'esito.

## Da valutare

- **2026-12-09 – Impostazioni → Modelli**: con il testo di sistema al 200% una parola lunga nelle voci di un modello
  (es. "formaggio") può andare a capo dentro la parola, perché la riga è più stretta della parola. Leggibile, ma da
  rivedere (riga più larga o testo delle voci più piccolo). _(Claude, dalle misure di fine Fase 2a)_
- **2026-12-09 – Accessibilità**: prova completa con sola tastiera e con screen reader (TalkBack, VoiceOver, NVDA),
  non ancora fatta. _(dalla checklist della Fase 2a)_
- **2026-12-09 – Peso dell'app**: con Dexie lo script unico è di circa 736 KB (210 KB compressi) e Vite avvisa
  sopra i 500 KB. Si può dividere in parti caricate solo quando servono (es. Impostazioni, Modelli). _(Claude,
  passo 2 della Fase 2b)_
- **2026-12-10 – Selettore di emoji**: la griglia è una sola, con il gruppo della pagina in testa. Si potrebbero
  mostrare i titoli dei gruppi ("Calendari", "Cibo e casa") dentro la griglia, senza rompere lo spostamento con le
  frecce. _(Claude, Fase 3)_
- **2026-12-11 – Occorrenza spostata solo d'orario**: la pagina dice "Questa volta, invece di lun 21 dic" anche
  quando il giorno è lo stesso; meglio "invece delle 09:00". _(Claude, Fase 3)_
- **2026-12-11 – Calendari con testo grande**: al 150–200% su telefono le schede Agenda/Mese/Settimana vanno su
  più righe e il titolo del periodo occupa molto spazio (ora leggibile, ma poco compatto). _(Claude, Fase 3)_
- **2026-12-13 – Raccolte nei Calendari**: nelle viste Agenda/Mese/Settimana una raccolta mostra l'emoji del
  calendario (♻️); si potrebbe mostrare quella del tipo (🍾, 📦…) come nella pagina Differenziata. _(Claude,
  Fase 4)_
- **2026-12-13 – Date scelte**: l'elenco è una colonna semplice; con molte date (es. 50 dal calendario del
  Comune) si potrebbe raggruppare per mese o permettere di incollarle tutte insieme. _(Claude, Fase 4)_
- **2026-12-13 – Regola e date scelte insieme**: il motore le sa unire, ma il modulo offre l'una o l'altra; si
  può aggiungere "più queste date" a una regola se servirà. _(Claude, Fase 4)_
- **2026-12-15 – Voci delle sezioni dei progetti**: non si possono riordinare (le sezioni sì, con ↑ ↓); si può
  aggiungere ↑ ↓ o il trascinamento anche per le voci. _(Claude, Fase 5)_
- **2026-12-15 – Campi personalizzati**: aspetto dei valori sotto la voce della spesa (oggi una riga piccola
  "Nome: valore · …") e nell'editor dei campi; scelta del tipo con una breve spiegazione o un esempio per tipo.
  _(Claude, Fase 5)_
- **2026-12-15 – "Parti da un modello" e "Nuovo calendario da modello"**: oggi sono menu a tendina semplici; si
  possono mostrare come schede con emoji, descrizione e contenuto in breve. _(Claude, Fase 5)_
- **2026-12-15 – Modello di evento nelle Impostazioni**: il contenuto non mostra i valori dei campi salvati nel
  modello (non ha le definizioni del calendario a portata); si potrebbero mostrare con le etichette. _(Claude,
  Fase 5)_
- **2026-12-16 – Schermi molto stretti**: a 320 px con il testo al 200% quasi tutte le pagine (anche quelle delle
  fasi precedenti, es. Impostazioni → Calendari) sforano di poco a destra; a 360 px al 200% e a 320 px al 150%
  sono a posto. Si può ridurre il margine interno delle schede su schermi stretti. _(Claude, Fase 5)_
- **2026-12-18 – Spese a 320 px con testo al 200%**: nessuno sbordo, ma il nome della categoria nell'elenco delle
  spese va a capo a metà parola ("Alimenta-ri") e la data e i menu a tendina del modulo si vedono tagliati. Si
  può mettere l'importo sotto il nome sugli schermi stretti. _(Claude, Fase 6)_
- **2026-12-18 – Importo nel modulo della spesa**: una spesa intera si rilegge come "20" invece di "20,00"; si
  può mostrare sempre con due decimali. _(Claude, Fase 6)_
- **2026-12-18 – Pagina Spese**: si possono aggiungere un grafico degli ultimi mesi, i totali per persona ("chi ha
  pagato", senza divisione dei conti) e un filtro per categoria. _(Claude, Fase 6)_

## Fatte o scartate

- **2026-12-16 – Campi numerici con unità "€"**: il valore si leggeva "12,5 €". **Fatta** il 2026-12-16 su
  richiesta dell'utente: con l'unità "€" un numero con decimali mostra sempre due decimali ("12,50 €"); gli interi
  restano "20 €". _(Claude, Fase 5)_
