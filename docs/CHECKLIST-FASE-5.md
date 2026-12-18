# Checklist di prova – Fase 5 (modelli, campi personalizzati, progetti)

Prove sull'**anteprima** del ramo `fase-5` (`https://fase-5.app-casa-3bn.pages.dev`, collegata a `casa-dev`), con
`prova1` sul telefono e `prova3` sul PC (stessa casa). Segna `[x]` ciò che va bene, `[-]` ciò che salti (con il
motivo). "Senza rete" = **modalità aereo** sul telefono.

Già verificato con i test automatici (923, anche con l'orologio in UTC, Europe/Rome e New York): validazione dei
campi e link sicuri, importi in euro con due decimali, lettura dei modelli vecchi e nuovi, modello → progetto con
sezioni (compreso l'annullamento se un passo fallisce), gruppi dei progetti, spunta delle sezioni in coda,
schermate. Permessi del database con `rls_check` (132 controlli, compresi i progetti senza calendario e l'eliminazione di
un calendario condiviso o personale).

Già provato da Claude nel browser (2026-12-16, `localhost` su `casa-dev`, **un solo account**): campo Costo (€)
sul calendario Casa compilato in un evento; Salva come modello e Aggiorna il modello (il nuovo valore arriva in
"Parti da un modello"); progetto Trasloco dal modello con le sue sezioni, voce spuntata e conteggio "x di 4 fatte";
Nuovo calendario da modello → Manutenzioni con 3 campi; campo Marca su una lista, mostrato sotto la voce; spunta di
una sezione **senza rete simulata** (avviso, sezioni bloccate, spunta inviata al ritorno della rete); impaginazione
delle pagine nuove a 360 px con testo al 200% e a 320 px al 150% (corretto lo sbordo dei comandi delle sezioni).
**Non provati da Claude**: due account o dispositivi insieme, vera modalità aereo, telefono e iPhone: restano qui
sotto.

> Primo accesso dopo l'aggiornamento: se qualcosa dice "non è ancora arrivato", aspetta qualche secondo con la
> rete attiva (la copia salvata sul telefono è di prima della Fase 5).

## 1. Campi personalizzati

- [x] Impostazioni → Calendari → **Campi degli eventi** di un calendario: un campo numero con unità (es. Costo,
      €) e una scelta singola; compilati in un evento, si leggono nella sua pagina **anche sull'altro dispositivo**
- [x] Lista → Gestisci → **Campi delle voci**: un campo (es. Marca); compilato in una voce, compare sotto la voce
- [x] Un campo **link**: si apre in una nuova scheda; un campo rinominato tiene i valori già scritti

## 2. Progetti (in due)

- [x] Menu → **Progetti** → Nuovo progetto → **Parti da un modello** → Trasloco: arriva con le sezioni e le voci
- [x] Una voce spuntata sul telefono compare spuntata sul PC **senza ricaricare**, e il conteggio "x di y" cambia
- [x] Senza rete sul telefono: la voce si spunta e parte quando torna la rete
- [x] Un evento normale → **Trasforma in progetto**; il progetto si vede nei Calendari con 📋
- [x] Eliminando un progetto la conferma dice che spariscono anche sezioni e voci
- [x] **Progetto senza calendario** (Nuovo progetto, calendario "---"): lo vede e lo modifica anche l'altro
      account, compare solo in Progetti; poi, dalla sua pagina, messo in un calendario condiviso compare anche lì.
      Eliminando quel calendario la conferma dice che il progetto resta, e resta davvero (con sezioni e voci)

## 3. Modelli

- [x] Un progetto modificato (sezione in più) → **Salva come modello**; poi **Aggiorna il modello** dopo un'altra
      modifica: in Impostazioni → Modelli il contenuto è quello nuovo
- [x] Impostazioni → Calendari → **Nuovo calendario da modello** → Manutenzioni: arriva con i 3 campi
- [x] Un calendario esistente → matita → **Salva come modello**; il modello compare in Impostazioni → Modelli →
      Calendari, anche sull'altro account
- [x] Impostazioni → Modelli: i gruppi **Liste / Eventi e progetti / Calendari**; rinominare ed eliminare un
      modello

## 4. Aspetto (telefono)

- [x] Editor dei campi, pagina del progetto e pagina Modelli leggibili su telefono, anche con il testo
      ingrandito dalle impostazioni del telefono
- [x] iPhone (se possibile): spuntare una voce di un progetto e scrivere un campo personalizzato

## Esito

Provata dall'utente sull'anteprima il 2026-12-18: tutto ok, nessuna osservazione (comprese le voci sui progetti
senza calendario). Prossimi passi, con conferma: migrazioni 10 e 11 su `casa-prod`, backup esteso, unione su `main`.
