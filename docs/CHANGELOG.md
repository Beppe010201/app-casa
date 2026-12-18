# Registro delle modifiche

Le modifiche più recenti sono in alto. Le scelte e i loro motivi sono in [DECISIONI.md](DECISIONI.md).

## Fase 6 – Spese (completata il 2026-12-18)

### Chiusura
- Checklist provata dall'utente sull'anteprima il 2026-12-18: tutto ok. 1024 test.
- Migrazione 12 su `casa-prod` il 2026-12-18: 12 su 12; catalogo identico a dev (342 righe, stessa impronta);
  Advisor: solo i 4 avvisi accettati. La casa reale ha ricevuto le 7 categorie di partenza, senza budget.
- Backup esteso a `expenses` (backup manuale di verifica riuscito); unione su `main` il 2026-12-18.

### Inizio fase
- Piano approvato il 2026-12-18, con due precisazioni dell'utente (`docs/DECISIONI.md`). Ramo `fase-6` da `main`.
- Corretti i tre commenti che rimandavano i campi foto "alla Fase 6": ora dicono Fase 7.
- `npm audit` senza problemi; override di `glob` ancora necessario (`workbox-build` 7.4.1 chiede ancora `glob`
  11); `@vitejs/plugin-react` 6.3.1 ancora rifiutato da `npm` per lo stesso conflitto (non forzato).

### Database
- Migrazione 12 `expenses`:
  - `expense_categories` (nome, emoji, colore, ordine), con 7 categorie di partenza per ogni casa, anche quelle
    esistenti (Alimentari, Casa, Bollette, Auto, Salute, Svago, Altro);
  - `expenses` (giorno, importo in centesimi, categoria facoltativa, chi ha pagato facoltativo, nota): eliminando
    la categoria la spesa resta senza; se chi ha pagato lascia la casa, la spesa resta e "chi ha pagato" si
    svuota;
  - `expense_budgets` (budget mensile per categoria, valido da un mese in poi, con lo storico);
  - permessi per i membri della casa, tempo reale per le tre tabelle.
- `rls_check.sql`: 149 controlli (compresa la persona tolta dalla casa). Advisor: solo i 4 avvisi già accettati.

### App
- Nuova sezione **Spese** nel menu: mese con ‹ ›, totale, totali per categoria con la barra del budget, spese
  giorno per giorno; **Spese per mese** (ultimi 12 mesi); nuova spesa, modifica, **Copia**, eliminazione con
  conferma.
- **Impostazioni → Categorie delle spese**: nome, emoji, colore, ordine e budget mensile "da questo mese in poi".
- **Avviso del budget**: giallo dall'80%, rosso dal 100%; pallino rosso su Spese nel menu (e sul ☰) quando il mese
  in corso ha un avviso.
