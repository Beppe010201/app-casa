# Checklist di prova – Fase 2b (lista spesa offline)

**Fase chiusa il 2026-12-10**: unita su `main` e pubblicata in produzione. La prova reale in due su prod (sezione 8)
si segnala durante l'uso.

Segna `[x]` ciò che hai provato con esito positivo, `[-]` ciò che salti (con il motivo). `[-]` nelle sezioni 0–7 = non provato, verifica durante l'uso reale. Le prove 1–7 si fanno
sull'**anteprima** del ramo `fase-2b` (`https://fase-2b.app-casa-3bn.pages.dev`, collegata a `casa-dev`), con
`prova1` sul telefono e `prova3` sul PC (stessa casa). La prova 8 si fa in **produzione**, dopo l'unione su `main`.

"Senza rete" = **modalità aereo** sul telefono. Dove serve il PC "senza rete": in Chrome, F12 → scheda _Network_ →
_Offline_ (oppure staccare il Wi-Fi).

Già provato durante i passi 2–5 (da non rifare se non vuoi): apertura senza rete, anche con una lista mai aperta;
spunte, voce nuova, nota, lista nuova con voce senza rete; tutto resta chiudendo e riaprendo; invio al ritorno
della rete; righe di stato; comandi grigi con "Serve la connessione"; "Per uscire serve la connessione"; avviso
"lista eliminata".

## Esito (2026-12-10)

Scelta dell'utente: **prova minima** al posto della checklist completa. Le voci delle sezioni 0–7 sono segnate
`[-]` "non provato, verifica durante l'uso reale"; i bug si segnalano durante l'uso.

- [x] Prova minima sull'anteprima: telefono senza rete con 2 spunte e 1 voce nuova, PC con la rete che aggiunge
      1 voce alla stessa lista; al ritorno della rete tutto presente su entrambi, senza doppioni
- [x] Già provato durante i passi 2–5 (vedi sopra)
- [x] Regola "stesso campo" (vale la modifica che arriva per ultima al server) accettata dall'utente

## 0. Preparazione

- [-] Sul PC, `prova3` ha la lista **"Prova offline"** con 5 voci, almeno 2 in categorie diverse
- [-] Sul telefono, `prova1` apre la Spesa **con la rete** e aspetta qualche secondo (il telefono salva tutte le
      liste)
- [-] Facoltativo, sull'**iPhone**: app installata sulla schermata Home dall'anteprima (l'app installata e Safari
      hanno due copie locali separate: prova in quella che userete)

## 1. Al supermercato (un telefono, senza rete)

