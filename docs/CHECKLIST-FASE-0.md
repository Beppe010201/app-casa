# Checklist di prova – Fase 0

Segna `[x]` ciò che hai provato con esito positivo. Fase chiusa il 2026-12-04 con le voci non spuntate ancora aperte.

## Sito pubblicato (produzione)

- [x] Si apre e mostra "Hello casa" e "Backend raggiungibile ✓"
- [x] Header di sicurezza presenti; CSP limitata a un solo host Supabase, senza wildcard
- [x] `npm audit`: 0 vulnerabilità

## Anteprime

- [x] Le variabili Preview hanno i valori di `casa-dev`
- [x] Un'anteprima usa `casa-dev` e mostra "Backend raggiungibile ✓"
- [x] La produzione usa ancora `casa-prod`

## Installazione dal sito pubblicato

- [x] Windows (Chrome o Edge): si installa e si apre in una finestra propria
- [x] Android (Chrome): si installa, icona corretta, si apre a schermo intero
- [x] iPhone (Safari): si aggiunge alla schermata Home, icona corretta, si apre a schermo intero (provato il
      2026-12-05, in Fase 1b, con il sito di produzione)
- [x] Su almeno un telefono, in modalità aereo: si apre e mostra "Backend non raggiungibile ✗"
- [x] Le istruzioni di `GUIDA-UTENTE.md` corrispondono a ciò che si vede (PC e Android; iPhone da verificare con la sua prova)