- Importi in euro scritti all'italiana (`1.234,50`), salvati in centesimi (niente arrotondamenti).
- Copia locale versione 6: le spese si leggono anche senza rete; per scriverle serve la connessione.
- 1024 test (anche con l'orologio in UTC, Europe/Rome e New York).

## Cambio di priorità delle fasi (2026-12-18)
- Nuovo ordine, scelto dall'utente: Fase 6 **Spese** (nuova), Fase 7 Foto (era la 6), Fase 8 Home "Oggi", Fase 9
  Notifiche e riepiloghi (era la 7), Fase 10 Rifinitura (era la 8). Bollette (collegate alle spese) e app nativa
  nella versione 2. Aggiornati `CLAUDE.md` e `IDEE-RIFINITURA.md`; i riferimenti alle fasi nei documenti già
  chiusi restano com'erano.

## Fase 5 – Modelli e campi personalizzati (completata il 2026-12-18)

### Chiusura
- Checklist provata dall'utente sull'anteprima il 2026-12-18: tutto ok. 923 test.
- Migrazioni 10 e 11 su `casa-prod` il 2026-12-18: 11 su 11; catalogo identico a dev (302 righe, stessa
  impronta); Advisor: solo i 4 avvisi accettati. La casa reale ha ricevuto i 4 modelli di partenza (Trasloco e
  Vacanza senza calendario).
- Backup esteso a `field_definitions` e `project_sections` (backup manuale di verifica riuscito); unione su
  `main` il 2026-12-18.

### Inizio fase
- Piano approvato il 2026-12-14, con quattro precisazioni dell'utente (`docs/DECISIONI.md`). Su `main` unito
  con avanzamento semplice il commit "docs: close phase 4"; ramo `fase-5` creato da `main`.
- `npm audit` senza problemi; override di `glob` ancora necessario (`workbox-build` 7.4.1 chiede ancora
  `glob` 11); `@vitejs/plugin-react` 6.3.1 ancora rifiutato da `npm` per lo stesso conflitto (non forzato).

### Database (solo su `casa-dev`)
- Migrazione 10 `templates_fields_projects`:
  - `templates.target_type` accetta anche `event` e `calendar`;
  - nuova `field_definitions` (campi di un calendario **o** di una lista, chiave stabile, 8 tipi);
  - `events.is_project`, `events.template_id`, `calendars.template_id`; un progetto non si ripete e non sta
    nella Differenziata;
  - nuove `project_sections` (cose da fare, elenco, testo) e `section_items` (autore della spunta scritto dal
    database);
  - limite di 16 KB ai valori dei campi; tempo reale per le tre tabelle nuove;
  - modelli di partenza per ogni casa (anche quelle esistenti): progetti **Trasloco** e **Vacanza**, calendari
    **Manutenzioni** e **Compleanni**.
- `rls_check.sql`: 122 controlli. Advisor: solo i 4 avvisi già accettati.
- Migrazione 11 `projects_without_calendar` (deviazione chiesta dall'utente): un progetto può non avere
  calendario (lo vedono e modificano entrambi i membri della casa); eliminando un calendario **condiviso** i suoi
  progetti restano senza calendario, con un calendario **personale** se ne vanno; Trasloco e Vacanza di partenza
  "senza calendario". `rls_check.sql`: 132 controlli. Advisor: nessun avviso nuovo.

### Logica e strato dati
- `src/lib/fields`: validazione dei valori costruita dalle definizioni, link solo `http`/`https`.
- `src/lib/templates`: modelli di lista v2 (con campi; la v1 si legge ancora), di evento v1, di calendario v1.
- Repository per campi, sezioni e modelli per tipo; copia locale versione 5; la spunta delle voci delle sezioni
  funziona anche senza rete (coda delle modifiche).

### Schermate
- **Campi personalizzati**: "Campi degli eventi" (Impostazioni → Calendari) e "Campi delle voci" (lista →
  Gestisci). I valori si scrivono nel modulo dell'evento o della voce e si leggono nella pagina dell'evento e
  sotto la voce.
- **Progetti** (nuova voce di menu 📋): elenco In corso / Prossimi / Passati con le voci fatte sul totale; pagina
  del progetto con le sezioni (aggiungere, rinominare, ordinare, eliminare; voci con spunta o quantità);
  "Trasforma in progetto" e "Non è più un progetto". Eliminando un progetto la conferma dice che spariscono anche
  sezioni e voci. Nei calendari un progetto ha il segno 📋.
- **Modelli**: "Salva come modello" / "Aggiorna il modello" su eventi, progetti e calendari; "Parti da un modello"
  in Nuovo evento e Nuovo progetto; "Nuovo calendario da modello". Salvataggio in più passi: se un passo fallisce
  l'app elimina ciò che ha appena creato. Impostazioni → Modelli diviso in **Liste / Eventi e progetti /
  Calendari**.
- **Progetti senza calendario**: in Nuovo progetto e nella modifica di un progetto il calendario può essere
  "---"; il progetto compare solo in Progetti, con la scritta "Senza calendario"; i valori dei campi restano da
  parte. La conferma di eliminazione di un calendario dice quanti eventi vanno via e quanti progetti restano.
- Corretti: importi in euro con due decimali; comandi delle sezioni che sbordavano a 320 px.
- 923 test.

## Fase 4 – Differenziata (completata il 2026-12-13)

### Chiusura
- Checklist provata dall'utente sull'anteprima (`docs/CHECKLIST-FASE-4.md`): tutto ok; corretta l'unica
  osservazione (scritta "spostata" nelle righe, vedi Schermate). 792 test.
- Migrazione 9 su `casa-prod` (catalogo identico a dev: 239 righe, stessa impronta; Advisor: solo i 4 avvisi
  accettati). La casa reale ha ricevuto il calendario Differenziata e i 5 tipi di partenza.
- Backup esteso a `waste_types` (backup manuale di verifica riuscito); unione su `main` il 2026-12-13.

### Inizio fase
- Piano approvato il 2026-12-13. `npm audit` senza problemi; override di `glob` invariato;
  `@vitejs/plugin-react` 6.3.1 ancora rifiutato da `npm` (non forzato).

### Database (solo su `casa-dev`)
- Migrazione 9 `waste`: tabella `waste_types` (nome, emoji, colore, istruzioni, ordine) con RLS, permessi per
  colonna e realtime; `calendars.kind` può valere `waste` (un solo calendario Differenziata per casa, sempre
  condiviso); `events.waste_type_id` (la raccolta di un tipo) ed `events.rdates` (date scelte, in ordine, al
  massimo 200). Il database copia nome e colore del tipo nella raccolta e li aggiorna se il tipo cambia.
- Ogni casa (anche quelle esistenti) riceve il calendario **Differenziata** ♻️ e i 5 tipi di partenza, senza date.
- `rls_check.sql`: 12 gruppi di controlli nuovi (102 in tutto). Advisor: solo i 4 avvisi già accettati.

### Motore delle ripetizioni
- Date scelte (RDATE): da sole o insieme a una regola; "spostata" e "annullata" valgono anche per loro.
- La pagina di un evento apre la prima occorrenza vera (una serie può iniziare in un giorno che non è uno dei
  suoi, es. inizio domenica, ripetizione il martedì: prima la pagina diceva "non c'è più").

### Schermate
- Menu: nuova sezione **Differenziata** (Oggi, Domani si raccoglie, prossime raccolte, tipi con la prossima
  data). Pagina del tipo: istruzioni, prossime date, regole, **Aggiungi regola**.
- Modulo della regola = modulo degli eventi in "modalità raccolta": tipo di rifiuto al posto di titolo,
  calendario e colore; tra le ripetizioni anche **Date scelte**.
- Impostazioni → **Differenziata**: tipi di rifiuto (nome, emoji, colore, istruzioni, ordine, elimina con le sue
  regole). Impostazioni → Calendari: il calendario Differenziata non si elimina e resta condiviso.
- Copia locale versione 4 (tipi di rifiuto): la pagina si legge anche senza rete.
- Dopo la checklist (richiesta dell'utente): una raccolta o un evento spostati con "Solo questa volta"
  compaiono nel giorno nuovo come gli altri, senza la scritta "· spostato/spostata" (faceva pensare che la
  raccolta non ci fosse più). L'informazione resta nella pagina della raccolta o dell'evento ("Questa volta,
  invece di …").

## Fase 3 – Calendari (completata il 2026-12-13)

### Chiusura
- Checklist provata dall'utente sull'anteprima (`docs/CHECKLIST-FASE-3.md`; iPhone non provato). Migrazioni 7 e 8 su
  `casa-prod`, backup esteso a `events` (backup manuale di verifica riuscito), unione su `main` il 2026-12-13.

### Inizio fase
- Aggiornamenti minori delle dipendenze (`@testing-library/user-event` 14.6.15, `@types/node` 26.6.12, CLI Supabase 3.6.0); `npm audit` senza problemi.
- Piano approvato. Nuove librerie per date e ripetizioni: `rrule` 2.8.1, `date-fns` 4.4.0, `@date-fns/tz` 1.5.0.
- `date-fns` e `@date-fns/tz` tolte il 2026-12-13: i fusi orari si calcolano con `Intl` (vedi "Corretto").

### Database (solo su `casa-dev`)
- Migrazione 7 `calendars`: tabelle `calendars`, `events`, `event_exceptions`, `occurrence_status`, con RLS,
  permessi per colonna, controlli sugli orari e sulla regola di ripetizione, realtime. I calendari personali li
  vede e li tocca solo chi li ha creati.
- Ogni casa riceve il calendario condiviso **Casa** 🏠 (anche quelle già esistenti), modificabile ed eliminabile.
- `rls_check.sql`: 19 gruppi di controlli nuovi (84 in tutto). Advisor: solo i 4 avvisi già accettati.
- Migrazione 8 `event_color` (2026-12-13, richiesta dell'utente dopo la prova): colore facoltativo per ogni evento
  (vuoto = quello del calendario). `rls_check`: 86 controlli. Advisor: solo i 4 avvisi già accettati.
- 2026-12-13: migrazioni 7 e 8 applicate su `casa-prod` (verificate con `migration list`); catalogo identico a
  dev (215 righe, stessa impronta); Advisor con i soli 4 avvisi già accettati.

### Motore delle ripetizioni
- `src/lib/recurrence/`: ripetizioni giornaliere, settimanali, mensili (giorno del mese, "secondo martedì",
  "ultimo venerdì", "ultimo giorno") e annuali; fine "mai", "fino al giorno" o "per N volte"; eventi spostati e
  annullati; "questa e le successive" divide la serie in due. Calcolo nel fuso Europe/Rome, con prove sui cambi
  dell'ora legale, sul 31 del mese e sul 29 febbraio. Descrizione in italiano ("Ogni 2 settimane, lun e gio").

### Schermate
- Menu: nuova sezione **Calendari**. Viste **Agenda** (30 giorni), **Mese** (griglia con un pallino per
  calendario e l'elenco del giorno scelto) e **Settimana**; ‹ › e "Oggi"; filtro dei calendari salvato
  nell'account.
- Pagina dell'evento: quando, ripetizione, descrizione, casella **Fatto** (calendari con "Eventi da spuntare",
  con chi e quando l'ha segnato); modifica ed eliminazione con la scelta "Solo questa volta / Questa e le
  successive / Tutte"; "Rimetti all'orario della serie" per un'occorrenza spostata.
- Impostazioni → **Calendari**: nome, icona, colore, condiviso o personale, "Eventi da spuntare", ordine,
  eliminazione con il numero di eventi che spariscono.
- Selettore delle emoji: nuovo gruppo di icone per i calendari con parole di ricerca in italiano (mostrato per
  primo nei calendari; nella spesa resta primo il gruppo cibo e casa). Selettori di emoji e colori spostati in
  `src/components/` per essere usati da entrambe le sezioni.
- Aggiunte del 2026-12-13 (richieste dall'utente dopo la prova):
  - **colore dell'evento** nel modulo ("Come il calendario" o uno dei 12 colori), usato in tutte le viste; nel
    Mese un pallino per colore diverso, al massimo 3;
  - **scelta rapida** sopra il filtro: "Tutti" o un solo calendario con un tocco (non cambia il filtro salvato).

### Senza rete
- I calendari si aprono dalla copia sul dispositivo (versione 3 della copia locale, con i dati della versione 2
  conservati), compreso il filtro.
- "Fatto" passa dalla stessa coda della spesa (una sola coda per l'app): si vede subito e parte quando c'è la
  rete. Un "Fatto" su un evento eliminato nel frattempo si scarta in silenzio.
- Creare, modificare ed eliminare eventi e calendari, e cambiare il filtro, restano solo online.
- I testi della coda sono in comune tra Spesa e Calendari.

### Corretto
- Date e orari non dipendono più dal fuso del dispositivo: l'ora doppia di fine ottobre e quella mancante di fine
  marzo seguono regole esplicite (`DECISIONI.md`). La CI esegue i test con l'orologio in UTC, Europe/Rome e
  America/New_York.
- Con il testo grande le schede delle viste e il titolo del periodo vanno a capo; "Ogni quante settimane";
  "Attendi…" sul pulsante premuto.
- Scelta del colore (calendari, categorie, eventi): sul telefono stretto o con il testo grande i cerchi si
  sovrapponevano; ora la griglia usa meno colonne e le frecce su/giù seguono le righe sullo schermo. La
  ripetizione del modulo dell'evento non allarga più la pagina con il testo al 200%.

### Test
- 204 test nuovi (740 in tutto): motore delle ripetizioni, repository, azioni sulle serie, viste, pagine,
  impostazioni, copia locale e coda.

## Fase 2b – Lista spesa offline e passaggio a `casa-prod` (completata il 2026-12-10)

Prove: [CHECKLIST-FASE-2B.md](CHECKLIST-FASE-2B.md) (scelta dell'utente: prova minima; il resto si verifica durante
l'uso reale). Unita su `main` e pubblicata in produzione il 2026-12-10, senza migrazioni nuove. **Fase 2
completata.**

### Metodo di lavoro

- Nuova regola 13 in `CLAUDE.md` (dalla Fase 3): un ramo per fase, piano completo approvato all'inizio, poi lavoro
  in autonomia fino alla fine; conferma solo per dipendenze nuove, `casa-prod`, operazioni distruttive, deviazioni
  dal piano e dubbi sui requisiti; checklist finale breve (massimo 15–20 voci).

### Prova completa (passo 6)

- Checklist della prova manuale: [CHECKLIST-FASE-2B.md](CHECKLIST-FASE-2B.md) (un telefono senza rete, regole dei
  conflitti in due, liste, rete instabile, due schede, "Esci", tutto il resto con la rete, produzione).

### Interfaccia senza rete (passo 5, ramo `fase-2b`)

- Riga con le modifiche in attesa sopra le pagine della Spesa; avvisi raggruppati per le modifiche scartate, con
  "Ok".
- Senza rete i comandi che hanno bisogno del server sono disattivati con "Serve la connessione per …"
  (categorie, prodotti, modelli, eliminare una lista, "Nuova lista da modello", profilo, casa, invito).
- "Esci" chiede conferma se ci sono modifiche non inviate; senza rete spiega che serve la connessione.
- 14 test nuovi (536 in tutto).

### Spesa senza rete (passo 4, ramo `fase-2b`)

- La Spesa si apre dalla copia sul dispositivo e poi si aggiorna dal server; senza rete, nessun errore se la
  copia c'è. Sul dispositivo anche le voci di tutte le liste non archiviate e i modelli.
- Voci (aggiungere, modificare, spuntare, eliminare, "Togli i presi") e liste (creare, rinominare, archiviare)
  passano dalla coda: si vedono subito e partono quando c'è la rete. La modifica di una voce manda solo i campi
  cambiati.
- Categorie, prodotti, modelli ed eliminazione di una lista restano solo online (passo 5: pulsanti disattivati).
- 12 test nuovi (522 in tutto), compresa una prova completa "apri senza rete, spunta, torna la rete".

### Coda delle modifiche (passo 3, ramo `fase-2b`)

- Nuova coda delle modifiche sul dispositivo (`src/data/sync/`): voci (aggiungere, modificare, spuntare,
  eliminare, "Togli i presi") e liste (creare, rinominare, archiviare). Invio in ordine, nuovi tentativi con
  attese crescenti, ripartenza al ritorno della rete; esiti per tipo di errore in `DECISIONI.md`.
- Copia locale alla versione 2 (tabella della coda), con i dati della versione 1 conservati.
- Liste e voci accettano un identificativo scelto dall'app: un invio ripetuto non crea doppioni.
- Non ancora collegata alle schermate (passo 4). 37 test nuovi (510 in tutto).

### Copia locale (passo 2, ramo `fase-2b`)

- Nuova copia locale sul dispositivo (`src/data/local/`, Dexie): profilo e casa, categorie, liste, voci,
  prodotti, modelli. Un database per utente; dati riletti con controllo Zod.
- L'app si apre anche senza rete con profilo e casa salvati, anche se la sessione è scaduta nel frattempo.
- "Esci" cancella la copia locale; all'avvio si cancellano le copie di altri account.
- Dexie utilizzabile solo in `src/data/` (regola di oxlint). 21 test nuovi (473 in tutto).

### Produzione

- La sezione Spesa era già nel sito di produzione (pubblicato da `main`) ma le sue tabelle esistevano solo su
  `casa-dev`: la pagina Spesa dava errore. Migrazioni 5 e 6 applicate a `casa-prod` il 2026-12-09, comando per
  comando con conferma dell'utente (`migration list`, applicazione, confronto del catalogo, Advisor).
- Nuova query di sola lettura `supabase/tests/catalog_fingerprint.sql`: impronta di tabelle, RLS, permessi,
  policy, trigger, funzioni, vincoli e tempo reale. Dev e prod: 148 righe, stessa impronta.
- Backup manuale di prod verificato (decifrato al volo, senza file in chiaro): 11 tabelle nello schema e nei dati.
  Il workflow di backup ora rifiuta un backup senza `list_items`.
- Nuova regola in `DECISIONI.md`: il codice arriva su `main` solo quando le sue migrazioni sono già su prod.

### Dipendenze

- `dexie` 4.4.7 (copia locale in IndexedDB) e, solo per i test, `fake-indexeddb` 6.2.9: versioni esatte,
  nessuna dipendenza aggiuntiva. `npm audit`: 0 vulnerabilità; override di `glob` invariato.

### Documenti

- Piano della 2b approvato: copia locale, coda delle modifiche, regole per i conflitti, cosa funziona senza rete
  (`DECISIONI.md`).
- Nuova regola 12 in `CLAUDE.md`: estetica e ordine si curano nella Fase 8; nelle altre fasi solo i bug che
  impediscono l'uso. Le idee non urgenti si annotano in `docs/IDEE-RIFINITURA.md` (nuovo).

## Fase 2a – Lista spesa online, su `casa-dev` (completata il 2026-12-09)

Prove: [CHECKLIST-FASE-2A.md](CHECKLIST-FASE-2A.md). Tutto solo su `casa-dev`: le migrazioni 5 e 6 arrivano su
`casa-prod` con la Fase 2b.

### Aggiunto

- Migrazione della lista spesa (solo `casa-dev`): categorie della casa con 10 categorie di partenza, liste, voci,
  catalogo dei prodotti aggiornato in automatico, modelli di lista (`templates`), e per la versione 2 negozi e
  storico prezzi. Aggiornamenti in tempo reale per categorie, liste, voci e catalogo.
- Logica della lista spesa in `src/lib/shopping/`, con i suoi test: tavolozza di 12 colori, controllo
  "una sola emoji", lettura delle quantità ("1,5" o "1.5"), raggruppamento per categoria con le voci prese in
  fondo, suggerimenti dal catalogo (senza distinzione tra maiuscole, minuscole e accenti), contenuto dei
  modelli di lista (versione 1, controllato con Zod).
- Strato dati della lista spesa: `categoriesRepo`, `listsRepo`, `listItemsRepo`, `productsRepo`, `templatesRepo`,
  con ogni riga ricevuta controllata da Zod (`shoppingRows.ts`). Tempo reale (`shoppingRealtime.ts`): un canale
  per casa su categorie, liste, voci e catalogo. Nuovo messaggio d'errore "Esiste già un elemento con questo
  nome".
- Navigazione con l'indirizzo dopo il `#` (`#/spesa`, `#/spesa/<id>`, `#/impostazioni`,
  `#/impostazioni/profilo|casa|invita`): il tasto Indietro del telefono torna alla schermata precedente.
- **Menu laterale** al posto delle schede in alto: sul telefono pannello aperto da ☰ (si chiude toccando fuori, con
  ✕, con Esc, scegliendo una voce o con Indietro); su schermi larghi sempre visibile. Sezioni con icona (per ora
  Spesa); in fondo Impostazioni, nome ed "Esci". **Impostazioni** è una pagina con Profilo, Casa e Invita. Link
  "Vai al contenuto" per la tastiera; cambiando pagina il cursore va sul titolo.
- **Impostazioni → Categorie**: elenco delle categorie della casa, con emoji, colore e nome. Si possono
  aggiungere, modificare ed eliminare; un avviso ricorda che le voci restano, in "Senza categoria". L'ordine si
  cambia con ↑ ↓, e da tastiera il cursore segue la riga spostata. Gli screen reader annunciano la nuova
  posizione. Aggiornamento in tempo reale.
- **Selettore di emoji** fatto nel progetto: 113 emoji di cibo e casa con ricerca per nome in italiano, più un
  campo per scrivere o incollare qualunque emoji (controllata come emoji singola). **Tavolozza** di 12 colori.
  Entrambi si usano con le frecce (schema "radio group": Tab entra ed esce in un passo).
- **Suggerimenti mentre scrivi** in "Aggiungi alla lista". Vengono dai prodotti già usati, in ordine di uso, con
  la quantità e la categoria dell'ultima volta; non si propone ciò che è già nella lista da comprare. Si
  scelgono con il tocco o con ↓ ↑ e Invio; Esc chiude (schema "combobox"). Anche un nome scritto per intero
  prende categoria, quantità e unità abituali, se il prodotto è già nel catalogo.
- **Impostazioni → Prodotti frequenti**: il catalogo dei suggerimenti, con ricerca. Ogni prodotto si può
  correggere (nome, quantità e unità abituali, categoria) o "dimenticare"; le liste non cambiano.
- **Modelli di lista.** In "Gestisci" di una lista: **Salva come modello** (tutte le voci, senza spunte) e, per
  una lista nata da un modello che esiste ancora, **Aggiorna il modello** (con conferma). Nella pagina Spesa:
  **Nuova lista da modello**. In **Impostazioni → Modelli**: elenco per tipo (per ora "Liste"), voci in sola
  lettura, rinomina e descrizione, nuova lista, eliminazione con conferma (le liste create restano).
- **"Salva come modello" collega la lista d'origine** al nuovo modello: da quella lista "Aggiorna il modello"
  si usa subito. Se il collegamento non riesce, il modello resta salvato e un pulsante "Collega di nuovo"
  riprova. Migrazione `lists_template_link` (solo `casa-dev`): l'app può cambiare anche `template_id` di una
  lista; `rls_check` passa da 58 a 61 controlli.

### Corretto

- Pagina bianca aprendo l'app dal telefono con `npm run dev -- --host` (HTTP sulla rete di casa):
  `crypto.randomUUID` lì non esiste. Ora gli identificativi nascono da `newId()`, che funziona anche su HTTP; la
  regola di oxlint vieta l'uso diretto di `randomUUID`.
- Rete di sicurezza per gli errori imprevisti: messaggio in italiano con "Ricarica" al posto della pagina bianca,
  senza dettagli tecnici a schermo; se si blocca una pagina il menu resta usabile.
- Telefono (schermi stretti, ~400 px): il pulsante "Aggiungi" usciva dal riquadro e la pagina scorreva in
  orizzontale. In una riga campo + pulsante il campo ora si restringe (`min-w-0`) e il pulsante non si
  schiaccia; stessa correzione per l'emoji incollata, le impostazioni e i titoli. Le parole lunghissime vanno a
  capo (`wrap-anywhere`) invece di allargare la pagina. Verificato a 360 e 320 px su tutte le pagine.
- Effetto collaterale della correzione precedente: in Impostazioni → Categorie, con il testo di sistema
  ingrandito, i nomi si spezzavano lettera per lettera ("Fru/tta"). Ora il nome ha la precedenza: ha sempre uno
  spazio minimo, e se nella riga non ci sta tutto, i comandi scendono sotto il nome; con testo molto grande il
  nome scende sotto la sua emoji. "Modifica" diventa una matita con etichetta accessibile (categorie, prodotti),
  le frecce ↑ ↓ sono più strette. Una parola si spezza solo se è più lunga della riga (`wrap-break-word`).
  Stessa regola per voci della lista, titoli delle categorie, riga "Aggiungi", titolo della lista. Verificato
  a 360 px con testo al 100%, 150% e 200% e a 320 px: nessuno scorrimento orizzontale.
- Sezione **Spesa**: elenco delle liste (crea, liste archiviate a parte); lista con voci raggruppate per
  categoria (emoji e colore), spunta con un tocco (testo barrato, la voce va in fondo alla sua categoria),
  modifica di nome, quantità, unità, categoria e nota, eliminazione della voce, "Togli i presi" con conferma
  nella pagina; "Gestisci" per rinominare, archiviare o eliminare la lista. Le modifiche fatte su un altro
  dispositivo compaiono da sole.

### Sicurezza

- RLS e permessi colonna per colonna su tutte le nuove tabelle; chiavi esterne composte contro i "travasi" tra
  case; autore e ora della spunta scritti dal database.
- Script dei permessi esteso: 58 controlli, poi 61 con la migrazione `lists_template_link`.

### Dipendenze

- `vite` 8.4.1 → 8.4.2 e `oxlint` 1.96.0 → 1.97.0 (correzioni e nuove regole facoltative, nessuna di sicurezza).
- `@vitejs/plugin-react` 6.3.1: ancora rifiutato da `npm` per il conflitto a monte, non forzato.
- `npm audit`: 0 vulnerabilità; override di `glob` ancora necessario.
- Fine 2a (2026-12-09): stessi controlli ripetuti, stesso esito.

### Test

- Test dei componenti anche per lista, voci, elenco delle liste, impostazioni della lista e selettore di emoji:
  452 test in tutto.

### Documenti

- Piano della Fase 2 approvato: divisione in 2a e 2b, categorie della casa, modelli di lista con la tabella
  `templates`, negozi e storico prezzi predisposti, versione 2 della lista spesa annotata in `CLAUDE.md`.
- Checklist di prova: [CHECKLIST-FASE-2A.md](CHECKLIST-FASE-2A.md).

## Fase 1b – Backup, keep-alive e produzione (completata il 2026-12-08)

Con la 1b si chiude la **Fase 1**. Prove: [CHECKLIST-FASE-1B.md](CHECKLIST-FASE-1B.md). L'app è in uso su
`casa-prod` da due persone (PC, Android, iPhone).

### Aggiunto

- Funzione `keep_alive()` (applicata a `casa-dev` e `casa-prod`): restituisce solo l'ora del database; è l'unica
  cosa che si può chiamare senza accesso. La usa il workflow che evita la sospensione dei progetti gratuiti.
- `casa-prod`: applicate le 4 migrazioni (permessi, RLS, policy e trigger identici a `casa-dev`) e pubblicata la
  Edge Function `redeem-invite`, che accetta richieste solo dal sito di produzione.
- Repository privato `app-casa-backup` con due workflow: keep-alive (lunedì e giovedì, `casa-prod` e `casa-dev`)
  e backup settimanale di `casa-prod` (domenica), cifrato con age e conservato per 26 settimane.
- Backup: age v1.4.0 scaricato con verifica dell'impronta (chiavi post-quantum), controllo della stringa Session
  pooler, esclusione di due tabelle interne dello storage che bloccavano il ripristino.
- Procedura di ripristino in GUIDA-UTENTE ("migrazioni + dati"), collaudata su `casa-dev` con il backup reale
  del 2026-12-08: dati, account, password e permessi ripristinati correttamente.
- Pulsante a forma di occhio in tutti i campi password (accesso, codice invito, cambio password) per mostrare o
  nascondere la password. Nascosta all'apertura e di nuovo prima dell'invio; usabile da tastiera; icona SVG nel
  codice; su Edge nascosto l'occhio del browser per non averne due.

### Dipendenze di sviluppo

- Test dei componenti: `happy-dom` 21.0.4, `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2,
  `@testing-library/user-event` 14.6.14 (solo test, non finiscono nell'app). `npm audit`: 0 vulnerabilità.

### Qualità

- Test del componente password (10): clic, tastiera, invio del form, riempimento automatico, accessibilità.
- Lo script dei permessi crea da sé due account temporanei (non dipende più da `prova1`/`prova2`) e controlla
  anche `keep_alive()`: 36 controlli.

### Dipendenze

- `vite` 8.4.0 → 8.4.1 e `prettier` 3.10.1 → 3.10.2 (correzioni di difetti, nessuna di sicurezza).
- `@vitejs/plugin-react` 6.3.1 non installato: conflitto tra dipendenze facoltative a monte; la correzione che
  porta non riguarda la nostra configurazione. Riprovato a fine fase (2026-12-08): stesso conflitto, non forzato.
- Sul PC dell'utente (non nel progetto): age 1.4.0 e strumenti client di PostgreSQL 17.

### Verificato

- `npm audit`: 0 vulnerabilità, all'inizio e alla fine della fase. L'override di `glob` serve ancora:
  `workbox-build` 7.4.1 è sempre l'ultima versione e chiede `glob` ^11.
- Fine fase: lint, formattazione, tipi, 181 test e build verdi.

## Fase 1a – Accesso e casa condivisa, su `casa-dev` (completata il 2026-12-05)

Prove: [CHECKLIST-FASE-1A.md](CHECKLIST-FASE-1A.md). Su `casa-prod` nessuna migrazione; a fine fase l'utente ha già
spento la registrazione libera e allineato le impostazioni Auth a quelle di `casa-dev` (nessun account presente).

### Aggiunto

- Tabelle `profiles`, `households`, `household_members`, `household_invites` (solo su `casa-dev`).
- Profilo creato in automatico per ogni nuovo account.
- Funzioni per creare la casa e per creare, revocare e usare i codici invito (validi 48 ore, monouso).
- Edge Function `redeem-invite` (pubblicata su `casa-dev`): crea l'account di chi ha un codice invito e lo aggiunge
  alla casa come owner. Nei log nessun dato personale; "email già registrata" solo dopo un codice valido.
- Strato dati in `src/data/`: accesso, profilo, casa, inviti; ogni risposta del backend validata con Zod.
  Il cambio password richiede la password attuale.
- Regole dei form (`src/lib/validation/`), con gli stessi limiti della Edge Function e del database.
- Schermate: accesso, "Ho un codice invito", scelta del nome, creazione della casa, e la schermata principale con
  le sezioni Casa (nome e membri), Profilo (nome, fuso orario, cambio password, esci) e Invita (codice mostrato
  una sola volta, scadenza, revoca).

### Qualità

- Test Vitest su strato dati (con un simulatore del client Supabase), regole dei form, Edge Function, scelta
  della schermata e messaggi d'errore.
- Workflow CI su GitHub: a ogni push e pull request lint, formattazione, tipi, test, build e `npm audit`.

### Sicurezza

- Registrazione libera disattivata su `casa-dev`: si entra solo con un account creato dalla dashboard o con un invito.
- Permessi espliciti (GRANT) e RLS su tutte le tabelle; nessun permesso per chi non ha fatto l'accesso.
- I codici invito sono salvati solo come impronta (SHA-256).
- Funzioni di supporto spostate nello schema `private`, non raggiungibile dall'API.
- Script di verifica dei permessi (35 controlli) e controllo con l'Advisor di Supabase.

### Verificato

- `npm audit`: nessuna vulnerabilità, all'inizio e alla fine della fase. L'override di `glob` serve ancora:
  `workbox-build` 7.4.1 è sempre l'ultima versione e chiede `glob` ^11.

## Fase 0 – Fondamenta (completata il 2026-12-04)

### Aggiunto

- Progetto React + TypeScript + Vite, con Tailwind CSS e alias `@/` per gli import.
- Struttura delle cartelle prevista da `CLAUDE.md`.
- Pagina "Hello casa" con lo stato del collegamento al backend.
- Collegamento a Supabase, isolato in `src/data/`.
- Supabase CLI e prima migrazione, vuota, applicata a `casa-dev`.
- PWA: app installabile che si apre anche senza rete; icona provvisoria.
- Pubblicazione su Cloudflare Pages (produzione collegata a `casa-prod`).

### Sicurezza

- File `.env` e impostazioni locali (`.claude/`) esclusi dal repository.
- Validazione della configurazione all'avvio e nella build: una chiave segreta blocca la build.
- Header di sicurezza e Content-Security-Policy limitata al progetto Supabase della build.
- oxlint vieta il client Supabase fuori da `src/data/` e l'import diretto di Zod.

### Qualità

- oxlint, Prettier, controllo dei tipi e test con Vitest.

### Verificato

- Anteprime collegate a `casa-dev`, produzione a `casa-prod`.
- Installazione su Windows e Android, con le istruzioni di `GUIDA-UTENTE.md`; apertura senza rete.

### Ancora aperto

- Prova di installazione su iPhone, con le relative istruzioni di `GUIDA-UTENTE.md`.