- [-] Modalità aereo, poi **chiudi del tutto l'app** e riaprila: si apre con menu, nome, Spesa e liste
- [-] Spunta 3 voci, toglie la spunta a 1: l'ordine cambia subito (spuntate in fondo alla categoria)
- [-] Aggiungi una voce scegliendo un **suggerimento** (quantità e categoria dell'ultima volta)
- [-] Modifica quantità e nota di una voce; eliminane un'altra
- [-] "Togli i presi" con conferma: le voci spuntate spariscono
- [-] La riga dice "N modifiche salvate sul telefono, partiranno da sole" con il numero giusto
- [-] Spegni il telefono (o chiudi l'app) **10 minuti**, riaccendi ancora senza rete: tutto è come lo avevi lasciato
- [-] Togli la modalità aereo: "Invio di…", poi la riga sparisce; sul PC (ricarica) la lista è identica al telefono

## 2. In due, uno senza rete (regole dei conflitti)

Telefono senza rete, PC con la rete, sulla stessa lista. Dopo ogni prova riattiva la rete sul telefono e controlla
entrambi i dispositivi (sul PC ricarica, se serve).

- [-] **Campi diversi** – telefono: cambia la nota di "Latte"; PC: cambia la quantità di "Latte". Alla fine
      "Latte" ha **entrambe** le modifiche
- [-] **Stesso campo** – telefono: nota "A"; PC, dopo: nota "B". Alla fine vale **"A"**, la modifica arrivata per
      ultima al server (quella del telefono, al ritorno della rete)
- [-] **Eliminazione vince** – telefono: spunta "Pane"; PC: elimina "Pane". Alla fine "Pane" non c'è, **nessun
      avviso**
- [-] **"Togli i presi"** – telefono: spunta "Uova", poi "Togli i presi"; PC: nel frattempo spunta "Sale". Alla
      fine "Uova" è eliminata, **"Sale" resta** spuntato (il telefono non lo vedeva spuntato)
- [-] **Lista eliminata** – telefono: aggiungi 2 voci a una lista; PC: elimina quella lista. Alla fine l'avviso
      "La lista “…” era stata eliminata: 2 voci non salvate.", chiuso con "Ok"
- [-] **Categoria eliminata** – telefono: aggiungi una voce in "Latticini"; PC: elimina la categoria "Latticini"
      (poi ricreala per le prove dopo). Alla fine la voce c'è, in **"Senza categoria"**
- [-] **Ora della spunta** – telefono senza rete: spunta una voce, aspetta 2 minuti, riattiva la rete. La voce
      finisce in fondo **come spuntata adesso** (ora dell'invio, scelta accettata)

## 3. Liste senza rete

- [-] Crea la lista "Ferramenta", aggiungi 2 voci, rinominala "Brico"; archivia un'altra lista
- [-] Al ritorno della rete, sul PC: "Brico" con le 2 voci, l'altra lista in archivio
- [-] Senza rete, una lista **archiviata** che non avevi mai aperto: messaggio di connessione assente (è previsto:
      le liste archiviate non restano sul telefono)

## 4. Rete debole o che va e viene

- [-] Con la rete, fai 3 spunte di fila mentre attivi la modalità aereo a metà: nessuna va persa; al ritorno
      partono tutte
- [-] Rete che va e viene (es. ascensore, garage) mentre spunti: alla fine telefono e PC coincidono
- [-] Dopo più di **un'ora** senza usare l'app, aprila senza rete: niente schermata di accesso (sessione scaduta
      gestita)

## 5. Due schede aperte (PC)

- [-] La stessa lista aperta in **due schede** di Chrome con `prova3`, entrambe offline (F12 → Offline in una,
      Wi-Fi staccato per entrambe): spunte diverse nelle due schede, poi rete. Nessun doppione, tutte le spunte
      arrivano

## 6. "Esci" e account

- [-] **Conferma con modifiche in attesa** – senza rete fai una spunta; riattiva la rete e premi subito "Esci"
      prima che parta: chiede conferma con il numero di modifiche; "Resta" non perde nulla. (Se la modifica parte
      troppo in fretta per vederlo, segna `[-]`)
- [-] "Esci" con la coda vuota: esce subito; rientrando la lista si ricarica dal server
- [-] Dopo "Esci" di `prova1`, entra con `prova3` sullo **stesso telefono**: si vedono solo i dati della casa (le
      stesse liste), nessuna modifica in coda di `prova1`

## 7. Tutto il resto funziona come prima (con la rete)

- [-] Tempo reale tra PC e telefono: spunta, voce nuova, lista nuova compaiono sull'altro in pochi secondi
- [-] Categorie (nuova, ordine, eliminazione), prodotti frequenti (modifica, "Dimentica"), modelli ("Salva come
      modello", "Aggiorna il modello", "Nuova lista da modello"), elimina lista
- [-] Profilo, Casa, Invita, cambio password
- [-] Telefono a 360 px e testo grande: nessuno scorrimento orizzontale, righe di stato leggibili

## 8. Produzione, in due (passo 7, dopo l'unione su `main` con la tua conferma)

- [x] Prima dell'unione: nessuna migrazione nuova nella 2b (2026-12-10: nessun file cambiato in `supabase/`; restano la 5 e la 6, già su prod)
- [ ] Dopo la pubblicazione: sul sito di produzione l'app si aggiorna da sola (al secondo avvio al massimo)
- [ ] Una spesa vera, in due, con una persona senza rete per un po': nessuna voce persa o doppia
- [ ] Il backup di domenica è verde

## Fuori da questa prova

- Tastiera e screen reader: rimandati alla Fase 8 (`docs/IDEE-RIFINITURA.md`).
- Background Sync (invio con l'app chiusa): non c'è su iPhone; le modifiche partono alla riapertura dell'app.
