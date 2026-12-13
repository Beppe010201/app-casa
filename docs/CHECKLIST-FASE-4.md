# Checklist di prova – Fase 4 (differenziata)

Prove sull'**anteprima** del ramo `fase-4` (`https://fase-4.app-casa-3bn.pages.dev`, collegata a `casa-dev`), con
`prova1` sul telefono e `prova3` sul PC (stessa casa). Segna `[x]` ciò che va bene, `[-]` ciò che salti (con il
motivo). "Senza rete" = **modalità aereo** sul telefono.

Già provato da Claude nel browser (2026-12-13, PC, `casa-dev`): pagina Differenziata con i 5 tipi; regola
settimanale nuova (inizio domenica, raccolta il martedì); regola a date scelte, con "Togli" e "Elimina → Solo
questa volta"; tipo rinominato con nuove istruzioni (il nuovo nome arriva anche nei Calendari); impaginazione a
320/360 px con testo al 150–200%. Con i test automatici: date scelte nel motore, modulo, azioni, schermate,
permessi del database (`rls_check`, 102 controlli).

> Primo accesso dopo l'aggiornamento: se la pagina Differenziata dice "non è ancora arrivato", aspetta qualche
> secondo con la rete attiva (la copia salvata sul telefono è di prima della Fase 4).

## 1. In due (PC e telefono)

- [ ] Il menu ha **Differenziata**; ci sono i 5 tipi di partenza, senza date, e il suggerimento "Aggiungi regola"
- [ ] Una regola creata sul PC compare sul telefono **senza ricaricare** (pagina Differenziata e Calendari)
- [ ] Un tipo rinominato o ricolorato sul telefono cambia nome e colore delle sue raccolte anche sul PC

## 2. Regole (sul telefono)

- [ ] Il calendario del vostro Comune, ricopiato per un tipo con **Date scelte** (almeno 5–6 date): le date
      giuste in "Prossime raccolte" e nella pagina del tipo
- [ ] Una regola "ogni 2 settimane" con **Fino a** un giorno preciso, e una seconda regola per lo stesso tipo
      dopo quel giorno: le date si susseguono senza buchi né doppioni
- [ ] Una raccolta spostata per una festa (Modifica → Solo questa volta, altro giorno): compare nel giorno nuovo
      e sparisce dal vecchio; "Rimetti all'orario della serie" la riporta
- [ ] **Oggi** e **Domani si raccoglie** mostrano le raccolte giuste (provalo la sera prima di una raccolta vera)
- [ ] Aprendo un tipo: le istruzioni scritte in Impostazioni → Differenziata, leggibili anche se lunghe

## 3. Impostazioni

- [ ] Impostazioni → Differenziata: nuovo tipo con emoji e istruzioni; ↑ ↓; un nome già usato viene rifiutato
- [ ] Eliminando un tipo con regole, l'avviso dice quante regole spariscono, e spariscono anche dai Calendari
- [ ] Impostazioni → Calendari: per **Differenziata** niente "Elimina" né "Personale"; accendendo **Eventi da
      spuntare** compare la casella "Fatto" sulle raccolte (pagina Differenziata e Calendari)

## 4. Calendari e senza rete

- [ ] Nascondendo **Differenziata** con il filtro dei Calendari, le raccolte spariscono dalle viste ma restano
      nella pagina Differenziata
- [ ] "Nuovo evento" nei Calendari: tra i calendari non c'è Differenziata, tra le ripetizioni non c'è "Date
      scelte"
- [ ] Senza rete: la pagina Differenziata e la pagina di un tipo si aprono; "Aggiungi regola" e le Impostazioni
      → Differenziata dicono che serve la connessione; "Fatto" (se acceso) parte al ritorno della rete

## 5. Aspetto (telefono)

- [ ] Pagina Differenziata, pagina del tipo e modulo della regola leggibili su telefono, anche con il testo
      ingrandito dalle impostazioni del telefono
- [ ] iPhone (se possibile): pagina Differenziata e aggiunta di una data scelta

## Esito

Provata dall'utente sull'anteprima il 2026-12-13: tutto ok, con un'osservazione. Nel giorno nuovo la scritta
"· spostata" faceva sembrare che la raccolta non ci fosse più: tolta dalle righe (Differenziata e Calendari),
resta solo nella pagina della raccolta. Verificato da Claude con i test e nel browser, senza nuova prova
dell'utente (sua scelta). Migrazione 9 su `casa-prod` e unione su `main` il 2026-12-13; sull'app vera
Differenziata presente con i 5 tipi, Spesa e Calendari invariati.
