# Registro delle decisioni

Per ogni scelta architetturale: data, decisione, motivo, alternative scartate.

## 2026-12-02 — oxlint per il controllo del codice

**Decisione.** Il controllo automatico del codice (lint) usa oxlint. La formattazione usa Prettier.

**Motivo.**

- È lo strumento proposto oggi dal modello ufficiale di Vite.
- Basta un pacchetto, contro i sei previsti con ESLint.
- La regola `no-restricted-imports` protegge l'isolamento dello strato dati: solo `src/data/` può usare il client Supabase.

**Verifica (oxlint 1.96.0).** Con file di prova temporanei, poi eliminati:

| Caso, fuori da `src/data/` | Esito |
|---|---|
| Import normale, di soli tipi, con solo effetti collaterali | Bloccato |
| Riesportazione (`export { … } from`, `export * from`) | Bloccato |
| Import dinamico `import('…')` | Bloccato |
| Import in un componente `.tsx` | Bloccato |
| Sottopercorso del pacchetto (`@supabase/supabase-js/…`) | Bloccato |
| Import da URL esterno (`https://…`) | Bloccato |
| `supabaseClient` importato con alias o percorso relativo | Bloccato |
| `require('…')` | Non visto da oxlint; bloccato da TypeScript nella build |
| Import di un repository di `src/data/` | Consentito |
| Import di Supabase dentro `src/data/` | Consentito |

La prima configurazione (`@supabase/*`) non bloccava sottopercorsi e URL esterni: per questo i modelli sono più ampi.

**Limiti noti.** La regola riconosce il client dal nome del file: deve chiamarsi `supabaseClient`.
Non vede un repository che riesporta il client, un commento che disattiva la regola o una chiamata
`fetch` diretta: questi casi vanno controllati in revisione.

**Alternativa scartata.** ESLint: più diffuso e con più plugin, ma richiede più pacchetti e configurazione.
Resta il ripiego se la regola smettesse di funzionare.

## 2026-12-02 — Permessi espliciti (GRANT) per la Data API di Supabase

**Decisione.** Ogni migrazione che crea una tabella in `public` contiene, insieme: `GRANT` espliciti,
attivazione di RLS, policy. I `GRANT` si danno solo ai ruoli e per le operazioni che servono.
In particolare niente `GRANT` ad `anon` (utenti non autenticati) salvo necessità motivata.
In `supabase/config.jsonc` è impostato `auto_expose_new_tables = false` (riguarda solo il database locale).

**Motivo.** Secondo il [changelog di Supabase](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)
le nuove tabelle di `public` non sono più esposte automaticamente alla Data API: dal 2026-05-30 per i
progetti nuovi (gradualmente), dal 2026-10-30 per quelli esistenti. Senza `GRANT` la richiesta fallisce
con un errore di permessi. `GRANT` e RLS sono due livelli distinti: il primo dice quali operazioni un
ruolo può tentare su una tabella, il secondo su quali righe. Servono entrambi.

**Da verificare in Fase 1.** Con la prima tabella reale, controllare su `casa-dev` i permessi effettivi.
Il changelog non chiarisce funzioni e viste: verificarli caso per caso (le viste vanno create con
`security_invoker`, altrimenti possono aggirare RLS).

**Alternativa scartata.** Riattivare l'esposizione automatica: renderebbe raggiungibile ogni nuova
tabella, anche in caso di dimenticanza.

## 2026-12-02 — Supabase CLI nel progetto, senza database locale

**Decisione.** La CLI è una dipendenza di sviluppo, con versione bloccata. Le migrazioni si provano su `casa-dev`.
Non si usa `supabase config push`: `config.jsonc` contiene valori predefiniti per lo sviluppo locale
(per esempio per email, URL e limiti) che sovrascriverebbero le impostazioni online.

**Motivo.** Stessa versione ovunque; nessun bisogno di Docker sul PC.

**Alternativa scartata.** Database locale con Docker: più isolato, ma più pesante da installare e mantenere.

## 2026-12-02 — Versione di `glob` imposta a `workbox-build`

**Decisione.** In `package.json`, `overrides` impone `glob` 15 a `workbox-build` (dipendenza di `vite-plugin-pwa`).

**Motivo.** `workbox-build` 7.4.1 usa versioni di `glob` e `minimatch` con segnalazioni di gravità media.
Agiscono solo durante la build, non nell'app pubblicata, ma un `npm audit` pulito rende visibili i problemi nuovi.

**Rischio.** È una combinazione non prevista dagli autori. Alla scelta: build riuscita ed elenco dei file
salvati offline identico. Se la build si rompe, questo è il primo punto da controllare.

**Da ricontrollare a ogni fase.** Se `vite-plugin-pwa` o `workbox-build` hanno aggiornato le dipendenze,
**rimuovere l'override** e verificare con `npm audit` e `npm run build`.

**Alternative scartate.** Accettare le segnalazioni; `npm audit fix --force`, che riporta il plugin alla 1.1.0.

## 2026-12-02 — Header di sicurezza e CSP

**Decisione.** `public/_headers` definisce gli header per Cloudflare Pages. La Content-Security-Policy parte da
"tutto vietato" e riapre solo ciò che l'app usa. `connect-src` consente `https://` e `wss://` (realtime) verso
l'host Supabase **della singola build**: la build sostituisce `__SUPABASE_HOST__` con l'host della configurazione.

**Motivo.** Se del codice malevolo entrasse nell'app, non potrebbe inviare dati altrove, nemmeno a un altro
progetto Supabase. Produzione e anteprime usano progetti diversi; nessun identificativo finisce nel repo.

**Conseguenze.**

- Zod va importato da `src/lib/zod.ts`, che disattiva l'uso di `eval` (vietato dalla CSP). Lo impone oxlint.
- Ogni nuova risorsa esterna, o le foto da Supabase Storage (Fase 6, `img-src`), richiede di aggiornare la CSP.
- Non attivare Cloudflare Web Analytics: inserisce uno script esterno, che verrebbe bloccato.

**Alternative scartate.** `*.supabase.co`: più semplice, ma ammette qualsiasi progetto Supabase.
Consentire `unsafe-eval` per Zod: indebolisce la CSP.

## 2026-12-02 — Progetti Supabase per ambiente

**Decisione.** Il sito di produzione usa `casa-prod`, le anteprime di Cloudflare e il PC di sviluppo usano
`casa-dev`. I valori di `casa-prod` stanno solo su Cloudflare. In Fase 0 su `casa-prod` si fa solo il controllo
di raggiungibilità, senza migrazioni.

**Motivo.** Le prove non toccano mai i dati reali e dal PC non si può usare per sbaglio il progetto di produzione.

**Alternativa scartata.** Usare `casa-dev` ovunque in Fase 0: avrebbe richiesto di cambiare configurazione più avanti.

## 2026-12-02 — Configurazione validata anche nella build

**Decisione.** Le variabili d'ambiente si validano con Zod all'avvio dell'app e prima di ogni build.
Una chiave segreta in una qualsiasi variabile `VITE_` ferma la build.

**Motivo.** Le variabili `VITE_` finiscono nel sito pubblicato: un controllo solo all'avvio arriverebbe tardi.

**Alternativa scartata.** Solo il controllo all'avvio.

## 2026-12-02 — Aggiornamento della PWA

**Decisione.** Il service worker nuovo si attiva subito, ma la pagina aperta non viene ricaricata: la versione
nuova compare alla riapertura. In memoria vanno solo i file dell'app, mai le risposte di Supabase.

**Motivo.** Nessun ricaricamento improvviso mentre si usa l'app. I dati offline saranno gestiti con Dexie (Fase 2).

**Da rivalutare in Fase 2.** Con le modifiche offline può servire un avviso "nuova versione disponibile".

**Alternativa scartata.** Ricaricamento automatico: potrebbe far perdere ciò che si sta scrivendo.

## 2026-12-02 — Cartella `.claude/` esclusa dal repository

**Decisione.** `.claude/` è interamente in `.gitignore`.

**Motivo.** Contiene permessi personali e impostazioni locali, che non devono finire in un repository pubblico.

**Alternativa scartata.** Esclusione parziale: anche `settings.json` contiene permessi personali.

## 2026-12-03 — Cloudflare Pages per l'hosting

**Decisione.** L'app è pubblicata con Cloudflare Pages, collegato a GitHub. L'app GitHub di Cloudflare vede
solo questo repository. Le variabili di produzione sono di `casa-prod`, quelle delle anteprime di `casa-dev`.

**Motivo.** È la scelta di `CLAUDE.md`, semplice per un sito di soli file e senza configurazione specifica nel codice.

