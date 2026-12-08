# Checklist di prova – Fase 1b (produzione, backup, keep-alive)

Segna `[x]` ciò che hai provato con esito positivo. Fase chiusa il 2026-12-08; con essa si chiude la Fase 1.

## Prima di iniziare

- [x] Password dei database di `casa-prod` e `casa-dev` reimpostate (quelle vecchie erano state esposte in una chat)
- [x] Impostazioni Auth di `casa-prod` allineate a `casa-dev` (registrazione libera spenta, solo Email, password
      minima 6, "Require current password" attiva, Site URL di produzione)

## Database e funzione su `casa-prod`

- [x] Migrazione `keep_alive` provata prima su `casa-dev` (36 controlli dei permessi, Advisor, prova HTTP)
- [x] 4 migrazioni applicate a `casa-prod`; `migration list` allineata
- [x] Permessi, RLS, policy e trigger identici a `casa-dev` (catalogo: 56 righe, stessa impronta)
- [x] Advisor di `casa-prod`: solo avvisi accettati
- [x] `redeem-invite` pubblicata, `ALLOWED_ORIGINS` = solo il sito di produzione
- [x] Prove senza account: sito estraneo e localhost rifiutati, chiave mancante rifiutata, codice inventato
      rifiutato, `keep_alive` risponde, tabelle chiuse a chi non ha fatto l'accesso

## Primo uso reale

- [x] Account creato su `casa-prod`, accesso, nome, creazione della casa
- [x] Invito generato e usato dalla seconda persona dal suo telefono
- [x] Entrambi vedono gli stessi due membri e la scheda Invita
- [x] App installata e funzionante su PC, Android e iPhone (chiude la voce aperta dalla Fase 0)
- [x] Pulsante "occhio" nei campi password: nascosto di default, clic e tastiera, invio con password visibile,
      un solo occhio su Edge

## Repository privato `app-casa-backup`

- [x] Repository **privato** (una richiesta anonima a GitHub risponde 404) e clonato in `E:\Documenti\app-casa-backup`
- [x] Chiavi age generate (post-quantum); prova di cifratura e decifratura riuscita
- [x] Chiave privata in due posti: `C:\age-temp\chiave-backup.txt` e chiavetta USB
- [x] Variabile `AGE_RECIPIENT` e 5 segreti inseriti; `PROD_DB_URL` è la stringa Session pooler
- [x] `keep-alive`: avvio manuale verde, `casa-prod` e `casa-dev`
- [x] `backup`: avvio manuale verde (age v1.4.0 con impronta verificata, dump dal pooler, file cifrato nel repo)
- [x] Log del backup senza password né stringa di connessione
- [x] Backup rilanciato dopo l'esclusione delle due tabelle dello storage: verde

## Collaudo del ripristino (`casa-dev`)

- [x] Backup decifrato sul PC con la chiave privata
- [x] Dati caricati su `casa-dev` con `psql` (migrazioni + dati), senza errori
- [x] Conteggi, permessi (36 controlli), Advisor e catalogo come prod
- [x] Accesso da localhost con email e password vere: nome, casa, due membri, scheda Invita
- [x] File decifrati eliminati definitivamente; dati di `casa-dev` svuotati di nuovo; `prova1` e `prova2` ricreati

## Qualità

- [x] Lint, formattazione, tipi, 181 test, build: tutto verde
- [x] `npm audit`: 0 vulnerabilità; override di `glob` ancora necessario
- [x] `@vitejs/plugin-react` 6.3.1: ancora rifiutato da `npm` per il conflitto a monte, non forzato

## Rischi accettati (vedi `DECISIONI.md`)

- [ ] Crittografia del disco del PC **non attiva**: chiave age e password dei database leggibili in caso di furto
      del PC. Da rivalutare.

## Da ricordare (non sono prove)

- Una volta all'anno: controllare che la chiavetta USB si legga e che la chiave sia uguale a quella del PC.
- Se arriva un'email "workflow fallito": tabella in `GUIDA-UTENTE.md`.
- Se cambia la password del database di `casa-prod`: aggiornare il segreto `PROD_DB_URL`.
