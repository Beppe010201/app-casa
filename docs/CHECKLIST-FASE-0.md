# Checklist di prova – Fase 0

Segna `[x]` ciò che hai provato con esito positivo.

## Sito pubblicato (produzione)

- [x] Si apre e mostra "Hello casa" e "Backend raggiungibile ✓"
- [x] Header di sicurezza presenti; CSP limitata a un solo host Supabase, senza wildcard
- [x] `npm audit`: 0 vulnerabilità

## Anteprime

- [ ] Le variabili Preview hanno i valori di `casa-dev`
- [ ] Un'anteprima usa `casa-dev` e mostra "Backend raggiungibile ✓"
- [ ] La produzione usa ancora `casa-prod`

## Installazione dal sito pubblicato

- [ ] Windows (Chrome o Edge): si installa e si apre in una finestra propria
- [ ] Android (Chrome): si installa, icona corretta, si apre a schermo intero
- [ ] iPhone (Safari): si aggiunge alla schermata Home, icona corretta, si apre a schermo intero
- [ ] Su almeno un telefono, in modalità aereo: si apre e mostra "Backend non raggiungibile ✗"
- [ ] Le istruzioni di `GUIDA-UTENTE.md` corrispondono a ciò che si vede