**Da rivedere in futuro.** Per i nuovi siti collegati a Git la
[documentazione di Cloudflare](https://developers.cloudflare.com/pages/get-started/git-integration/) oggi consiglia
Workers Builds. Non abbiamo trovato una data di dismissione di Pages: ricontrollare a ogni versione dell'app.

**Attenzione.** Le anteprime sono pubbliche per impostazione predefinita: devono usare solo `casa-dev`, mai dati reali.
Le variabili inserite alla creazione del progetto valgono per entrambi gli ambienti e vanno separate a mano.

**Alternativa scartata.** Cloudflare Workers: consigliato per i nuovi progetti, ma richiede una configurazione
dedicata che oggi non serve.

## 2026-12-04 — Variabili Cloudflare senza prefisso `VITE_`

**Situazione.** Nel progetto Pages comparivano `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`, senza prefisso,
con i valori di `casa-prod`, sia in Production sia in Preview. Non sono state aggiunte da noi.

**Verifica.** Nessun file del progetto le legge: Vite e `vite.config.ts` caricano solo le variabili `VITE_`;
la configurazione della CLI Supabase non le usa e la CLI non gira nella build di Cloudflare.

**Decisione.** Eliminarle in entrambi gli ambienti. Non sono segrete, ma in Preview puntano a `casa-prod`:
un uso futuro per errore toccherebbe i dati reali.

**Regola.** Su Cloudflare restano solo le variabili `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`,
diverse per ambiente. Mai chiavi segrete: il controllo della build blocca solo quelle con prefisso `VITE_`.

## 2026-12-04 — Indirizzo di produzione nella guida utente

**Decisione.** `docs/GUIDA-UTENTE.md` riporta l'indirizzo del sito di produzione. L'utente sa che diventa pubblico.

**Motivo.** Chi usa l'app deve trovare l'indirizzo nella guida, senza chiederlo.

**Conseguenze.** L'indirizzo non è un segreto e la sicurezza non dipende dal tenerlo nascosto: l'accesso ai dati
sarà protetto da login, solo su invito, e RLS (Fase 1). Il reference ID di `casa-prod` era già visibile a chiunque
apra il sito (CSP e codice dell'app); quello di `casa-dev` resta fuori dal repo. Gli indirizzi delle anteprime
non vanno scritti nel repo.

**Alternativa scartata.** Comunicare l'indirizzo solo a voce: più riservato, ma la guida resterebbe incompleta.

## 2026-12-04 — Keep-alive e backup nel repository privato

**Decisione.** I workflow programmati di keep-alive e di backup cifrato stanno nel repository privato
`app-casa-backup`, non in quello pubblico del codice. Nel repository pubblico resta solo la CI, che parte a ogni
push e pull request. Modifica lo schema in `CLAUDE.md` §3; approvata dall'utente.

**Motivo.**

- GitHub disattiva i workflow programmati dopo 60 giorni senza attività **solo nei repository pubblici**.
- Il backup fa un commit ogni settimana nel repository privato, che resta comunque attivo.
- La stringa di connessione al database, il segreto più potente, non compare mai nel repository pubblico,
  nemmeno come nome di variabile.

**Costo.** I repository privati gratuiti hanno 2000 minuti di Actions al mese; ne servono circa 20.

**Alternative scartate.** Keep-alive nel repository pubblico con commit periodici automatici (cronologia sporca e
permessi di scrittura al workflow) o con riattivazione via API (non documentata come metodo affidabile).

## 2026-12-04 — Ruoli nella casa: anche l'invitato entra come owner

**Decisione.** La colonna `role` di `household_members` ammette `owner` e `member`, ma chi entra con un codice
invito diventa **owner**: le due persone hanno gli stessi diritti (rinominare la casa, creare e revocare inviti).

**Motivo.** Scelta dell'utente: la casa è gestita alla pari.

**Conseguenze.** Il ruolo `member` resta disponibile per eventuali usi futuri (per esempio un ospite con meno
diritti), senza bisogno di cambiare lo schema.

**Alternativa scartata.** Invitato come `member`: avrebbe creato una differenza di diritti non voluta.

## 2026-12-04 — Lunghezza minima della password: 6 caratteri

**Decisione.** Su Supabase resta la lunghezza minima predefinita, 6 caratteri, senza obblighi sui tipi di
carattere. Lo stesso valore vale in tutto il progetto: `supabase/config.jsonc`, validazione Zod dei form
dell'app e della Edge Function `redeem-invite`.

**Motivo.** Scelta dell'utente, che ha preferito il predefinito di Supabase alla proposta iniziale di 12.

**Rischio accettato.** L'indirizzo dell'app è pubblico e la password è l'unica protezione dell'account: una
password corta è più facile da indovinare. Supabase limita i tentativi di accesso, ma non basta a compensare.
La guida utente consiglia comunque password più lunghe (una frase).

**Alternativa scartata.** Minimo di 12 caratteri (proposta iniziale).

## 2026-12-04 — Verifica dei permessi effettivi (chiude il punto aperto della Fase 0)

**Esito.** Su `casa-dev`, con le prime tabelle reali, i `GRANT` effettivi coincidono con quelli della migrazione:
`anon` non ha nessun permesso; `authenticated` ha SELECT sulle tabelle e UPDATE solo sulle colonne previste;
`service_role` non ha accesso diretto alle tabelle. RLS è attiva su tutte le tabelle.
Lo script `supabase/tests/rls_check.sql` (35 controlli) si spaccia per i vari ruoli e utenti e termina sempre con
un errore voluto, così Postgres annulla ogni modifica. Si esegue solo su `casa-dev`.

**Attenzione.** Le viste `information_schema` (`role_table_grants`, `column_privileges`) risultano vuote con la CLI:
mostrano solo i permessi visibili al ruolo che interroga. Per i permessi reali leggere `pg_class.relacl`,
`pg_attribute.attacl` e `pg_proc.proacl`.

**Funzioni.** Una funzione nuova è eseguibile da tutti (`PUBLIC`) finché non si revoca il permesso: ogni migrazione
fa `REVOKE ALL` e poi concede `EXECUTE` solo ai ruoli che servono.

## 2026-12-04 — Funzioni di supporto nello schema `private`

**Decisione.** I controlli usati dalle policy, le funzioni dei trigger e le utilità interne stanno nello schema
`private`, che la Data API non espone. In `public` restano solo le funzioni che l'app o una Edge Function chiamano,
ciascuna con i propri controlli interni. `authenticated` ha `USAGE` su `private`, necessario perché le policy
girano con l'identità di chi fa la richiesta. La regola è in `CLAUDE.md` §4.

**Motivo.** L'Advisor di Supabase segnalava come chiamabili dall'API i controlli `is_household_member`,
`is_household_owner` e `shares_household_with`. Non rivelavano dati di altre case, ma erano porte aperte senza motivo.

**Alternativa scartata.** Lasciarle in `public` revocando `EXECUTE`: impossibile, perché le policy devono poterle eseguire.

## 2026-12-04 — Avvisi dell'Advisor accettati

**Decisione.** Restano tre avvisi "Signed-In Users Can Execute SECURITY DEFINER Function", tutti voluti:
`create_household`, `create_invite`, `revoke_invite`. Sono le azioni che l'app deve poter chiamare.
Ognuna controlla al suo interno chi la chiama: un utente autenticato, owner della casa, senza un'altra casa.
Le funzioni dell'invito per la Edge Function (`invite_is_valid`, `redeem_invite`) sono eseguibili solo da `service_role`.

**Da ricontrollare.** A ogni nuova migrazione, rilanciare l'Advisor: un avviso nuovo va corretto o motivato qui.

## 2026-12-04 — Protezione dalle password trapelate non disponibile

**Situazione.** L'opzione "Prevent use of leaked passwords" di Supabase Auth, che confronta le password con l'archivio
HaveIBeenPwned, non è attivabile nel piano gratuito. L'Advisor continuerà a segnalarla.

**Decisione.** Limite del piano gratuito, accettato (principio "costo zero"). Insieme al minimo di 6 caratteri,
la sicurezza delle password dipende dalle persone: la guida utente consiglia frasi lunghe e password non riusate.

**Da rivalutare.** Se in futuro l'opzione diventasse gratuita, attivarla su entrambi i progetti.

**Nota (2026-12-05).** Su `casa-prod` l'Advisor, lanciato con `--remote=<ref>` (progetto non collegato alla CLI),
non mostra questo avviso, ma l'utente ha verificato nella dashboard che l'opzione è non disponibile come su dev.
Quindi su prod gli avvisi attesi sono 3; l'impostazione va controllata nella dashboard, non dall'Advisor.

## 2026-12-04 — Edge Function `redeem-invite`

**Decisione.** L'account della persona invitata lo crea la Edge Function `redeem-invite`, con la chiave segreta che
Supabase le fornisce (`SUPABASE_SECRET_KEYS`). La chiave non passa mai dall'utente né dal repo. Ordine fisso:
validazione → codice valido? → creazione account → `redeem_invite`. Se l'ultimo passo fallisce, l'account appena
creato viene cancellato.

**Privacy.**

- Nei log solo eventi fissi (`invalid_invite`, `email_taken`…) e codici d'errore del backend, mai password, codice,
  email, nome, corpo o header della richiesta. Gli errori imprevisti si registrano solo con il nome della classe.
  Un test Vitest lo verifica in tutti i casi d'errore.
- "Email già registrata" (`email_taken`) compare solo dopo che il codice è risultato valido: chi non ha un invito
  non può scoprire quali email hanno un account.
- Le risposte usano codici (`invalid_invite`…), non testi: i messaggi in italiano sono compito dell'app.
- I dati viaggiano solo nel corpo della richiesta, mai nell'URL. Verificato dall'utente il 2026-12-04 su `casa-dev`,
  dopo la prova reale: nei Logs della funzione solo gli eventi attesi; nel dettaglio delle Invocations (compreso il
  Raw JSON) nessuna traccia del corpo, di email, password, codice o nome.
  Da ricontrollare a ogni modifica della funzione.

**Controlli d'ingresso.** `verify_jwt = false`, perché con le nuove chiavi il controllo del gateway non autentica
nessuno (documentazione Supabase sulle API key). La funzione accetta solo `POST` da origini in `ALLOWED_ORIGINS`,
un'impostazione della funzione, non nel repo. `https://*.<dominio>` ammette un solo livello, per le anteprime di
Cloudflare. Richiede la chiave pubblica nell'header `apikey` e un corpo di al massimo 4 KB.
Contro chi prova a indovinare i codici: 60 bit casuali, 48 ore di validità, uso singolo.

**Struttura.** La logica sta in `supabase/functions/_shared/` senza codice specifico di Deno: è controllata da
TypeScript (`tsconfig.functions.json`) e testata con Vitest. `index.ts` è solo l'involucro Deno. `inviteRules.ts`
contiene le regole comuni ad app e funzione (password minima 6, alfabeto e lunghezza del codice).
oxlint consente il client Supabase e Zod in `supabase/functions/`, ma vieta gli import da URL.

**Dipendenze.** `npm:@supabase/supabase-js@2.120.0` e `npm:zod@4.6.7`, versioni esatte uguali all'app, in
`deno.json`. Deno non è installato sul PC, quindi non c'è `deno.lock`. Zod non ha dipendenze; supabase-js fissa
a versione esatta i propri sottopacchetti (`auth-js`, `postgrest-js`…), mentre le loro dipendenze di secondo livello
possono usare intervalli. Rischio basso, accettato; da rivedere se si installa Deno.

**Alternative scartate (Edge Function).** Creare anche il secondo account dalla dashboard: chi gestisce conoscerebbe la password
dell'altra persona. Installare Deno solo per il lockfile: un programma in più, per un vantaggio limitato oggi.

## 2026-12-04 — Cambio password con la password attuale

**Decisione.** `authRepo.changePassword(attuale, nuova)` verifica la password attuale con un accesso
(`signInWithPassword`) e solo se è corretta imposta la nuova con `updateUser`, inviando anche `current_password`.
Password attuale sbagliata → errore `wrong_password`, nessuna modifica. Il form chiede password attuale, nuova
(6–72 caratteri, diversa dall'attuale) e conferma.

**Motivo.** Richiesta dell'utente: chi trova un dispositivo con l'app aperta non deve poter cambiare la password.
Il controllo nell'app funziona con qualunque impostazione del server. L'opzione di Supabase "richiedi la password
attuale" sposterebbe la verifica sul server: è la difesa vera contro chi ha solo il gettone di sessione e chiama l'API
direttamente, saltando l'app.

**"Require current password when changing password": attiva.** Attivata dall'utente su `casa-dev` il 2026-12-04;
**da attivare anche su `casa-prod` in Fase 1b** (promemoria in `CLAUDE.md`). Con l'opzione attiva, il server
rifiuta un cambio password senza la password attuale corretta, anche se la richiesta non arriva dall'app.

**"Secure password change" (riautenticazione): spenta**, su scelta dell'utente. Se la sessione ha più di 24 ore, Supabase chiede
un codice (nonce) inviato per email. Senza un server SMTP personalizzato, il servizio email di Supabase consegna solo
agli indirizzi del team del progetto, 2 messaggi all'ora ([documentazione](https://supabase.com/docs/guides/auth/auth-smtp)).
Il codice non arriverebbe alla seconda persona, che non potrebbe più cambiare la password. La verifica della password
attuale dà una protezione simile senza email.

**Alternative scartate (cambio password).** Cambio password senza password attuale (comportamento predefinito di Supabase).
Riautenticazione via email: richiederebbe un servizio SMTP esterno.

## 2026-12-04 — Password dimenticata: password temporanea via SQL

**Decisione.** Per ora una password dimenticata si reimposta con un comando SQL nell'editor della dashboard
Supabase, che imposta una password temporanea per un'email (procedura e avvertenze in `docs/GUIDA-UTENTE.md`).
La persona la cambia subito dal Profilo.

**Motivo.** Scelta dell'utente come soluzione immediata. Nessuna chiave segreta sul PC, nessuna email necessaria.
La dashboard non permette di impostare una password: nel pannello di un utente (verificato dall'utente su `casa-dev`,
2026-12-04) ci sono solo "Reset password – Send password recovery" e "Send magic link". Entrambe funzionano via email,
che senza SMTP esterno non arriva alla seconda persona. Procedura provata dall'utente su `prova4`: funziona e le
istruzioni sono chiare.
Verificato su `casa-dev` (in sola lettura) che le password salvate da Supabase e quelle prodotte da
`extensions.crypt(…, gen_salt('bf', 10))` hanno lo stesso formato: bcrypt `$2a$`, costo 10.

**Rischi accettati.** La colonna `auth.users.encrypted_password` è interna: Supabase avverte che gli oggetti dello
schema `auth` possono cambiare. L'editor SQL conserva la cronologia, quindi la password deve essere temporanea.
Il comando aggiorna una sola riga e si ferma se l'email non esiste.

**Rimandato.** Una Edge Function con cui un owner imposta una password temporanea per chi vive nella stessa casa,
direttamente dall'app (fase da decidere). L'API di amministrazione documentata (`auth.admin.updateUserById`)
richiede la chiave segreta, che può stare solo in una Edge Function.

**Alternative scartate.** Eliminare l'account e reinvitare: si perde il collegamento ai dati ("chi ha fatto cosa").
Script sul PC con l'API di amministrazione: richiederebbe la chiave segreta sul PC.

## 2026-12-05 — Avvisi Dependabot attivi, senza pull request automatiche

**Decisione.** Sul repository GitHub sono attivi gli **avvisi** Dependabot (attivati dall'utente il 2026-12-05):
GitHub segnala le dipendenze con vulnerabilità note. **Non** sono attive le pull request automatiche di
aggiornamento.

**Motivo.** Un avviso arriva anche tra una fase e l'altra, senza aspettare l'`npm audit` di fine fase.
Gli aggiornamenti restano decisi a mano, uno alla volta, con conferma dell'utente (regola 6 di `CLAUDE.md`).

**Conseguenze.** Gli SHA delle azioni fissati nei workflow vanno aggiornati a mano ogni tanto.

**Alternativa scartata (per ora).** Pull request automatiche di Dependabot: comode, ma porterebbero modifiche
che non passano dal piano e dalla conferma.

## 2026-12-05 — Workflow CI nel repository pubblico

**Decisione.** `.github/workflows/ci.yml` parte a ogni push e pull request, con due lavori:

- `check` esegue `npm ci`, lint, formattazione, tipi, test e build;
- `audit` esegue `npm audit`, separato, così una nuova vulnerabilità si distingue da un errore nel codice.

La build usa valori segnaposto non segreti (`https://ci-placeholder.supabase.co`, `sb_publishable_ci-placeholder`).

**Sicurezza.**

- Permessi minimi (`contents: read`).
- Nessun segreto.
- `persist-credentials: false`: il token di GitHub non resta sul runner.
- Azioni fissate al commit SHA completo, recuperato con `git ls-remote` dai repository ufficiali:
  `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0.
- Node dalla stessa `.nvmrc` del PC.
- Un push nuovo annulla il controllo ancora in corso sullo stesso ramo.

**Non programmato**: la disattivazione dopo 60 giorni non lo riguarda.

**Manutenzione.** Gli SHA si aggiornano a mano (gli avvisi Dependabot segnalano le vulnerabilità, non le nuove
versioni). Facoltativo: rendere obbligatorio il controllo `check` prima di unire una pull request in `main`.

**Alternativa scartata.** Etichette di versione (`@v7`): più comode, ma il proprietario può spostarle su codice diverso.

## 2026-12-05 — `keep_alive()`: l'unica funzione concessa ad `anon`

**Decisione.** La migrazione `20261205160902_keep_alive.sql` aggiunge `public.keep_alive()`, che restituisce solo
l'ora del database. `EXECUTE` è concesso ad `anon` e `authenticated` (revocato a tutti gli altri). È l'**unica**
cosa che `anon` può fare: nessuna tabella, nessun'altra funzione.

**Motivo.** Supabase sospende i progetti gratuiti dopo circa 7 giorni senza attività. Il workflow di keep-alive
(repo privato `app-casa-backup`) gira senza login, con la sola chiave pubblica, e deve fare una vera richiesta al
database.

**Sicurezza.**

- Non legge tabelle e non restituisce dati: solo `now()`.
- `security invoker`: gira con i diritti di chi chiama, mai con quelli del proprietario.
- `search_path` vuoto, come tutte le altre funzioni.
- Verificata su `casa-dev`: controllo 6b di `supabase/tests/rls_check.sql`, e prova HTTP con la chiave pubblica
  (`keep_alive` risponde 200; `create_household` e la lettura di `profiles` rispondono 401).

**Alternative scartate.**

- Leggere una tabella vera con `anon`: richiederebbe di aprire una tabella (o una policy) a chi non ha fatto
  l'accesso.
- Usare la chiave segreta nel workflow: funzionerebbe, ma metterebbe la chiave più potente in un posto in più
  per un'operazione che non ne ha bisogno.
- Una richiesta che non arriva al database (per esempio solo all'API di Auth): non è detto che conti come attività.

## 2026-12-05 — Script dei permessi autonomo

**Decisione.** `supabase/tests/rls_check.sql` crea da sé due account temporanei (`rls-check-a/b@example.invalid`)
invece di usare `prova1` e `prova2`; come tutto il resto, spariscono con l'annullamento finale.

**Motivo.** Dopo le prove dell'app, `prova1` e `prova2` hanno una casa e lo script si fermava al controllo
iniziale. Ora si può rilanciare dopo ogni migrazione senza preparare dati. Resta da usare **solo su `casa-dev`**.

## 2026-12-05 — Librerie per i test dei componenti

**Decisione.** Dipendenze di sviluppo, a versione esatta: `happy-dom` (un browser simulato in memoria),
`@testing-library/react` e `@testing-library/dom` (montano un componente e lo cercano come lo vede un utente: per
ruolo ed etichetta), `@testing-library/user-event` (clic e tastiera realistici). Si attivano solo nei file di test
che iniziano con `// @vitest-environment happy-dom`; gli altri test restano in Node come prima.

**Motivo.** Il pulsante "occhio" delle password va provato con clic, Tab, Invio e Spazio e con l'invio del form:
senza un browser simulato non si può. Le stesse librerie serviranno per i componenti delle fasi successive.
Non entrano nell'app pubblicata.

**Alternativa scartata.** `react-dom/server` (già installato): verifica solo l'aspetto iniziale, non il clic né la
tastiera.

## 2026-12-05 — Pulsante "occhio" accanto all'input, non sopra

**Decisione.** `PasswordField` (in `src/components/`) riusa `TextField` con una nuova proprietà `trailing`: il
pulsante sta **accanto** all'input, dentro lo stesso bordo, invece che sovrapposto all'input.

**Motivo.** I password manager (Chrome, Edge, Bitwarden, 1Password...) disegnano le loro icone dentro il campo, a
destra: un pulsante sovrapposto le coprirebbe o verrebbe coperto. Altre scelte per il riempimento automatico:

- il campo non cambia mai `name`, `id` e `autocomplete`, ma solo `type`;
- prima dell'invio del form la password torna di tipo `password`, perché alcuni browser propongono di salvarla
  solo da un campo di quel tipo;
- `autocomplete` è obbligatorio nel componente (`current-password` o `new-password`).

L'occhio nativo di Edge (`::-ms-reveal`) è nascosto in `src/index.css`, per non averne due. Le icone sono SVG
nel codice: nessuna risorsa esterna, CSP invariata.

## 2026-12-07 — Dove si conserva la chiave privata dei backup

**Decisione (dell'utente).** Niente password manager. La chiave privata age resta in due posti:

1. il file `C:\age-temp\chiave-backup.txt` sul PC, fuori dai repository e in una cartella non sincronizzata
   con il cloud;
2. una copia su chiavetta USB.

Prima di questa scelta l'utente ha verificato che la chiave funziona: un testo cifrato con la chiave pubblica è
stato decifrato correttamente. Sostituisce il piano iniziale (password manager + copia offline, con cancellazione
del file dal PC).

**Rischi accettati e mitigazioni.**

- **Chiave in chiaro sul PC.** Chi usa l'account Windows, o un programma malevolo, può leggerla. Sullo stesso PC
  ci sono anche le credenziali Git, quindi potrebbe arrivare anche ai backup. Mitigazioni consigliate in
  GUIDA-UTENTE: account Windows protetto da password e crittografia del disco (Crittografia dispositivo o
  BitLocker), che protegge il file se il PC viene rubato.
- **Cancellazione per errore.** Il nome della cartella contiene "temp". La guida avverte di non cancellarla, e
  la copia sulla chiavetta resta la riserva.
- **Chiavetta che si rovina.** La guida prevede un controllo all'anno.

**Alternative scartate.**

- Password manager: scartato dall'utente.
- Solo la copia offline: un solo posto, e se la chiavetta si guasta i backup diventano illeggibili.

## 2026-12-08 — Workflow keep-alive e backup nel repository privato

**Decisione.** Il repository privato `app-casa-backup` contiene due workflow, approvati dall'utente. Le azioni
sono fissate al commit SHA: `actions/checkout` v7.0.1 e `supabase/setup-cli` v3.2.0, con la CLI alla 3.5.0.

- **`keep-alive.yml`**
  - Quando: lunedì e giovedì alle 06:23 UTC, più l'avvio manuale.
  - Cosa fa: chiama `keep_alive()` su `casa-prod` e su `casa-dev` con la chiave pubblica.
  - In caso di errore: 3 tentativi, poi il workflow fallisce e GitHub manda un'email.
  - Permessi sul repository: nessuno.
  - Limite: non riattiva un progetto già sospeso; quello si fa dalla dashboard.
- **`backup.yml`**
  - Quando: domenica alle 02:17 UTC, più l'avvio manuale.
  - Cosa salva: con `supabase db dump`, ruoli, schema e dati di `casa-prod`. I dati comprendono `auth` (gli
    account) e `storage`; restano esclusi solo gli schemi interni che la piattaforma ricrea da sé (verificato con
    `--dry-run` su `casa-dev`).
  - Controlli: il backup viene rifiutato se un file è vuoto o se mancano `auth.users` o `public.households`.
  - Cifratura: `tar` dei tre file, cifrato con age usando solo `AGE_RECIPIENT`, la chiave pubblica.
  - Dove finisce: commit di `backups/AAAA-MM-GG.tar.age`. I file più vecchi di 26 settimane escono dalla
    cartella, ma restano nella cronologia Git.
  - Permessi: `contents: write`, solo per il commit.
  - File in chiaro: il dump esiste solo in `$RUNNER_TEMP` e viene cancellato alla fine del passaggio, con
    `trap`. Nessun artifact.
  - Log: oltre al segreto intero, che GitHub nasconde da sé, viene nascosta anche la sola password del
    database (`::add-mask::`).
- **Connessione**: Session pooler (porta 5432) con l'utente `postgres`, secondo quanto previsto dal piano. Se
  cambia la password del database, va aggiornato il segreto `PROD_DB_URL`.

**Motivo.** Quanto all'orario, la notte tra sabato e domenica è il momento con meno uso. I minuti non tondi
evitano i picchi di GitHub, dove i workflow programmati possono partire in ritardo. Quanto alle 26 settimane,
ogni backup pesa pochi KB, e sei mesi permettono di tornare indietro anche se un errore si scopre tardi.

**Alternative scartate.**

- Artifact di GitHub Actions: scadono, e sono un posto in più dove stanno i dati.
- Un ruolo del database in sola lettura dedicato: leggere lo schema `auth` richiede permessi che gestisce Supabase.
- Backup anche di `casa-dev`: contiene solo dati di prova.

## 2026-12-08 — Rischio accettato: disco del PC non cifrato

**Situazione.** Sul PC dell'utente ci sono, in chiaro:

- la chiave privata age, in `C:\age-temp\chiave-backup.txt`;
- le password dei database di `casa-prod` e `casa-dev`, in file locali accanto alla chiave.

La crittografia del disco (Crittografia dispositivo o BitLocker) **non è attiva**.

**Decisione (dell'utente).** Per ora non si attiva. Il rischio è accettato.

**Rischio.**

- Con il furto del PC, o con l'accesso fisico al disco, chi lo legge può decifrare tutti i backup, che
  contengono i dati della casa e gli account, ed entrare nei database.
- Lo stesso vale per un programma malevolo che giri con l'account Windows dell'utente, anche con la
  crittografia attiva.

**Mitigazioni presenti.**

- Account Windows con password.
- Cartella fuori dai repository e non sincronizzata con il cloud.
- Repository dei backup privato.

**Se succede.** Si rigenera la coppia di chiavi age e si aggiorna `AGE_RECIPIENT`. Si reimpostano le password
dei database e si aggiorna `PROD_DB_URL`. Si valuta se cancellare dal repository i backup vecchi.

**Da rivalutare.** Attivare la crittografia del disco è gratuito su Windows 11 Pro: si può fare in qualsiasi
momento.

## 2026-12-08 — Credenziale temporanea di `casa-dev` comparsa nel terminale

**Fatto.** Durante la verifica del contenuto del dump, `supabase db dump --dry-run` su `casa-dev` ha stampato la
password del **ruolo di accesso temporaneo** che la CLI crea a ogni comando.

**Decisione (dell'utente).** Nessuna azione: il ruolo è temporaneo e `casa-dev` contiene solo dati di prova.
**Regola**: non usare `--dry-run` di `db dump` su `casa-prod`, né nei workflow.

## 2026-12-08 — Backup: due correzioni dopo il primo avvio

**1. Il segreto era la stringa della connessione diretta.** Il primo avvio cercava
`db.<ref>.supabase.co`, che è raggiungibile solo in IPv6, e i runner di GitHub non lo raggiungono ("Network
is unreachable"). Una prova in locale su `casa-dev` ha mostrato che la CLI 3.5.0 usa l'host scritto nella
stringa, senza cambiarlo: la prova usava una password finta e un `--dry-run` solo su dev. L'utente ha
sostituito `PROD_DB_URL` con la stringa **Session pooler**.

Il workflow ora controlla, senza stamparla, che la stringa abbia host `*.pooler.supabase.com` e porta `5432`.
Così rifiuta subito sia la connessione diretta sia il Transaction pooler (porta 6543).

**2. age di Ubuntu non supporta le chiavi post-quantum.** `age-keygen` 1.4.0, installato sul PC con winget,
genera chiavi `age1pq1…`. La versione di `apt` su Ubuntu 24.04 le scambiava per un plugin esterno, che non
trovava. Si tengono le chiavi dell'utente e il workflow scarica la release ufficiale **age v1.4.0**
(`linux-amd64`), controllando l'impronta SHA-256
`63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd`.

Verifiche fatte prima di adottarla:

- impronta pubblicata da GitHub uguale a quella calcolata sul file scaricato;
- impronta del pacchetto Windows uguale nel catalogo winget, che è una fonte indipendente;
- contenuto del pacchetto controllato senza eseguirlo.

In più, il workflow rifiuta un file cifrato vuoto.

**Manutenzione.** Dependabot non segue questa versione. Per aggiornare age si cambiano insieme `AGE_VERSION` e
`AGE_SHA256` in `backup.yml`, con la stessa verifica, e si aggiorna age anche sul PC.

**Alternative scartate.**

- Rigenerare chiavi non post-quantum: sarebbero compatibili con age di Ubuntu, ma age 1.4 le sconsiglia per
  dati da conservare a lungo.
- Compilare age dai sorgenti sul runner: più lento, e servirebbe comunque fissare una versione.

## 2026-12-08 — Collaudo del backup: ripristino "migrazioni + dati"

**Esito.** Il backup del 2026-12-08 è stato decifrato sul PC con la chiave dell'utente e caricato su `casa-dev`,
dopo averne svuotato i dati.

Verifiche dopo il caricamento:

- 2 account con password e identità;
- 1 casa, con 2 membri owner e 2 profili;
- 4 migrazioni registrate e trigger su `auth.users` presente;
- 36 controlli dei permessi superati;
- Advisor con i 4 avvisi attesi;
- catalogo identico a prod: 56 righe, stessa impronta.

L'utente è entrato da localhost con le credenziali vere di prod. Alla fine i file decifrati sono stati eliminati
definitivamente e i dati di `casa-dev` svuotati di nuovo; l'utente ha ricreato `prova1` e `prova2`.

**Decisione: il ripristino si fa con le migrazioni più `data.sql`.** Il dump dello schema esclude tutto lo
schema `auth`, quindi anche il trigger `on_auth_user_created`: il collegamento che crea il profilo dei nuovi
account. Ripristinando la struttura da `schema.sql`, i nuovi inviti creerebbero account senza profilo. Le
migrazioni invece ricreano tutto e tengono allineata la cronologia delle migrazioni. `schema.sql` resta nel
backup come riferimento. La procedura è in GUIDA-UTENTE.

**Decisione: le tabelle `storage.buckets_vectors` e `storage.vector_indexes` sono escluse dal dump dei dati.**
Le usano i "vector bucket" di Supabase, che l'app non usa. Il ruolo `postgres` non ha permessi di scrittura su
di esse, quindi anche il loro `COPY` vuoto bloccava il caricamento (`permission denied`). Il workflow ora usa
`-x storage.buckets_vectors,storage.vector_indexes`. Se un giorno l'app usasse i vector bucket, andrà rivisto.

**Decisione: strumenti client di PostgreSQL 17 sul PC.** Installati con
`winget install PostgreSQL.PostgreSQL.17 --override "--mode unattended --disable-components server,pgAdmin,stackbuilder"`.

- Versione 17.12.
- Verificato che non ci sono servizio, cartella dati e pgAdmin.
- `psql` non è nel PATH: si usa il percorso completo.

Servono perché `data.sql` usa `COPY … FROM stdin`, che solo `psql` sa caricare.

**Alternative scartate.**

- Ripristino via API con la CLI: non accetta `COPY … FROM stdin`.
- Ripristino in un workflow GitHub: servirebbe la chiave privata su GitHub.
- Docker sul PC: molto più pesante.

## 2026-12-08 — Fase 2 divisa in 2a (online, dev) e 2b (offline, prod)

**Decisione.** La Fase 2 si divide in due parti, come la Fase 1:

- **2a**: database, strato dati, aggiornamento in tempo reale, schermate, modelli e test, solo su `casa-dev`;
- **2b**: copia locale e coda delle modifiche offline, gestione dei conflitti, passaggio a `casa-prod`.

**Motivo.** La parte offline è la più delicata: due telefoni modificano la stessa lista anche senza rete.
Conviene costruirla su una lista online già provata. Si va su prod solo con una lista che funziona anche senza
rete.

## 2026-12-08 — Lista spesa: categorie della casa invece dei reparti per negozio

**Decisione.** Le voci hanno una **categoria della casa** (`shopping_categories`: nome, emoji, colore, ordine),
valida per tutte le liste. Ci sono 10 categorie di partenza, create per ogni casa come righe normali, quindi
modificabili ed eliminabili: Frutta e verdura, Pane, Carne, Pesce, Formaggi, Latticini, Surgelati, Dispensa,
Bevande, Casa e igiene.

Comportamento della lista:

- è raggruppata per categoria, nell'ordine scelto;
- una voce spuntata ha tutto il testo barrato e va **in fondo alla propria categoria**;
- "Togli i presi" **elimina** le voci spuntate, mentre il catalogo dei suggerimenti resta;
- se si elimina una categoria, le sue voci restano, nel gruppo "Senza categoria".

Lo schema in `CLAUDE.md` §6 è aggiornato: niente `store_aisles` né `aisle_id`.

**Motivo.** È la richiesta dell'utente: un solo ordine "da reparto", valido ovunque. Il legame con i negozi
arriva con la versione 2 della lista spesa.

**Alternativa scartata.** Reparti diversi per ogni negozio (`store_aisles`): più complessi da tenere aggiornati e
non richiesti.

## 2026-12-08 — Modelli di lista anticipati, con la tabella generica `templates`

**Decisione.** I modelli di lista ("Salva come modello", "Nuova lista da modello") si fanno in Fase 2 invece che
in Fase 5, su richiesta dell'utente. Si crea già la tabella **generica** `templates` di §5.3 (`target_type`,
`payload` jsonb, `schema_version`, `is_builtin`), usata per ora con il solo `target_type = 'list'`. Non ci sono
modelli iniziali: li creano gli utenti.

`list_items.custom_fields` nasce già, vuoto e senza interfaccia. La Fase 5 aggiungerà gli altri tipi di modello
e i campi personalizzati (`field_definitions`).

**Motivo.** Così i modelli non vanno rifatti in Fase 5: si estende la stessa tabella.

## 2026-12-08 — Lista spesa: scelte dell'interfaccia senza nuove librerie

**Decisione.**

- **Navigazione** con l'indirizzo dopo il `#` (es. `#/spesa/<id>`), scritta nel progetto in poche righe. Così il
  tasto Indietro del telefono torna alla schermata precedente invece di chiudere l'app.
- **Selettore di emoji** scritto nel progetto: una griglia di emoji di cibo e casa, con ricerca per nome in
  italiano, più un campo per incollare qualunque emoji (controllata come emoji singola).
- **Colori** da una tavolozza fissa di 12 colori con buon contrasto. Nel database si salva il valore `#RRGGBB`.
- **Ordine delle categorie** con i pulsanti ↑ ↓, usabili da tastiera e screen reader.
- **Suggerimenti**: la quantità, l'unità e la categoria "abituali" sono quelle dell'ultima volta.

**Motivo.** Nessuna dipendenza nuova, CSP invariata, accessibilità garantita.

**Alternative scartate (per ora).**

- Libreria di routing: più del necessario per poche schermate.
- Libreria di emoji: centinaia di KB.
- Trascinamento per ordinare: richiede una libreria e va reso accessibile; da valutare in Fase 8.

## 2026-12-08 — Negozi e storico prezzi predisposti per la versione 2

**Decisione.** Le tabelle `stores` e `product_prices` si creano in Fase 2a con permessi, RLS e verifiche, ma
**senza strato dati né interfaccia**. I prezzi si salvano in **centesimi interi** (`price_cents`), mai con numeri
"a virgola mobile", che arrotondano male.

La versione 2 della lista spesa è annotata in `CLAUDE.md` §7: prezzo e negozio facoltativi alla spunta, negozio
più conveniente, lista divisa per negozio. **Nessuna integrazione** con app o siti dei supermercati.

**Motivo.** La versione 2 potrà usare i dati senza dover migrare tabelle già piene.

## 2026-12-08 — Migrazione della lista spesa: scelte di sicurezza

**Decisione.** La migrazione `20261208194654_shopping_list.sql`, applicata a `casa-dev`, crea 7 tabelle:
`shopping_categories`, `templates`, `lists`, `products`, `list_items`, `stores`, `product_prices`.

- **`household_id` in ogni tabella**, con RLS `private.is_household_member(household_id)` per tutte le operazioni.
- **Chiavi esterne composte** (`x_id`, `household_id`): il database rifiuta voci in liste di un'altra casa e
  categorie, prodotti, negozi o modelli di un'altra casa. Per categoria, prodotto, negozio e modello
  `ON DELETE SET NULL` agisce solo sulla colonna dell'identificativo (Postgres 15+), così `household_id` resta.
- **Permessi colonna per colonna.** L'app non può scrivere `created_by`, `checked_by`, `checked_at`, `product_id`,
  `is_builtin`, `recorded_by` e `household_id` in modifica. Li scrivono le impostazioni predefinite e i trigger.
  Lo storico dei prezzi non si modifica: si aggiunge o si elimina.
- **Identificativi.** L'app può generare da sé gli `id` delle righe nuove: servirà alla coda offline (2b).
- **Catalogo.** Lo aggiorna un trigger con i diritti di chi aggiunge la voce (`security invoker`), quindi la RLS
  vale anche lì. Le funzioni di supporto stanno nello schema `private`, senza `EXECUTE` per nessuno.
- **Categorie di partenza.** Le crea un trigger su `households` per le case nuove, e la migrazione per quelle
  esistenti.
- **Verifica.** `supabase/tests/rls_check.sql` ha 58 controlli, 22 nuovi:
  - `anon` sulle 7 tabelle;
  - categorie di partenza, catalogo automatico, autore della spunta;
  - colonne non scrivibili, travasi tra case, modelli, storico prezzi;
  - eliminazione di una categoria, isolamento tra case, lista condivisa;
  - pubblicazione per il tempo reale.

**Rischio minimo accettato: le eliminazioni in tempo reale.** Supabase applica la RLS agli eventi di inserimento
e modifica, ma non a quelli di **eliminazione**. A un iscritto di un'altra casa potrebbe arrivare al massimo
l'**identificativo** (UUID casuale) della riga eliminata, mai nome, quantità o note: la tabella tiene
l'impostazione predefinita, che invia solo la chiave primaria. L'app ignora gli eventi che non riguardano le sue
righe.

**Advisor.** Dopo la migrazione segnala su `casa-dev` solo i 3 avvisi accettati delle funzioni. Anche su dev,
come già su prod, non compare più quello sulle password trapelate. L'opzione resta non disponibile nel piano
gratuito: va controllata nella dashboard.

## 2026-12-08 — Lista spesa: strato dati e tempo reale

**Decisione.**

- **Un repository per tabella** in `src/data/` (`categoriesRepo`, `listsRepo`, `listItemsRepo`, `productsRepo`,
  `templatesRepo`). Le schermate non vedono mai i nomi delle colonne del database.
- **Identificativi scelti dall'app** (`crypto.randomUUID()`) per le righe nuove: la coda offline della Fase 2b
  potrà salvare una voce prima di averla inviata.
- **Orari come testo ISO in UTC.** Ogni orario ricevuto, da una lettura o da un evento in tempo reale, diventa lo
  stesso testo (`2026-12-08T19:46:54.123Z`). Così due versioni della stessa riga si confrontano senza errori.
- **Vince la versione più recente** (`updated_at`). Un evento arrivato in ritardo non sostituisce una riga più
  nuova (`src/lib/shopping/sync.ts`).
- **Un canale in tempo reale per casa**, con un nome unico per ogni schermata aperta. Aggiunte e modifiche sono
  filtrate per casa dal server e ricontrollate dall'app. Le eliminazioni arrivano senza filtro: si ignorano gli
  identificativi sconosciuti (vedi la voce sulla migrazione).
- **Rilettura a ogni (ri)collegamento.** Gli eventi persi mentre il canale era scollegato non vengono rispediti.
  Quindi la schermata rilegge i dati ogni volta che il canale torna "attivo".
- **"Togli i presi"** elimina solo le voci che la persona vedeva spuntate, e solo se sono ancora spuntate. Una
  voce spuntata un attimo prima su un altro telefono resta.

**Motivo.** Dati sempre coerenti tra i dispositivi. La sostituzione del backend (PocketBase) tocca solo
`src/data/`.

**Alternative scartate.**

- Un canale per tabella: più collegamenti aperti, senza vantaggi.
- Applicare gli eventi senza confrontare le versioni: una risposta lenta potrebbe riportare indietro una modifica.

## 2026-12-08 — Lista spesa: colori delle categorie senza stili nella pagina

**Decisione.** I colori delle categorie si disegnano con **classi Tailwind fisse**, una per ciascuno dei 12 colori
della tavolozza (`src/features/shopping/categoryColors.ts`). Un colore fuori dalla tavolozza si mostra grigio.

**Motivo.** La CSP (`style-src 'self'`) non permette stili scritti dentro la pagina. Classi fisse: la CSP resta
com'è e la build contiene solo i 12 colori previsti.

**Alternativa scartata.** Colore impostato da codice sull'elemento: funzionerebbe, ma è il genere di eccezione
che conviene non aprire.

## 2026-12-08 — Navigazione con menu laterale

**Decisione.** Al posto delle schede in alto:

- **Telefono**: pulsante ☰ che apre un pannello da sinistra. Il pannello è l'elemento nativo `<dialog>` aperto
  con `showModal()`: tiene la tastiera dentro, rende la pagina sotto non utilizzabile, si chiude con Esc e rimette
  il cursore su ☰. Si chiude anche toccando fuori, con ✕ o scegliendo una voce.
- **Tasto Indietro**: aprendo il pannello si aggiunge un passo alla cronologia, senza cambiare indirizzo. Indietro
  lo consuma e chiude il pannello. Scegliendo una voce quel passo viene **sostituito** dalla nuova pagina, così
  dopo Indietro torna alla pagina di prima.
- **Schermi larghi** (da 1024 px): menu sempre visibile a sinistra. Se la finestra si allarga con il pannello
  aperto, il pannello si chiude.
- **Impostazioni** è una pagina con l'elenco (Profilo, Casa, Invita; poi Categorie, Prodotti frequenti,
  Modelli). Ogni voce compare solo quando il suo passo è pronto.
- **Accessibilità**: link "Vai al contenuto"; voce attiva annunciata come pagina corrente; cambiando pagina il
  cursore va sul titolo. Sul telefono il titolo visibile è nella barra in alto e quello per gli screen reader è
  nel contenuto: c'è un solo titolo letto.

**Motivo.** Menu che cresce con le fasi senza riempire lo schermo; comportamento atteso su telefono e PC;
nessuna libreria, CSP invariata.

**Alternative scartate.**

- Pannello fatto a mano con `div`: bisognerebbe riscrivere trappola del cursore, Esc e pagina sotto inerte.
- Impostazioni come gruppo a fisarmonica nel menu: il menu si allungherebbe a ogni fase.
- Voci future visibili come "in arrivo": pagine vuote.

## 2026-12-08 — Identificativi e rete di sicurezza per gli errori

**Problema.** Dal telefono, con `npm run dev -- --host` (`http://192.168.0.138:5173`), la pagina restava bianca.
`crypto.randomUUID` esiste solo nei "contesti sicuri" (HTTPS o `localhost`), e un errore non gestito durante il
disegno della pagina smonta tutta l'app.

**Decisione.**

- **`newId()`** (`src/lib/ids.ts`) è l'unica funzione che crea gli identificativi. Usa `crypto.randomUUID()` se
  c'è; altrimenti costruisce un UUID versione 4 da 16 byte di `crypto.getRandomValues()`, che esiste anche su
  HTTP. Se manca anche quella si ferma con un errore: mai `Math.random()`. La regola di oxlint
  `no-restricted-properties` vieta `randomUUID` fuori da `ids.ts`.
- **Error boundary a due livelli** (`src/components/ErrorBoundary.tsx`):
  - attorno al contenuto della pagina: il menu resta usabile, e aprendo un'altra pagina si riprova;
  - attorno a tutta l'app: mai una pagina bianca.
  A schermo solo "Questa pagina si è bloccata per un errore imprevisto. I dati salvati non sono stati toccati."
  e **Ricarica**. Nessun dettaglio tecnico: l'errore va solo nella console del browser, senza essere inviato
  altrove. Gli errori dopo un clic o un salvataggio restano gestiti dove avvengono, con i loro messaggi.
- **Verifica delle altre API "solo HTTPS".**
  - Supabase Auth usa `crypto.subtle` solo per l'accesso con link o provider esterni e per `getClaims()`, che non
    usiamo, e in entrambi i casi ha un'alternativa.
  - La versione installata non usa `navigator.locks`.
  - "Copia" del codice invito è già protetta da un messaggio.
  - In `npm run dev` non c'è service worker.

**Alternative scartate.**

- Libreria per gli UUID: non serve per 20 righe.
- Aprire `casa-dev` agli indirizzi della rete di casa (Edge Function): allargherebbe i permessi per una comodità
  di prova.

## 2026-12-09 — Modelli di lista: come si usano

**Decisione.**

- **"Salva come modello"** e **"Aggiorna il modello"** stanno in "Gestisci" della lista. Copiano tutte le voci,
  senza spunta; un prodotto scritto due volte (anche con maiuscole o spazi diversi) si salva una volta sola.
- **"Aggiorna il modello"** (richiesta dell'utente) compare solo per una lista creata da un modello che esiste
  ancora. Sovrascrive le voci del modello dopo una conferma dentro la pagina, che nomina il modello. Le altre
  liste create da quel modello non cambiano.
- **Impostazioni → Modelli**: una pagina unica, divisa per tipo (per ora solo "Liste"). Le voci di un modello lì
  si **leggono soltanto**: si cambiano da una lista, con "Aggiorna il modello". Nome e descrizione si modificano.
  Un modello illeggibile (versione più recente o contenuto rovinato) si può solo eliminare.
- **Nomi doppi rifiutati dall'app** (senza distinguere maiuscole, minuscole e spazi), come per categorie e
  prodotti. Il database non ha un vincolo: due modelli uguali non creano danni, solo confusione.
- **Niente tempo reale per i modelli**: cambiano raramente, e l'app li rilegge ogni volta che si apre una
  schermata che li usa. Così non serve una migrazione.
- **"Nuova lista da modello"**: prima la lista, poi tutte le voci in una sola richiesta. Se le voci non si
  salvano (es. rete), l'app elimina la lista appena creata, per non lasciarne una vuota "a metà".

**Alternative scartate.**

- Funzione nel database che crea lista e voci insieme (tutto o niente): più sicura, ma richiede una migrazione e
  una funzione in più da proteggere; l'eliminazione "di ritorno" basta per due persone. Da rivedere in Fase 2b
  con la coda offline.
- Voci del modello modificabili una per una nella pagina Modelli: un secondo editor di liste da mantenere.

## 2026-12-09 — La lista d'origine si collega al modello salvato

**Decisione** (richiesta dell'utente). Dopo "Salva come modello" la lista d'origine viene collegata al nuovo
modello (`lists.template_id`), così "Aggiorna il modello" si usa subito da quella lista.

Serve un permesso in più, con la migrazione `20261209180952_lists_template_link.sql`:
`grant update (template_id) on public.lists to authenticated`. Non allarga l'accesso ad altri dati:

- RLS sulle liste (invariata): solo le liste della propria casa;
- la chiave esterna `(template_id, household_id)`: solo un modello della stessa casa, o nessuno.

`rls_check.sql` lo verifica (S16–S18 e un controllo in S13): collegare al proprio modello sì, a quello di
un'altra casa no; le altre colonne restano chiuse; chi non è della casa non tocca il collegamento.

Il modello e il collegamento sono due richieste: se la seconda fallisce, il modello resta e l'app lo dice, con
"Collega di nuovo". Ripetere "Salva come modello" non servirebbe (il nome sarebbe già usato).

**Alternativa scartata.** Una funzione nel database che salva il modello e collega la lista insieme: più codice
da proteggere per un caso raro e senza danni (si ricollega con un tocco).

## 2026-12-09 — Righe "nome + comandi" su schermi stretti e testo grande

**Problema.** Sul telefono, con il testo di sistema ingrandito, i comandi di una riga (frecce, "Modifica")
lasciavano al nome una colonna strettissima e il nome si spezzava lettera per lettera.

**Decisione** (regola per tutte le righe con un nome e dei comandi):

- nome e comandi stanno in due gruppi che vanno a capo (`flex-wrap`); il gruppo del nome ha una larghezza minima
  in `rem` (es. `flex-[1_1_9.5rem]`), che cresce con il testo di sistema: se non c'è posto, i comandi scendono
  sotto il nome invece di schiacciarlo;
- il testo del nome ha almeno 6rem: con testo molto grande scende sotto la sua emoji;
- le parole si spezzano solo se più lunghe della riga (`wrap-break-word`, mai `break-all`);
- comandi compatti dove una parola non serve: matita con etichetta accessibile e suggerimento al passaggio del
  mouse (`IconButton`, area di tocco 44 × 44 px). "Dimentica" resta una parola: un'icona sarebbe ambigua.

**Verifica.** Nel browser, con l'app in un riquadro di 360 px (testo al 100%, 150%, 200%) e di 320 px: nessuno
scorrimento orizzontale e nessuna parola spezzata se non più lunga della riga.

## 2026-12-09 — La produzione si aggiorna solo con le sue migrazioni già su `casa-prod`

**Problema.** Cloudflare ricostruisce il sito di produzione a ogni push su `main`. Dal passo 5 della Fase 2a il
sito pubblico conteneva la sezione Spesa, ma le tabelle della spesa esistevano solo su `casa-dev`: in produzione
la pagina Spesa dava errore (nessun dato a rischio). Ce ne siamo accorti alla chiusura della 2a.

**Regola.** Il codice che usa una migrazione arriva su `main` (e quindi in produzione) **solo dopo** che quella
migrazione è applicata a `casa-prod`. Finché una migrazione è solo su dev, il codice che la usa resta su un ramo
(le anteprime di Cloudflare usano `casa-dev`), oppure è nascosto in produzione. Prima di ogni push su `main`:
confrontare `supabase migration list` di dev e di prod con le migrazioni usate dal codice.

**Scelta dell'utente per questa volta.** Migrazioni 5 e 6 applicate subito a `casa-prod` (2026-12-09), con
conferma a ogni comando: la lista funziona online anche in produzione; l'uso offline arriva con il resto della
Fase 2b.

**Alternativa scartata.** Riportare la produzione alla pubblicazione precedente e sospendere le pubblicazioni
automatiche fino alla fine della 2b: più passaggi manuali su Cloudflare e lista non disponibile per settimane.

**Nota (Advisor di prod, 2026-12-09).** Dopo le migrazioni 5 e 6 l'Advisor di `casa-prod` mostra 4 avvisi: i 3
già accettati delle funzioni `SECURITY DEFINER` e quello sulle password trapelate, che prima su prod non
compariva (su dev sì). Nessuno riguarda le tabelle nuove. L'opzione resta non disponibile nel nostro piano.

## 2026-12-09 — Lista spesa offline: copia locale, coda delle modifiche, conflitti

**Obiettivo.** Al supermercato senza segnale la lista si apre, si spunta e si modifica; le modifiche partono da
sole al ritorno della rete, con un risultato prevedibile se nel frattempo l'altra persona ha cambiato la stessa
lista.

**Librerie** (approvate dall'utente, versioni esatte nel lockfile, nessuna dipendenza aggiuntiva):

- `dexie` 4.4.7 (Apache-2.0): IndexedDB con schema a versioni e transazioni. È quella prevista in `CLAUDE.md`.
- `fake-indexeddb` 6.2.9 (Apache-2.0, solo per i test): IndexedDB in memoria, per provare copia locale e coda.
- Scartata `idb` 8.0.4: più leggera, ma schema e sue versioni da gestire a mano.

**Come funziona.**

- **Copia locale** (`src/data/local/`): categorie, liste, voci delle liste non archiviate, prodotti, modelli,
  profilo e casa (per aprire l'app anche senza rete). Un database per utente; **"Esci" lo cancella**, coda
  compresa (con conferma se la coda non è vuota). Dentro ci sono solo dati che l'app vede già: nessuna chiave.
- **Coda delle modifiche** (`src/data/sync/`): ogni modifica va prima nella coda sul dispositivo, poi al server,
  in ordine. Si svuota al ritorno della rete, all'apertura dell'app e alla riconnessione del tempo reale, con
  attese crescenti tra i tentativi. Resta anche chiudendo l'app.
- **A schermo**: il dato del server con sopra le modifiche ancora in coda (funzione pura, testata).
- **Invii ripetuti senza doppioni**: gli identificativi li crea l'app (`newId()`); "esiste già" su un
  inserimento = già arrivato.
- Su iPhone si chiede la conservazione persistente (`navigator.storage.persist()`).
- I permessi del database non cambiano: la coda usa gli stessi repository e le stesse RLS.

**Senza rete** si può: aggiungere, modificare ed eliminare voci; spuntare e togliere la spunta; "Togli i presi";
creare, rinominare e archiviare una lista; usare i suggerimenti. **Solo con la rete** (pulsante disattivato con
"Serve la connessione"): categorie, prodotti frequenti e modelli (visibili ma non modificabili), eliminare una
lista, "Nuova lista da modello", salvare o aggiornare un modello, profilo, casa, inviti, password.

**Regole per i conflitti.**

1. Campi diversi della stessa voce si sommano (si invia solo il campo cambiato).
2. Stesso campo: vale l'ultima modifica che arriva al server.
3. Eliminazione contro modifica: vince l'eliminazione; la modifica in coda si scarta in silenzio.
4. "Togli i presi" elimina solo le voci che chi lo usa vedeva spuntate.
5. Voce aggiunta a una lista eliminata nel frattempo: scartata, con un avviso unico ("La lista "X" era stata
   eliminata: N voci non salvate").
6. **Ora della spunta = ora dell'invio** (scelta dell'utente): autore e ora li scrive il database quando la
   modifica arriva. Non si vedono a schermo; servono solo per l'ordine delle voci spuntate. Nessuna migrazione.
7. Errori definitivi (permessi, dati non validi) scartano solo quella modifica, con un avviso; errori di rete non
   scartano nulla.

**Alternative scartate.** Background Sync del service worker: non c'è su iPhone. Ora della spunta scelta dal
telefono: richiederebbe di aprire `checked_at` alla scrittura dell'app, con controlli sull'ora (migrazione).

## 2026-12-09 — Fase 2b sul ramo `fase-2b`; avvio senza rete

**Ramo.** Il lavoro della 2b si fa sul ramo `fase-2b` (scelta dell'utente). Ogni push crea un'anteprima di
Cloudflare collegata a `casa-dev`, con indirizzo fisso `https://fase-2b.app-casa-3bn.pages.dev` (l'indirizzo del
ramo segue sempre l'ultimo push). Su `main` si unisce tutto solo alla fine della 2b, dopo la prova completa e con
la conferma dell'utente. È la regola della produzione applicata anche al codice senza migrazioni: un lavoro a
metà non arriva mai al sito che si usa.

**Copia locale (passo 2).** `src/data/local/localStore.ts`: un database Dexie per utente (`casa-locale-<id>`)
con profilo e casa, categorie, liste, voci per lista, prodotti, modelli. Regole:

- tutto ciò che si rilegge passa da Zod (`localSchemas.ts`); un dato che non torna conta come "mai salvato", e
  l'app legge il server;
- una lettura fresca dal server sostituisce la copia, ma non sovrascrive una riga più recente (stessa regola dello
  schermo, `mergeSnapshot`);
- le voci delle liste archiviate o eliminate si cancellano;
- "Esci" cancella il database di quell'utente; all'avvio con un account si cancellano quelli di altri account
  (rimasti da un'uscita non completata) e si chiede la conservazione persistente;
- Dexie si usa solo in `src/data/` (regola di oxlint, come per Supabase).

**Avvio senza rete.** All'apertura l'app mostra subito profilo e casa salvati, poi li rilegge dal server. Senza
rete resta la copia salvata, senza messaggi d'errore; altri errori si mostrano come prima.

**Sessione scaduta senza rete.** Il "pass" di accesso dura un'ora. Se l'app si apre senza rete dopo quel tempo,
Supabase non può rinnovarlo e segnala "nessun utente": l'app mostrerebbe la schermata di accesso. Per evitarlo,
solo in quel caso (rinnovo fallito **per mancanza di rete**) l'app usa l'utente della sessione già salvata nel
browser, controllato con Zod. Al ritorno della rete Supabase rinnova da sé il "pass"; se il server lo rifiuta
(es. password cambiata), si torna alla schermata di accesso. Non dà accesso a nulla in più: il server controlla
ogni richiesta, e senza rete l'app vede solo la propria copia locale. Per leggere la sessione, la chiave di
memorizzazione di Supabase è scritta nel nostro codice con lo stesso valore predefinito (nessuno deve rientrare).

**Peso dell'app.** Con Dexie lo script passa da 177 a circa 210 KB compressi. Accettato; dividere lo script in
parti caricate solo quando servono è annotato in `docs/IDEE-RIFINITURA.md`.

**Alternative scartate.** Salvare noi l'utente in un posto in più: un altro dato personale sul dispositivo, quando
la sessione salvata c'è già. Mostrare la schermata di accesso senza rete: al supermercato la lista non si aprirebbe.

## 2026-12-10 — Coda delle modifiche: invio, errori, tentativi (passo 3 della 2b)

**Dove.** `src/data/sync/`: `operations.ts` (le modifiche ammesse senza rete, controllate con Zod anche quando si
rileggono), `sendOperation.ts` (invio con i repository di sempre, quindi stesse RLS), `syncEngine.ts` (il ciclo di
invio), `pending.ts` (funzioni pure: dati del server + modifiche in coda = ciò che si vede). La coda è la tabella
`outbox` della copia locale (versione 2 del database sul dispositivo; Dexie aggiunge la tabella e conserva i dati
della versione 1).

**Ordine.** Una modifica alla volta, nell'ordine in cui è stata fatta. Se una non parte per mancanza di rete, il
ciclo si ferma lì: le successive non la superano (es. "crea lista" prima di "aggiungi voce a quella lista").

**Tentativi.** Dopo un errore di rete si riprova dopo 2 s, 5 s, 15 s, 30 s, poi ogni minuto, senza limite e senza
scartare nulla. Si riprova subito quando torna la connessione (evento `online`) o quando l'app torna in primo
piano. Anche sessione da rinnovare e "troppe richieste" fanno solo aspettare.

**Esito per tipo di errore.**

| Errore del server | Esito |
| --- | --- |
| Inserimento già presente (risposta persa, invio ripetuto) | riuscito |
| Voce o lista non più esistente (modifica, spunta, archiviazione) | scartata in silenzio (vince l'eliminazione) |
| Voce aggiunta a una lista eliminata | scartata, con avviso (il nome della lista è salvato nella modifica) |
| Categoria eliminata nel frattempo (voce nuova o modificata) | si riprova **senza categoria**, come fa il database con le voci esistenti |
| Permessi, dati non validi | scartata, con avviso |
| Errore inatteso | fino a 5 tentativi, poi scartata con avviso (una modifica "avvelenata" non blocca la coda per sempre) |
| Modifica salvata da un'altra versione dell'app e non leggibile | tolta e contata, con avviso |

**Più schede aperte.** Una sola scheda alla volta invia (Web Locks del browser, `casa-sync-<utente>`): le altre
aspettano il turno e trovano la coda già vuota. Gli invii ripetuti sono comunque innocui (identificativi scelti
dall'app).

**Alternativa scartata.** Unire più modifiche della stessa voce prima dell'invio: meno richieste, ma regole più
difficili da provare. Le code reali sono di poche decine di modifiche.

## 2026-12-10 — La Spesa sulla copia locale e sulla coda (passo 4 della 2b)

**Lettura.** `useShopping` mostra prima la copia sul dispositivo, poi i dati del server, e salva sul dispositivo
ciò che arriva (letture, tempo reale, risposte ai salvataggi). A ogni lettura dal server scarica anche le voci di
**tutte le liste non archiviate** (una sola richiesta, `listItemsRepo.listByLists`): al supermercato si apre anche
una lista mai aperta su quel telefono. Senza rete, se la copia c'è, nessun messaggio d'errore (resta la riga
"Aggiornamenti in tempo reale sospesi"); se la copia non c'è, l'errore come prima.

**Scrittura.** Le modifiche ammesse senza rete passano da `shoppingActions` (aggiungere, modificare, spuntare,
eliminare voci, "Togli i presi", creare, rinominare, archiviare liste) e vanno nella coda; la modifica di una voce
manda solo i campi cambiati. Restano dirette al server, come prima: categorie, prodotti, modelli, eliminare una
lista, "Nuova lista da modello", collegare una lista a un modello (il passo 5 le disattiva senza rete).

**A schermo** i dati del server con sopra le modifiche in coda (`pending.ts`). Una lista creata senza rete si
apre subito, vuota, pronta per le voci.

**Modelli.** Copia sul dispositivo anche dei modelli (sola lettura senza rete). L'utente arriva a
`useListTemplates` tramite un contesto React (`shoppingUser.ts`), per non passarlo attraverso cinque componenti.

**Ancora da fare (passo 5).** Gli avvisi per le modifiche scartate (sono già raccolti da `useShopping`), il numero
di modifiche in attesa, i pulsanti "Serve la connessione", la conferma su "Esci" con la coda non vuota.

## 2026-12-10 — Interfaccia senza rete (passo 5 della 2b)

**"Senza rete"** = il dispositivo stesso dice di non avere connessione (`navigator.onLine`, es. modalità aereo;
`src/lib/useOnline.ts`). Con segnale debole può dire "connesso": allora i comandi si provano e mostrano il solito
errore di connessione.

**Comandi solo con la rete.** Restano visibili, ma disattivati, con una riga "Serve la connessione per …":
categorie, prodotti frequenti (la ricerca resta usabile), modelli (le voci restano consultabili), eliminare una
lista, "Nuova lista da modello", salvare o aggiornare un modello, profilo, casa, invito. Per interi riquadri si usa
un `fieldset` disattivato (`OnlineOnly`): il browser spegne da solo tutti i comandi al suo interno, i link restano
attivi. Scartata l'alternativa di disattivare pulsante per pulsante: più codice e facile dimenticarne uno.

**Righe di stato della Spesa** (`ShoppingStatus`, testi in `syncMessages.ts`): modifiche in attesa ("Senza
connessione: N modifiche salvate sul telefono…", "Invio di N modifiche…", "N modifiche in attesa di invio: riprovo
da solo"); senza rete e senza coda, "vedi la copia salvata sul telefono". Gli avvisi delle modifiche scartate sono
raggruppati (es. "La lista “X” era stata eliminata: 2 voci non salvate") e si chiudono con "Ok"; quelle scartate
perché voce o lista erano state eliminate restano silenziose (vince l'eliminazione).

**"Esci"** (`SignOutButton`, menu e Profilo): con modifiche non ancora inviate chiede conferma ("uscendo si
perdono"; "Esci lo stesso" / "Resta"); senza rete dice "Per uscire serve la connessione" (prima il pulsante non
faceva nulla, perché l'uscita deve avvisare il server).

## 2026-12-10 — Fase 3 – Calendari: piano approvato

Piano presentato e approvato il 2026-12-10, sul ramo `fase-3` senza sottofasi (metodo della regola 13).

**Dipendenze** (approvate): `rrule` 2.8.1, `date-fns` 4.4.0, `@date-fns/tz` 1.5.0, a versione esatta.
- **Uso di `rrule`.** Calcola le ripetizioni solo in "ora locale" (come un orologio da parete). L'istante esatto nel fuso Europe/Rome, ora legale compresa, lo calcola `@date-fns/tz`.
- **Isolamento.** Tutto passa da `src/lib/recurrence/`, l'unico modulo da riscrivere se si cambiasse libreria.
- **Alternativa scartata.** `rrule-temporal` con il polyfill di Temporal: più moderna, ma pesante su iPhone e giovane.

**Risposte dell'utente alle domande del piano:**
1. **Dipendenze:** approvate.
2. **Filtro dei calendari:** salvato **nell'account** (preferenze del profilo), uguale su tutti i dispositivi.
3. **Calendario di partenza:** un calendario **condiviso "Casa"**, già pronto, modificabile ed eliminabile.
4. **"Questo e i successivi":** sì. La serie si divide in due: la vecchia finisce prima di quell'occorrenza e ne nasce una nuova, così il passato non cambia.
5. **"Fatto":** è un'opzione **per calendario**, "Eventi da spuntare". Negli altri calendari non c'è la casella.
6. **Senza rete:** si leggono calendari ed eventi e si segna "fatto"/"non fatto" (tramite la coda della Fase 2b); creare e modificare eventi e calendari si fa solo online.
7. **Verifiche nel browser:** l'accesso con l'account di prova lo fa l'utente nella scheda di Chrome usata da Claude; la password non passa dalla chat.

**Aggiunta dell'utente (2026-12-10): icone per i calendari.**
- **Catalogo a gruppi.** Il selettore di emoji ha ora due gruppi: "Cibo e casa" (quello della Fase 2) e "Calendari" (es. 📅 🔧 🚗 🎂 🦷 🏥 💊 ✈️ 🧾 ♻️), con parole di ricerca in italiano (manutenzione, auto, compleanno, medico, bollette, rifiuti…).
- **Ordine per pagina.** Ogni pagina sceglie il gruppo da mostrare per primo: i calendari il gruppo "Calendari", le categorie della spesa "Cibo e casa".
- **Emoji in comune.** Un'emoji presente in due gruppi compare una volta sola e si trova con le parole di entrambi.
- **Posizione.** Selettore e catalogo diventano componenti comuni, non più solo della Spesa.

**Non si fa ora:**
- le colonne della differenziata (Fase 4) e dei modelli di evento (Fase 5);
- Playwright: sarebbe una dipendenza nuova, da proporre a parte.

## 2026-12-10 — Calendari: database e motore delle ripetizioni

**Database (migrazione 7, `calendars`).**
- **Tabelle:** `calendars`, `events`, `event_exceptions`, `occurrence_status`, con lo stesso modello di sicurezza della Fase 2.
- **Calendario personale.** È visibile e modificabile **solo dal proprietario**, insieme ai suoi eventi, eccezioni e "fatto": lo garantiscono le funzioni `private.can_access_calendar` / `can_access_event`, usate dalle policy.
- **Proprietario (`owner_id`).** Lo scrive solo il database:
  - chi crea un calendario personale, o rende personale un calendario condiviso, ne diventa il proprietario;
  - per i calendari condivisi resta vuoto;
  - eliminando un account spariscono solo i suoi calendari personali.
- **Rendere personale un calendario condiviso.** Lo può fare chiunque dei due: l'app chiederà conferma, perché l'altra persona non lo vedrà più.
- **Calendario di partenza.** Il calendario condiviso "Casa" (🏠) viene creato per ogni casa nuova e per quelle esistenti. È una riga normale: si può modificare ed eliminare.
- **Controlli del database.** Rifiuta orari incoerenti (insieme data e orario, fine prima dell'inizio, durata oltre un anno), regole con forme diverse da quelle previste e fusi orari inesistenti.
- **Limite del tempo reale (accettato).** Quando un calendario diventa personale, o un evento passa in un calendario personale, sull'altro dispositivo la modifica non arriva in tempo reale: sparisce alla lettura successiva (riapertura, ritorno della rete). Per le eliminazioni arriva solo l'identificativo, come nella Spesa.
- **Verifiche.** `rls_check`: 84 controlli (erano 61). L'Advisor non segnala avvisi nuovi.

**Chiave dell'occorrenza = giorno originale (`AAAA-MM-GG`).**
- **Perché basta il giorno.** Le ripetizioni offerte (giorno, settimana, mese, anno) danno al massimo un'occorrenza al giorno.
- **Vantaggio.** Se si cambia l'orario di tutta la serie, i "fatto" e le eccezioni restano agganciati.
- **Alternativa scartata:** la chiave con data e ora, che si staccherebbe a ogni cambio d'orario.

**Motore (`src/lib/recurrence/`).**
- **Isolamento.** È l'unico punto che usa `rrule`: oxlint lo vieta altrove.
- **Calcolo.** Le ripetizioni si calcolano sull'"ora dell'orologio" e poi si convertono nel fuso Europe/Rome.
- **Notti del cambio d'ora:**
  - a fine marzo un evento alle 02:30 quel giorno è alle 03:30;
  - a fine ottobre si usa la prima delle due 02:30;
  - un evento alle 09:00 resta sempre alle 09:00.
- **Fine "il giorno X"** (`UNTIL=AAAAMMGG`). È un **giorno**, compreso, qualunque sia l'orario. Per un futuro feed iCal andrà convertita nella forma standard con l'orario.
- **Ripetizioni mensili:**
  - "giorno 31": salta i mesi senza 31, come da standard;
  - per la fine del mese c'è l'opzione separata "l'ultimo giorno";
  - un "quinto venerdì" diventa "l'ultimo venerdì", perché non tutti i mesi lo hanno.
- **"Questo e i successivi".**
  - La serie vecchia finisce il giorno prima; la nuova riparte da quell'occorrenza.
  - Se la serie finiva "dopo N volte", la nuova riceve le volte rimaste.
  - Se l'occorrenza scelta è la prima, cambia tutta la serie.

## 2026-12-11 — Calendari: schermate, azioni sulle serie, uso senza rete

**Indirizzi** (dopo il `#`, come nella Spesa):
- `#/calendari` (agenda di oggi), `#/calendari/mese/AAAA-MM-GG`, `#/calendari/settimana/…`;
- `#/calendari/evento/<id>/AAAA-MM-GG` (un'occorrenza) e `#/calendari/nuovo/AAAA-MM-GG`;
- `#/impostazioni/calendari`.
- ‹ ›, "Oggi" e il cambio di vista **sostituiscono** l'indirizzo invece di aggiungerne uno: "Indietro" esce dalla sezione, non torna indietro mese per mese. "‹ Calendario" su un evento riporta all'ultima vista vista.

**Viste.**
- **Agenda:** 30 giorni da quello scelto, solo i giorni con eventi.
- **Settimana:** da lunedì a domenica, tutti i giorni, con "Niente" su quelli vuoti.
- **Mese:** griglia con al massimo 3 pallini (uno per calendario) e, sotto, l'elenco del giorno scelto. Su un telefono stretto una griglia con i titoli sarebbe illeggibile.

**Modifica di un evento che si ripete.**
- **Salva:** l'app chiede "Solo questa volta / Questa e le successive / Tutte".
  - "Solo questa volta" non compare se è cambiata la ripetizione: non avrebbe senso per un'occorrenza sola.
  - "Solo questa volta" con un cambio d'orario sposta l'occorrenza (eccezione "spostata"). Con altri cambi (titolo, calendario, descrizione) diventa un evento singolo a parte e l'occorrenza della serie viene annullata.
  - "Tutte" con un nuovo giorno d'inizio sposta l'intera serie della stessa differenza di giorni.
- **"Questa e le successive", ordine dei passi:** prima si crea la serie nuova, poi si accorcia la vecchia; spostamenti e "fatto" dal giorno scelto in poi passano alla nuova. Se qualcosa si interrompe a metà, nel caso peggiore si vede un doppione, mai una perdita.
- **Elimina:** per un evento che si ripete la stessa scelta; per un evento singolo una conferma.

**Senza rete.**
- **Una sola coda per l'app.** "Fatto"/"non fatto" entra nella stessa coda della Spesa (nuovo tipo `occurrence.done`), non in una seconda coda.
  - Le modifiche partono in un unico ordine, da un solo ciclo di invio alla volta.
  - La coda si svuota con qualunque sezione aperta: anche una spunta della spesa lasciata in attesa parte dalla sezione Calendari.
  - *Scartata:* una coda per sezione: due cicli di invio e regole doppie, per un solo tipo di modifica.
- **Evento eliminato nel frattempo.** Il database risponde "non permesso" (il controllo di accesso viene prima del vincolo sull'evento): per un "Fatto" lo si considera "non c'è più" e lo si scarta senza avvisi, come per le voci eliminate.
- **Copia locale versione 3.** Aggiunge calendari, eventi, eccezioni, "fatto" e il filtro dei calendari. I dati delle versioni precedenti, coda compresa, restano.
- Creare, modificare ed eliminare eventi e calendari, e cambiare il filtro, restano solo online, come deciso nel piano.

## 2026-12-13 — Date e orari indipendenti dal fuso del dispositivo

**Problema.** Sulla CI di GitHub (orologio del server in UTC) due test fallivano, sul PC (Europe/Rome) passavano. `@date-fns/tz`, nel passare da "ora dell'orologio" a istante esatto, usa l'orologio del sistema: la scelta tra le due 02:30 di fine ottobre cambiava a seconda del fuso del dispositivo. Un telefono con un fuso diverso (es. in viaggio) avrebbe potuto salvare un orario diverso da quello dell'altro dispositivo.

**Decisione.** `src/lib/recurrence/zoned.ts` non usa più `@date-fns/tz`. Calcola tutto con `Intl` (il database dei fusi del browser), indicando **sempre il fuso in modo esplicito** (Europe/Rome per la casa). L'orologio del dispositivo non entra mai nel calcolo.
- **Ora che non esiste** (fine marzo, 02:00–02:59 a Roma). Si sposta avanti della durata del salto: 02:30 → 03:30, 02:00 → 03:00. È come leggerla con lo scarto in vigore prima del cambio. È la stessa regola di molti calendari comuni.
- **Ora che capita due volte** (fine ottobre, 02:00–02:59 a Roma). Si usa sempre **la prima**, ancora in ora legale: 02:30 → 00:30 UTC.
- **Come si sceglie.** Si prendono gli scarti dall'UTC in vigore mezza giornata prima e mezza giornata dopo, e si tengono gli istanti che riletti danno proprio quell'orario:
  - due istanti validi → il primo;
  - nessuno → la regola del salto in avanti.

**Verifiche.**
- I test girano con l'orologio del sistema in **UTC, Europe/Rome e America/New_York**: in locale e nella CI, a ogni push.
- Un test cambia il fuso del processo durante l'esecuzione (anche Asia/Tokyo).
- Le stesse regole sono provate anche sul fuso di New York, che cambia ora in date diverse.

**Alternative scartate.**
- Impostare `TZ=Europe/Rome` nella CI. Avrebbe nascosto il problema, che resta sui dispositivi con un altro fuso.
- La funzione `tzOffset` di `@date-fns/tz`. Funzionerebbe, ma la regola sulle ore doppie e su quelle mancanti resterebbe implicita, dentro la libreria.

**Conseguenza (decisa dall'utente il 2026-12-13).** `date-fns` e `@date-fns/tz` non erano più usati dal codice e sono stati **tolti dalle dipendenze**. Fusi orari: solo `Intl`. Nomi italiani di giorni e mesi: tabelle in `src/lib/recurrence/describe.ts`, già prima indipendenti dalle librerie. Un test verifica date, orari e nomi italiani con l'orologio del sistema in quattro fusi diversi.

## 2026-12-13 — Colore del singolo evento e scelta rapida dei calendari (deviazione dal piano, chiesta dall'utente)

Dopo la prova della checklist sull'anteprima l'utente ha chiesto due aggiunte alla Fase 3, prima del passaggio in produzione.

**1. Colore facoltativo per ogni evento.**
- Colonna `events.color`, **vuota** (`null`) = vale il colore del calendario. Stesso controllo dei calendari (`#rrggbb` minuscolo) nel database; nell'app solo i 12 colori della tavolozza.
- **Migrazione 8 a parte** (`20261213150640_event_color.sql`) invece di modificare la 7. La 7 è già applicata su `casa-dev`: cambiarla avrebbe reso diversi dev e prod pur avendo lo stesso nome di migrazione. Su prod andranno la 7 e la 8 una dopo l'altra.
- Permessi: lettura come il resto della tabella; scrittura con un `GRANT` per colonna (come le altre colonne di `events`). `rls_check`: 2 controlli nuovi (86 in tutto).
- Nel modulo: prima scelta **"Come il calendario"** (con il nome del suo colore), poi i 12 colori. Cambiando calendario, un evento senza colore proprio segue il nuovo calendario.
- Nelle viste: il pallino di ogni riga, quello della pagina dell'evento e i pallini del Mese usano il colore dell'evento, se c'è. Nel Mese i pallini sono ora **uno per colore diverso** (prima uno per calendario), al massimo 3, nell'ordine dei calendari.
- "Solo questa volta" con un cambio di colore: come per il titolo, l'occorrenza diventa un evento a parte.
- Copie salvate sul telefono prima di questa modifica: gli eventi senza il campo colore si leggono come "colore del calendario".

**2. Barra di scelta rapida dei calendari**, sopra il filtro.
- "Tutti" e un pulsante per calendario (icona e nome). Un tocco mostra **solo** quel calendario; "Tutti" torna a tutti quelli **attivi nel filtro**.
- La barra mostra solo i calendari che il filtro lascia visibili; con un calendario solo non compare.
- La scelta resta **in memoria finché l'app è aperta** (aprendo un evento e tornando indietro resta), non si salva nell'account e non cambia il filtro. Se il calendario scelto viene nascosto dal filtro o eliminato, si torna a "Tutti".
- *Scartata:* salvare la scelta nell'account come il filtro. Sarebbero due impostazioni permanenti che fanno quasi la stessa cosa; la barra serve per uno sguardo veloce.

**Nota per la Fase 7 (notifiche), chiesta dall'utente.** Promemoria **per evento**, scelti da ciascuna persona per sé, più un **promemoria predefinito per calendario** (es. "Manutenzioni: 1 settimana prima"), proposto per gli eventi nuovi di quel calendario. Da progettare nel piano della Fase 7; la tabella `reminders` dello schema in `CLAUDE.md` è il punto di partenza.

## 2026-12-13 — Fase 4 – Differenziata: piano approvato

Piano presentato e approvato il 2026-12-13, sul ramo `fase-4` senza sottofasi (metodo della regola 13). Nessuna dipendenza nuova.

**Impostazione.** La Differenziata è un **calendario speciale** (`kind = 'waste'`, uno per casa, sempre condiviso); ogni tipo di rifiuto ha le sue **regole di raccolta**, che sono eventi di quel calendario. Si riusano motore delle ripetizioni, eccezioni, "Fatto" e uso senza rete della Fase 3.

**Risposte dell'utente alle domande del piano:**
1. **Tipi di partenza:** sì. Organico 🍂, Carta e cartone 📦, Plastica e metalli 🥫, Vetro 🍾, Secco indifferenziato 🗑️, modificabili ed eliminabili, senza date.
2. **"Date scelte":** solo nella Differenziata per ora (il motore le gestisce per tutti gli eventi).
3. **"Fatto" nel calendario Differenziata:** spento di partenza; si accende dalle impostazioni del calendario.
4. **Home "Oggi" a riquadri:** rimandata alla Fase 8.

**Non si fa ora:** promemoria (Fase 7), modelli e campi personalizzati (Fase 5), importazione dal sito o dal PDF del Comune, rifiniture estetiche (Fase 8).


## 2026-12-13 — Differenziata: come è fatta

**Nome e colore copiati dal database.** Una raccolta è un evento con `waste_type_id`; l'app manda il titolo vuoto e nessun colore, e un trigger del database ci copia nome e colore del tipo (e li riaggiorna se il tipo cambia). Così viste, copia locale e backup trattano le raccolte come eventi normali, senza conoscere i tipi. *Alternativa scartata:* calcolare titolo e colore nell'app a ogni visualizzazione (ogni vista dovrebbe conoscere i tipi, e un evento senza tipo caricato resterebbe senza nome).

**Date scelte (RDATE).** Colonna `events.rdates`: senza regola sono le sole date dell'evento; con una regola si aggiungono alle sue. Il modulo, per semplicità, offre **o** una regola **o** le date scelte (idea annotata in `IDEE-RIFINITURA.md`). Le date scelte si modificano tutte insieme (niente "questa e le successive"); "Elimina → Solo questa volta" toglie la data dall'elenco invece di creare un'eccezione, e all'ultima data elimina l'evento. Quando una serie diventa "date scelte" le sue eccezioni si cancellano (cadrebbero su giorni sbagliati).

**Calendario Differenziata protetto dall'app, non dal database.** L'app non mostra "Elimina" né "Personale" per quel calendario; il database impone che resti condiviso e che ce ne sia uno solo per casa, ma un'eliminazione fatta direttamente dalla Data API resta possibile (come per qualunque dato della casa). Rischio accettato: i membri sono le persone della casa. Per ricrearlo basterebbe una migrazione che richiami `private.seed_waste`.

**Prima occorrenza.** La pagina di un evento senza data indicata apre la prima occorrenza vera della serie (prima apriva il giorno di inizio, che può non essere un'occorrenza: es. inizio domenica, ripetizione il martedì). Difetto della Fase 3 emerso con le regole di raccolta.

**Su `casa-dev`** resta anche il calendario normale "Differenziata" creato a mano durante le prove della Fase 3: è un dato di prova, non tocca la produzione.


## 2026-12-14 — Fase 5 – Modelli e campi personalizzati: piano approvato

Piano approvato il 2026-12-14, sul ramo `fase-5` senza sottofasi (regola 13). Nessuna dipendenza nuova.

**Risposte dell'utente alle domande del piano:**
1. **Campi personalizzati** sui **calendari** (valgono per i loro eventi) e sulle **liste** (per le loro voci). La Differenziata non ha campi.
2. **Sezioni** solo sugli eventi che **non si ripetono**.
3. **Progetti**: voce di menu "Progetti"; i progetti compaiono anche nei calendari.
4. **Modelli di partenza**: alcuni esempi (Trasloco, Vacanza, Manutenzioni, Compleanni), modificabili ed eliminabili.

**Precisazioni all'approvazione:**
- Su `main` si unisce con avanzamento semplice il commit "docs: close phase 4"; `fase-5` parte da `main`.
- `@vitejs/plugin-react` 6.3.1: se l'installazione riuscisse, fermarsi e chiedere prima di toccare `package.json` e il lockfile.
- Un modello salvato da un calendario o da un evento **personale** è visibile a entrambi: va bene, ma va scritto in `GUIDA-UTENTE.md`.
- La conferma di eliminazione di un progetto dice che spariscono anche sezioni e voci.
- `GUIDA-UTENTE.md` spiega che i modelli di partenza arrivano anche nella casa vera (si possono eliminare) e che i campi si aggiungono a un calendario esistente con l'editor dei campi.

**Deviazioni da CLAUDE.md approvate con il piano:**
- Niente campi **foto/allegato** né sezione **foto**: servono lo Storage, in Fase 6 (lì si estenderanno i vincoli).
- Niente sezione **custom**: la coprono i campi personalizzati.
- `field_definitions` è legata a `calendar_id` **o** `list_id` (non `target_type` + `template_id`); ai modelli i campi arrivano dentro il `payload`.
- `section_items` senza `custom_fields`.


## 2026-12-15 — Campi, progetti e modelli: come sono fatti

**Chiave stabile dei campi.** I valori stanno in `custom_fields` (jsonb) sotto una `key` scelta dall'app alla creazione del campo e mai cambiata. Rinominare un campo non perde i valori; un modello copiato in un nuovo calendario mantiene le stesse chiavi, così i valori dei modelli di evento ritrovano i loro campi. Il **tipo** di un campo non si cambia dopo la creazione (i valori già scritti non tornerebbero). *Alternativa scartata:* chiave = nome del campo (rinominare perderebbe i valori).

**Campo eliminato.** I suoi valori restano nel jsonb, l'app li ignora e spariscono al primo salvataggio dell'evento o della voce. Nessun trigger di pulizia: più semplice, e il limite di 16 KB impedisce che crescano senza fine.

**Validazione dei valori nell'app.** Il database controlla solo che `custom_fields` sia un oggetto entro 16 KB; tipo, scelte e obbligatorietà li controlla Zod, con uno schema costruito dalle definizioni. *Motivo:* le regole cambiano con le definizioni, e un controllo nel database richiederebbe una funzione che legge `field_definitions` a ogni scrittura. Gli obbligatori valgono nei moduli completi, non nell'aggiunta rapida delle voci della spesa.

**Progetti.** Un progetto è un evento con `is_project = true`, mai ripetuto: il database rifiuta sezioni su un evento che non è un progetto, la ripetizione su un progetto con sezioni e il passaggio a "non progetto" se ha sezioni. La pagina del progetto è la pagina dell'evento con le sezioni sotto. Le voci di tipo "Elenco" non hanno spunta; l'avanzamento conta solo le liste di cose da fare.

**Modelli di eventi e calendari senza copia locale.** Si leggono ogni volta che si apre la schermata e servono solo con la connessione (come la creazione di eventi). L'evento o il calendario d'origine resta collegato al modello (`template_id`, `on delete set null`) per "Aggiorna il modello". Il modello di un calendario si salva com'è **salvato** (non con le modifiche non ancora confermate nell'editor), e "Salva come modello" sta fuori dal modulo dell'editor, che è già un modulo.

**Salvataggio in più passi.** "Da modello" crea prima l'evento (o il calendario), poi sezioni e voci (o campi), con id scelti dall'app per collegare le voci alle sezioni in un solo invio. Se un passo fallisce, l'app elimina ciò che ha appena creato (le sezioni vanno via con l'evento per `on delete cascade`). *Alternativa scartata:* una funzione del database che fa tutto in una transazione: più robusta, ma porta logica dell'app nel database (portabilità verso PocketBase) e per due persone il caso è raro.

**Modelli di partenza nella casa reale.** La migrazione li crea anche per le case esistenti, quindi su `casa-prod` compaiono alla migrazione. `is_builtin` indica solo l'origine: si modificano ed eliminano come gli altri.

## 2026-12-16 — Progetti senza calendario (deviazione dal piano, chiesta dall'utente)

**Decisione.** Un progetto può non avere calendario: `events.calendar_id` può essere vuoto **solo** se `is_project` è vero (vincolo `events_calendar_or_project`, che esclude anche la Differenziata); un evento normale ha sempre un calendario. La data resta obbligatoria. Migrazione 11 nuova (la 10 era già applicata su `casa-dev`).

**Chi lo vede.** Un progetto senza calendario lo vedono e lo modificano tutti i membri della casa, con sezioni e voci: `private.can_access_event` e la policy `events_visible` usano `is_household_member` quando il calendario manca. Compare solo in **Progetti**, non nei calendari.

**Nel modulo.** Solo per i progetti il menu Calendario ha come prima voce "---"; "Nuovo progetto" parte da "---", i nuovi eventi normali dal primo calendario. Dalla pagina del progetto lo si mette in un calendario o lo si toglie. "Non è più un progetto" solo se il progetto ha un calendario (e nessuna sezione).

**Campi personalizzati.** Arrivano dal calendario: un progetto senza calendario non ne ha. I valori già scritti **restano** nel jsonb (salvare senza calendario non li cancella) e tornano visibili se il progetto torna nel calendario che ha quei campi.

**Eliminazione di un calendario.** Se è **condiviso**, i suoi progetti restano, senza calendario, con sezioni e voci (trigger `private.calendars_keep_projects`, `before delete`); gli eventi normali se ne vanno come prima. Se è **personale**, anche i suoi progetti se ne vanno, per non renderli visibili all'altra persona. La conferma dice quanti eventi vengono eliminati e quanti progetti restano.

**Modelli.** Il contenuto di un modello di evento ha il campo facoltativo `noCalendar` (assente = falso, quindi i modelli già salvati si leggono come prima; vale solo per i progetti). Trasloco e Vacanza di partenza diventano "senza calendario": la funzione dei modelli di partenza per le case nuove, e un aggiornamento dei modelli di partenza già creati e **mai modificati** (`updated_at = created_at`).

*Alternative scartate:* un calendario nascosto "Progetti" per ogni casa (dati finti, e i calendari personali avrebbero complicato la visibilità); spostare i progetti di un calendario personale eliminato in "senza calendario" (li renderebbe visibili all'altra persona senza che il proprietario lo scelga).

## 2026-12-18 — Cambio di priorità delle fasi (scelta dell'utente)

**Decisione.** Dopo la Fase 5 il nuovo ordine è:

| Fase | Contenuto | Prima |
|---|---|---|
| 6 | **Spese** (nuova): registro, categorie personalizzabili, totali per mese e categoria, budget mensile per categoria con avviso nell'app | — |
| 7 | Foto, con campi foto/allegato e backup delle foto | Fase 6 |
| 8 | Home "Oggi" a riquadri, compresi spese e budget | dentro la Fase 8 |
| 9 | Notifiche e riepiloghi; l'avviso del budget diventa anche notifica | Fase 7 |
| 10 | Rifinitura grafica, accessibilità, peso dell'app (`docs/IDEE-RIFINITURA.md` resta valido) | Fase 8 |

Versione 2: bollette (collegate al registro spese), schede apparecchi, prezzi e negozi, app nativa (prima nella versione 3).

**Fuori dal perimetro delle Spese:** la divisione dei conti tra le due persone ("chi deve quanto").

**Nota sui documenti.** Le voci già scritte (questo file, CHANGELOG, checklist chiuse) citano le fasi con i numeri di allora e non si correggono: "Fase 6" lì significa Foto, "Fase 7" Notifiche, "Fase 8" Rifinitura. La regola 12 di `CLAUDE.md` (estetica) vale ora per la **Fase 10**.

## 2026-12-18 — Fase 6 – Spese: piano approvato

Piano approvato il 2026-12-18, sul ramo `fase-6` senza sottofasi (regola 13). Nessuna dipendenza nuova.

**Risposte dell'utente alle domande del piano:**
1. **Budget** fisso per categoria, **con storico**: un budget nuovo vale "da questo mese in poi", i mesi passati tengono quello di allora.
2. **Chi ha pagato** facoltativo: una delle due persone oppure vuoto.
3. **Avviso** fisso: giallo dall'80%, rosso dal 100%.
4. **Senza rete** si possono solo leggere le spese.
5. **Categorie di partenza**: Alimentari 🛒, Casa 🏠, Bollette 💡, Auto 🚗, Salute 💊, Svago 🎉, Altro 📦, senza budget.
6. **Categoria** facoltativa ("Senza categoria").
7. **Nessun budget totale** del mese: solo per categoria.
8. **Nessuna spesa ricorrente** in questa fase: al suo posto **Copia**.
9. **Nessuna divisione dei conti**.

**Precisazioni all'approvazione:**
- Se una persona viene tolta dalla casa, le sue spese restano e "chi ha pagato" diventa vuoto: non deve bloccare l'uscita dalla casa né eliminare spese. Caso aggiunto a `rls_check` (controllo E13) e ai test.
- `@vitejs/plugin-react` 6.3.1: se l'installazione riuscisse, fermarsi e chiedere prima di toccare `package.json` e il lockfile (rifiutata anche questa volta, nulla cambiato).

## 2026-12-18 — Spese: come sono fatte

**Importi in centesimi.** `amount_cents integer` (da 1 a 100 milioni, cioè 1.000.000 €), mai numeri con la virgola: somme e percentuali sono esatte. L'app legge gli importi scritti all'italiana (`12,5`, `1.234,50`, anche `12.50`) senza passare per i numeri con la virgola e li mostra con il separatore delle migliaia scritto a mano (non `Intl` con `useGrouping`, che sui vecchi iPhone si comporta in modo diverso). *Alternativa scartata:* `numeric` nel database e `number` nell'app (arrotondamenti nelle somme).

**Budget con storico.** Tabella `expense_budgets` con `valid_from` (sempre il primo del mese) e `amount_cents` facoltativo (vuoto = "da questo mese nessun budget"). Il budget di un mese è la riga con il `valid_from` più recente non successivo al mese. Cambiare il budget scrive (o aggiorna) la riga del mese in corso; si può modificare solo l'importo. *Alternativa scartata:* una colonna `budget` sulla categoria (cambiarla riscriverebbe anche i mesi passati).

**Chi ha pagato.** `expenses.paid_by` ha una chiave esterna composta `(paid_by, household_id)` verso `household_members(user_id, household_id)` con `on delete set null (paid_by)`: si può indicare solo un membro della **stessa** casa, e quando il membro viene tolto la spesa resta con il campo vuoto. Per questo `household_members` ha un vincolo `unique (user_id, household_id)`. Lo stesso schema (`set null` solo sulla colonna) vale per la categoria eliminata.

**Avviso nel menu.** I dati delle spese si caricano una volta per tutta l'app (`useExpenses` nella cornice, `AppShell`), così il pallino rosso su Spese è sempre aggiornato e la sezione non li ricarica. L'avviso riguarda solo il mese in corso (fuso Europe/Rome). Nella Fase 9 l'avviso diventerà anche una notifica.

**Copia locale versione 6.** Tre tabelle nuove in Dexie (`expenseCategories`, `expenses`, `expenseBudgets`); le versioni precedenti restano. Nessuna coda delle modifiche: senza rete le pagine di modifica mostrano il messaggio "serve la connessione".

**Barre del budget.** La larghezza si imposta con `style` da React (CSSOM), che la Content-Security-Policy `style-src 'self'` consente: provato nel browser.
