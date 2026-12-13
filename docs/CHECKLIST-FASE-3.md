# Checklist di prova – Fase 3 (calendari)

Prove sull'**anteprima** del ramo `fase-3` (`https://fase-3.app-casa-3bn.pages.dev`, collegata a `casa-dev`), con
`prova1` sul telefono e `prova3` sul PC (stessa casa). Segna `[x]` ciò che va bene, `[-]` ciò che salti (con il
motivo). "Senza rete" = **modalità aereo** sul telefono.

Già provato da Claude nel browser (2026-12-11, PC, `casa-dev`): evento settimanale nuovo; viste Agenda, Mese,
Settimana; "Eventi da spuntare" e "Fatto"; "Solo questa volta" (spostamento d'orario) e "Rimetti all'orario
della serie"; "Questa e le successive" per modifica ed eliminazione; impaginazione a 320/360 px con testo al
150–200%. Con i test automatici: ore legali, ripetizioni mensili, divisione delle serie, coda del "Fatto".

## 1. In due (PC e telefono)

- [x] Il calendario **Casa** 🏠 è già presente per entrambi
- [x] Un evento creato sul PC compare sul telefono **senza ricaricare**; lo stesso per una modifica e
      un'eliminazione
- [x] "Fatto" segnato sul telefono compare sul PC, con "Segnato da …" e l'ora giusta
- [x] Un calendario **Personale** creato sul telefono **non** si vede sul PC; il suo evento neppure
- [x] Rendendo personale un calendario condiviso compare l'avviso "L'altra persona non vedrà più…"; sul PC
      sparisce alla riapertura della pagina

## 2. Ripetizioni (sul telefono)

- [x] Un evento "ogni mese, l'ultimo venerdì" e uno "ogni anno" (es. un compleanno, tutto il giorno) cadono nei
      giorni giusti nella vista Mese
- [x] Un evento "per 5 volte" si ferma alla quinta; uno "fino al giorno X" si ferma a quel giorno
- [x] Modifica di una serie con **Tutte** cambiando l'orario: tutte le occorrenze si spostano, i "Fatto" restano
- [x] Cambiando la ripetizione, "Solo questa volta" **non** viene proposto
- [x] Un evento che passa la mezzanotte (es. 22:00–02:00) si vede su entrambi i giorni ("dalle 22:00", "fino
      alle 02:00")

## 3. Senza rete (telefono)

- [x] Con la modalità aereo i calendari si aprono (anche chiudendo e riaprendo l'app), con il filtro scelto
- [x] Senza rete si segna e si toglie "Fatto"; compare la riga "Senza connessione: 1 modifica salvata…"
- [x] Tornata la rete, il "Fatto" arriva sul PC; nessun doppione
- [x] Senza rete, Nuovo evento / Modifica / Elimina e le impostazioni dei calendari dicono che serve la
      connessione; il filtro è disattivato
- [x] Una spunta della **spesa** fatta senza rete parte anche se, al ritorno della rete, è aperta la sezione
      Calendari

## 4. Telefono (aspetto e uso)

- [x] (Android; iPhone non provato) iPhone e Android: viste, pagina dell'evento e modulo leggibili, nessuno scorrimento di lato; campi data e
      ora usabili con i selettori del telefono
- [x] Filtro: nascondere un calendario vale anche sull'altro dispositivo dello stesso account

## 5. Aggiunte del 2026-12-13 (colore dell'evento e scelta rapida)

- [x] Un evento nuovo ha "Come il calendario"; scelto un colore (es. Rosso), il pallino è rosso in Agenda,
      Settimana, Mese e nella pagina dell'evento; sull'altro dispositivo arriva senza ricaricare
- [x] Rimettendo "Come il calendario" l'evento torna al colore del calendario
- [x] Barra sopra il filtro: toccando un calendario si vedono solo i suoi eventi; "Tutti" li rimostra; il filtro
      ("Calendari: …") non cambia e l'altro dispositivo non ne risente
- [x] Aprendo un evento e tornando indietro la scelta della barra resta
- [x] Telefono stretto e testo grande: la barra va a capo senza scorrimento di lato; la tavolozza del modulo è
      usabile

## Esito

Provata dall'utente sull'anteprima: sezioni 1–4 il 2026-12-13 (iPhone non provato), sezione 5 il 2026-12-13,
tutto ok. Migrazioni 7 e 8 su `casa-prod` il 2026-12-13.
