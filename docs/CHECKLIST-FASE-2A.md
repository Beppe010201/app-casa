# Checklist di prova – Fase 2a (lista spesa online, `casa-dev`)

Segna `[x]` ciò che hai provato con esito positivo. **Fase chiusa il 2026-12-09.** Si prova con `npm run dev` (`http://localhost:5173`, collegato
a `casa-dev`) e, dal telefono, con `npm run dev -- --host`. Account di prova: `prova1` e `prova2@example.com`
(stessa casa); nel giro finale anche `prova3`, entrato con un invito da localhost.

## Database e permessi (`casa-dev`)

- [x] Migrazione 5 (lista spesa) e 6 (`lists_template_link`) applicate, dopo la prova a vuoto
- [x] `rls_check`: 61 controlli superati (chi non è della casa non vede né tocca nulla; niente dati tra case
      diverse; colonne riservate al database non scrivibili)
- [x] Advisor: solo gli avvisi già accettati
- [x] `casa-prod` non toccato: le migrazioni 5 e 6 ci arriveranno nella Fase 2b

## Navigazione (passo 5 e menu)

- [x] PC: menu sempre visibile a sinistra; telefono: ☰ apre il pannello, si chiude toccando fuori, scegliendo
      una voce, con Esc o con Indietro
- [x] Indietro del telefono torna alla schermata precedente invece di chiudere l'app
- [x] Impostazioni: Profilo, Casa, Categorie, Prodotti frequenti, Modelli; Invita solo per gli owner
- [x] Dal telefono (`--host`) nessuna pagina bianca; un errore imprevisto mostra "Ricarica"

## Liste e voci (passo 5)

- [x] Crea, rinomina, archivia e ripristina, elimina con conferma una lista
- [x] Aggiungi voci con quantità, unità, categoria e nota; modifica ed elimina una voce
- [x] Voce spuntata: testo barrato, va in fondo alla sua categoria; "Togli i presi" con conferma elimina solo le
      voci spuntate (i suggerimenti restano)

## Categorie (passo 6)

- [x] Ordine con ↑ ↓ (anche da tastiera), liste aggiornate subito
- [x] Nuova categoria con emoji dalla griglia, cercata o incollata; "ab" rifiutato; nome doppio rifiutato
- [x] Eliminazione con conferma: le voci passano in "Senza categoria"

## Suggerimenti e prodotti frequenti (passo 7)

- [x] Suggerimenti mentre scrivi con quantità e categoria dell'ultima volta; nessun doppione di voci già in lista
- [x] Tastiera: ↓ ↑, Invio, Esc; nome intero con Invio prende i valori abituali
- [x] Prodotti frequenti: ricerca, modifica, nome doppio rifiutato, "Dimentica"

## Modelli (passo 8)

- [x] "Salva come modello": voci senza spunte e senza doppioni; nome doppio rifiutato
- [x] "Salva come modello" collega la lista: "Aggiorna il modello" compare subito
- [x] "Nuova lista da modello" dalla pagina Spesa e da Impostazioni → Modelli
- [x] "Aggiorna il modello" con No / Sì; una lista creata a mano non lo mostra
- [x] Eliminazione di un modello: le liste create restano

## Giro finale

- [x] **Due persone, due dispositivi**: `prova1` sul PC e `prova3` sul telefono, stessa lista aperta. Aggiunte,
      spunte, modifiche e "Togli i presi" compaiono sull'altro dispositivo in pochi secondi, senza ricaricare
- [x] **Telefono**: aggiungere voci, spuntare e usare i suggerimenti con il dito è comodo (pulsanti non troppo
      piccoli, la tastiera non copre il campo)
- [x] **Senza rete** (modalità aereo sul telefono, o rete spenta sul PC): l'app mostra un messaggio chiaro, mai una
      pagina bianca; un salvataggio fallito dice "Connessione assente…"; riaccesa la rete, i dati tornano allineati
      (eventualmente con "Riprova" o ricaricando). L'uso offline vero arriva nella Fase 2b
- [x] **Liste lunghe**: una lista con 30–40 voci in 5–6 categorie resta leggibile e veloce
- [ ] **Screen reader o solo tastiera** (facoltativo): Tab raggiunge tutto, i pulsanti si leggono con il loro nome
      — **non provato**. Coperto in parte dai test automatici (ruoli, etichette, tasti); da rifare in Fase 8
- [x] **Schermi stretti e testo di sistema grande** (Chrome Android): "Aggiungi" dentro il riquadro, nessuno
      scorrimento orizzontale, nomi a capo solo tra le parole (due correzioni dopo il primo giro; verificato anche
      nel browser a 360 px con testo al 100/150/200% e a 320 px)

## Qualità

- [x] Lint, formattazione, tipi, 452 test, build: tutto verde
- [x] `npm audit`: 0 vulnerabilità; override di `glob` ancora necessario (`workbox-build` 7.4.1 chiede `glob ^11`)
- [x] `@vitejs/plugin-react` 6.3.1: ancora rifiutato da `npm` per il conflitto con Babel a monte, non forzato

## Dopo questa checklist

- Fase 2a chiusa in `CLAUDE.md` il 2026-12-09; si passa alla **Fase 2b**: copia locale e coda delle modifiche
  offline, conflitti, migrazioni 5 e 6 su `casa-prod`.
