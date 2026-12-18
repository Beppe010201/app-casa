# Checklist di prova – Fase 6 (spese)

Prove sull'**anteprima** del ramo `fase-6` (`https://fase-6.app-casa-3bn.pages.dev`, collegata a `casa-dev`), con
`prova1` sul telefono e `prova3` sul PC (stessa casa). Segna `[x]` ciò che va bene, `[-]` ciò che salti (con il
motivo). "Senza rete" = **modalità aereo** sul telefono.

Già verificato con i test automatici (1024, anche con l'orologio in UTC, Europe/Rome e New York): lettura degli
importi all'italiana e in centesimi, totali per mese e per categoria, budget "da questo mese in poi" con lo
storico, soglie dell'80% e del 100%, mesi nel fuso Europe/Rome, copia locale versione 6, schermate. Permessi del
database con `rls_check` (149 controlli, compresa la persona tolta dalla casa: le spese restano, "chi ha pagato"
si svuota).

Già provato da Claude nel browser (2026-12-18, `localhost` su `casa-dev`, **un solo account**): budget di 100 € su
Alimentari, spesa di 85,50 € → avviso giallo e pallino rosso sul menu; **Copia** con importo cambiato → avviso
rosso "budget superato"; modifica ed eliminazione con conferma; Spese per mese; barre del budget visibili (nessun
errore della Content-Security-Policy); impaginazione a 320 px anche con il testo al 200% (nessuno sbordo).
**Non provati da Claude**: due account o dispositivi insieme, vera modalità aereo, telefono e iPhone: restano qui
sotto.

> Prima della prova senza rete apri la pagina Spese almeno una volta **con la rete**: la copia salvata sul telefono
> è di prima della Fase 6 e non ha ancora le spese.

## 1. Spese (in due)

- [x] Menu → **Spese**: il mese in corso; ci sono le 7 categorie di partenza (Impostazioni → Categorie delle spese)
- [x] Una spesa aggiunta sul telefono (con categoria, "chi ha pagato" e nota) compare sul PC **senza ricaricare**, e
      il totale del mese cambia
- [x] Importi scritti in modi diversi (`12,5`, `1.234,50`): si leggono giusti; un importo sbagliato (`12,345`) dà
      un messaggio chiaro
- [x] **Copia** di una spesa: arriva compilata con la data di oggi
- [x] Una spesa di un mese passato (cambia il giorno): compare in quel mese con ‹ e in **Spese per mese**

## 2. Budget

- [x] Un budget su una categoria; spese fino all'80% → riquadro giallo e **pallino rosso** su Spese (anche sul ☰ del
      telefono e sull'altro dispositivo); oltre il 100% → rosso
- [x] Cambiato il budget, il mese scorso (‹) tiene il budget di prima
- [x] Eliminando una categoria, la conferma dice che le spese restano senza categoria, e restano davvero

## 3. Senza rete e aspetto (telefono)

- [x] Senza rete: la pagina Spese si legge; "Nuova spesa" e le modifiche dicono che serve la connessione
- [x] Pagine Spese, modulo e Categorie delle spese leggibili sul telefono, anche con il testo ingrandito
- [x] iPhone (se possibile): aggiungere una spesa e vedere il totale

## Esito

Provata dall'utente sull'anteprima il 2026-12-18: tutto ok, nessuna osservazione. Prossimi passi, con conferma:
migrazione 12 su `casa-prod`, backup esteso a `expenses`, unione su `main`.
