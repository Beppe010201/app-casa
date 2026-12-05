# Checklist di prova – Fase 1a (solo `casa-dev`)

Segna `[x]` ciò che hai provato con esito positivo. Fase chiusa il 2026-12-05.

## Impostazioni Auth (`casa-dev`)

- [x] Registrazione libera, accesso anonimo e manual linking spenti; solo il provider Email attivo
- [x] Password minima 6 caratteri, senza obblighi sui tipi; Site URL `http://localhost:5173`
- [x] "Require current password when changing password" attiva; "Secure password change" spenta

## Database e permessi (`casa-dev`)

- [x] Migrazioni applicate; `migration list --remote` allineata (3 locali = 3 remote)
- [x] `supabase/tests/rls_check.sql`: 35 controlli superati, nessuna modifica rimasta
- [x] Advisor: solo i 4 avvisi accettati in `DECISIONI.md`
- [x] Account presenti: solo i 4 di prova (`@example.com`)

## Edge Function `redeem-invite` (`casa-dev`)

- [x] Prova reale: origine non ammessa, chiave mancante, password corta, codice inventato, email già registrata,
      account creato, codice riusato
- [x] Logs: solo eventi fissi, senza email, codici, nomi o password
- [x] Invocations (anche Raw JSON): nessuna traccia del corpo della richiesta

## App sul PC (`npm run dev`, `http://localhost:5173`)

- [x] Accesso, scelta del nome, creazione della casa
- [x] Invito: codice mostrato una volta, copia, scadenza
- [x] Ingresso con codice: account creato ed entrata diretta nella casa, come owner
- [x] Membri visibili a entrambi; invito risultato usato
- [x] Cambio password: rifiutato con la password attuale sbagliata, riuscito con quella giusta
- [x] Errori: codice già usato, password corta, credenziali sbagliate, nome della casa vuoto
- [x] Revoca dell'invito: il codice revocato non funziona più
- [x] Password dimenticata: procedura SQL di `GUIDA-UTENTE.md` provata su `prova4`, istruzioni chiare

## Qualità

- [x] CI su GitHub: `check` e `audit` verdi
- [x] `npm audit`: 0 vulnerabilità; override di `glob` ancora necessario
- [ ] Facoltativa: prova di un errore voluto nella CI (saltata)

## Ancora da provare

- [ ] Le schermate da telefono (Android e iPhone): arriveranno con il sito di produzione in Fase 1b
- [ ] Dalla Fase 0: installazione su iPhone e confronto con le istruzioni di `GUIDA-UTENTE.md`
