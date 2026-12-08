# CLAUDE.md — App Casa (blocco appunti condiviso per la casa)

> Questo file è la "memoria" del progetto per Claude Code. Va letto all'inizio di ogni sessione.
> Va aggiornato (sezione **Stato attuale**) alla fine di ogni fase.

---

## 1. Obiettivo

Web-app installabile (PWA) per gestire la casa in due persone (l'utente e la compagna):
lista spesa, calendari multipli personalizzabili, raccolta differenziata configurabile,
eventi-progetto con sezioni personalizzate, foto, notifiche e riepiloghi.
Tutto **sincronizzato in tempo reale** tra PC Windows, Android e iPhone.

Principi guida:
- **Personalizzazione totale**: niente dati "fissi" nel codice (date, categorie, tipi rifiuto...). Tutto configurabile dall'utente.
- **Modelli riutilizzabili ovunque** (liste, eventi, manutenzioni, schede, utenze, calendari).
- **Correttezza e sicurezza prima della velocità di sviluppo.**
- **Costo zero** (solo piani gratuiti).
- **Portabilità**: in futuro il backend migrerà su Raspberry Pi con PocketBase, e potrà nascere un'app nativa (Flutter) con widget. Il codice deve restare indipendente dal backend dove possibile.

---

## 2. Regole di lavoro per Claude Code (OBBLIGATORIE)

1. **Lingua**: comunica sempre in italiano. Codice, nomi di variabili e commit in inglese; testi dell'interfaccia in italiano.
2. **L'utente non è uno sviluppatore web**: è un ingegnere dell'automazione (PLC Siemens, Python base). Spiega *cosa* fai e *perché* in modo chiaro, con analogie se utili. Niente gergo non spiegato.
3. **Una fase alla volta.** Lavora solo sulla fase indicata in "Stato attuale". Non anticipare funzioni di fasi successive.
4. **Prima il piano, poi il codice.** Per ogni attività: proponi un piano breve → attendi conferma → implementa → spiega come provare.
5. **Commit piccoli e frequenti**, con messaggi chiari. Mai committare file `.env` o segreti.
6. **Nuove dipendenze**: chiedi conferma prima di installarle, spiegando perché servono. Preferisci librerie mantenute e diffuse.
7. **Database**: ogni modifica allo schema passa da un file di migrazione in `supabase/migrations/`. Mai modifiche manuali non tracciate. Chiedi conferma esplicita prima di qualunque operazione distruttiva (DROP, DELETE di massa, reset).
8. **Mai disattivare RLS** o allargare permessi per "far funzionare" qualcosa. Se una query fallisce per permessi, si corregge la policy.
9. **Tieni traccia delle modifiche**: aggiorna `docs/CHANGELOG.md` e, per scelte architetturali, `docs/DECISIONI.md` (data, decisione, motivo, alternative scartate).
10. **Se qualcosa non è chiaro, chiedi.** Non inventare requisiti.
11. A fine fase: aggiorna la sezione **Stato attuale** di questo file e scrivi una checklist di prova manuale per l'utente.

---

## 3. Architettura

```
[Telefono / PC]  ──HTTPS──>  Cloudflare Pages   (serve la web-app, build da GitHub)
      │
      └──HTTPS / WebSocket──>  Supabase          (Postgres + Auth + Storage + Realtime + Edge Functions)
                                     │
GitHub repo PUBBLICO (codice) ── CI (GitHub Actions)
GitHub repo PRIVATO app-casa-backup ── keep-alive + backup settimanale cifrato (GitHub Actions)
```

### Stack
| Ambito | Scelta | Note |
|---|---|---|
| Frontend | React + TypeScript + Vite | |
| Stile | Tailwind CSS | tema chiaro/scuro |
| PWA | vite-plugin-pwa (Workbox) | manifest, service worker, installabilità |
| Cache offline | IndexedDB (Dexie) | copia locale dati + coda modifiche offline |
| Validazione | Zod | su ogni input utente e su ogni dato in arrivo |
| Date/ricorrenze | rrule (RFC 5545) + date-fns / date-fns-tz | fuso **Europe/Rome**, attenzione all'ora legale |
| Backend | Supabase (piano Free) | due progetti: `casa-dev` e `casa-prod` |
| Funzioni server | Supabase Edge Functions (Deno) + pg_cron | notifiche e riepiloghi |
| Notifiche | Web Push standard (VAPID) | nessun servizio terzo |
| Hosting | Cloudflare Pages (piano Free) | deploy automatico da branch `main` |
| Test | Vitest (logica), Playwright (flussi principali) | |
| Qualità del codice | oxlint (lint) + Prettier (formattazione) | oxlint vieta il client Supabase fuori da `src/data/`; vedi `docs/DECISIONI.md` |

### Strato dati isolato (portabilità)
Tutto l'accesso ai dati passa da `src/data/` (repository per entità: `listsRepo`, `eventsRepo`...).
I componenti UI **non** chiamano mai direttamente il client Supabase.
Così la futura migrazione a PocketBase richiederà di riscrivere solo `src/data/`.

### Ambienti
- `casa-dev`: sviluppo e prove. Si può svuotare.
- `casa-prod`: dati reali. Le migrazioni si applicano qui solo dopo averle provate su dev e con conferma dell'utente.

---

## 4. Sicurezza (requisiti non negoziabili)

- **Row Level Security attiva su TUTTE le tabelle.** Accesso consentito solo ai membri della stessa `household` (funzione helper `private.is_household_member(household_id)`), più le regole di visibilità (es. calendari personali visibili solo al proprietario).
- **Funzioni del database**: le funzioni di supporto (controlli usati dalle policy, funzioni dei trigger, utilità interne) vanno **sempre nello schema `private`**, che la Data API non espone. In `public` solo le funzioni che l'app (o una Edge Function) deve chiamare, ognuna con i propri controlli interni su chi la chiama. Tutte con `search_path = ''` e nomi completi (`public.…`, `private.…`); `EXECUTE` revocato a tutti e concesso solo ai ruoli che servono.
- **Chiavi Supabase**: nel frontend SOLO la chiave pubblica (*publishable*, ex `anon`). La chiave segreta (*secret*, ex `service_role`) esiste solo nei segreti delle Edge Functions e di GitHub Actions. Mai nel codice, mai nel repo.
- `.env` in `.gitignore`; nel repo solo `.env.example` senza valori.
- **Il repository del codice è PUBBLICO**: nessun dato personale, segreto, dump di database, foto, email o nome reale deve mai finirci (nemmeno nei test, nei seed o nei log). Prima di ogni commit verificare i file inclusi.
- **Backup**: MAI nel repository pubblico né come artifact di GitHub Actions del repo pubblico. I backup vanno **cifrati** (es. age/GPG, chiave conservata solo dall'utente) e salvati in un **repository separato privato** (`app-casa-backup`).
- **Storage foto**: bucket privato `attachments`, percorso `household_id/...`, policy che verificano l'appartenenza alla household. Accesso alle immagini solo con URL firmati a scadenza breve.
- **Niente dati finanziari sensibili**: non si salvano IBAN, numeri di carte, credenziali di fornitori. Per le utenze solo "domiciliata sì/no".
- **Inviti**: la compagna entra con un codice invito monouso con scadenza, non con link permanenti.
- **Validazione** con Zod lato client e vincoli (CHECK, NOT NULL, FK) lato database. Il database è l'ultima difesa.
- **Header di sicurezza** su Cloudflare (`_headers`): Content-Security-Policy, X-Content-Type-Options, Referrer-Policy, Permissions-Policy (fotocamera solo self).
- **Dipendenze**: versioni bloccate (lockfile), `npm audit` a ogni fase.
- **Feed iCal (fase futura)**: token lungo, casuale, revocabile, per singolo calendario, sola lettura.
- Da verificare all'avvio: nei progetti Supabase recenti l'esposizione delle tabelle alla Data API potrebbe richiedere GRANT espliciti. Controllare la documentazione attuale e documentare in `docs/DECISIONI.md`.

---

## 5. Concetti trasversali

### 5.1 Household (casa)
Contenitore condiviso. Ogni dato appartiene a una household. Ogni utente ha un profilo (nome visualizzato, fuso orario, preferenze).

### 5.2 Campi fissi + campi personalizzati
Ogni entità ha:
- **campi fissi** solo dove l'app deve calcolare (date, ricorrenze, importi, stati, ordinamenti);
- **campi personalizzati** in una colonna `custom_fields jsonb`, definiti dall'utente tramite `field_definitions`.
Tipi di campo: testo, testo lungo, numero, data, sì/no, scelta singola, scelta multipla, foto, allegato, link.

### 5.3 Modelli (templates)
Qualunque entità può essere salvata come modello e istanziata. Tabella unica `templates` con `target_type` e `payload jsonb` versionato (`schema_version`). Si forniscono alcuni modelli di base, modificabili ed eliminabili.

### 5.4 Ricorrenze
Unico motore per eventi, manutenzioni, differenziata, scadenze: **RRULE (RFC 5545)** + RDATE (date singole) + eccezioni (annullata / spostata).
- Timestamp in `timestamptz` (UTC) nel DB; calcolo delle occorrenze nel fuso **Europe/Rome**.
- Gli eventi "tutto il giorno" usano `date`, non timestamp.
- Test obbligatori sui cambi di ora legale (ultima domenica di marzo e di ottobre).

### 5.5 Completamento per occorrenza
Lo stato "fatto" di una singola occorrenza di un evento ricorrente si salva a parte (`occurrence_status`), senza toccare la serie.

### 5.6 Allegati / foto
Tabella unica `attachments` collegata a qualunque entità (`target_type`, `target_id`). Prima dell'upload: ridimensionamento lato client (lato lungo max ~1600 px, JPEG/WebP qualità ~0,8, obiettivo 200–400 KB) e miniatura.

### 5.7 Registro attività
`activity_log`: chi ha fatto cosa e quando (per "l'utente ha completato: cambio filtro").

---

## 6. Schema dati (bozza — da raffinare fase per fase)

> Ogni tabella ha: `id uuid pk`, `household_id` (se applicabile), `created_at`, `updated_at`, `created_by`.
> Le tabelle marcate *(futuro)* NON vanno create finché non si arriva alla loro fase.

**Base**
- `profiles` (user_id, display_name, timezone, preferences jsonb)
- `households` (name)
- `household_members` (household_id, user_id, role: owner|member)
- `household_invites` (household_id, code_hash, expires_at, used_at, created_by)

**Modelli e campi**
- `templates` (target_type, name, description, payload jsonb, schema_version, is_builtin)
- `field_definitions` (target_type, template_id?, key, label, field_type, options jsonb, required, position)

**Liste**
- `lists` (name, kind: shopping|checklist|generic, store_id?, template_id?, archived)
- `list_items` (list_id, name, quantity, unit, aisle_id?, product_id?, checked, checked_by, checked_at, note, position, custom_fields)
- `stores` (name, color) · `store_aisles` (store_id, name, position)
- `products` (catalogo frequenti: name, default_aisle_id, default_quantity, default_unit, use_count, last_used_at, barcode?)

**Calendari ed eventi**
- `calendars` (name, color, icon, kind: standard|waste|maintenance|birthdays|custom, visibility: shared|private, owner_id)
- `events` (calendar_id, title, description, all_day, start_at / start_date, end_at / end_date, rrule, rdates date[], until, waste_type_id?, is_project, template_id?, custom_fields)
- `event_exceptions` (event_id, original_occurrence, action: cancelled|moved, new_start)
- `occurrence_status` (event_id, occurrence_key, done, done_by, done_at, note)
- `reminders` (target_type, target_id, user_id?, offset_minutes, at_time?)
- `waste_types` (name, color, icon, instructions) — la raccolta è un evento ricorrente nel calendario di tipo `waste` collegato al tipo di rifiuto

**Eventi-progetto**
- `project_sections` (event_id, title, section_type: checklist|text|list|photos|custom, position, content jsonb)
- `section_items` (section_id, text, checked, quantity, position, custom_fields)

**Allegati e attività**
- `attachments` (target_type, target_id, storage_path, thumb_path, mime, size_bytes, width, height)
- `activity_log` (actor_id, action, target_type, target_id, summary)

**Notifiche e riepiloghi**
- `push_subscriptions` (user_id, endpoint, p256dh, auth, device_label, last_ok_at)
- `digest_settings` (user_id, kind: morning|evening_before|evening_recap|custom, local_time, weekdays int[], include jsonb, send_if_empty, enabled)
- `notification_log` (user_id, kind, ref, sent_at, status) — evita doppi invii

**Casa e manutenzioni** *(futuro – versione 2)*
- `assets` (schede apparecchi/impianti/auto: name, category, brand, model, serial, purchase_date, warranty_until, service_contact_id?, custom_fields)
- `maintenance_logs` (asset_id, date, performed_by, cost, notes, custom_fields)
- `contacts` (rubrica utile: name, role, phone, email, notes)
- `utilities` (utenze: type, provider, customer_code, pod_pdr, contract_end, billing_period, direct_debit bool, custom_fields)
- `bills` (utility_id, period_start, period_end, amount, due_date, status: due|paid|direct_debit, consumption, consumption_unit)
- `board_notes` (bacheca post-it)
- `ical_tokens` (calendar_id, token_hash, revoked_at)

**Altro** *(futuro – versione 3)*: `meter_readings`, `recipes`, `meal_plans`, `pantry_items`, `chores`.

---

## 7. Fasi di sviluppo

### Versione 1
- **Fase 0 – Fondamenta**: repo, progetto Vite+React+TS+Tailwind+PWA, struttura cartelle, collegamento a `casa-dev`, CLI Supabase e prima migrazione vuota, `.env.example`, `docs/`, lint/format, primo deploy su Cloudflare Pages (pagina "Hello casa" installabile).
- **Fase 1 – Accesso e casa condivisa**: login (email + password), profilo, creazione household, invito con codice, RLS di base, keep-alive e backup con GitHub Actions. Divisa in due parti:
  - **Fase 1a – solo su `casa-dev`**: impostazioni Auth (registrazione libera disattivata: si entra solo tramite invito), migrazione con tabelle/GRANT/RLS/policy, verifica dei permessi, Edge Function `redeem-invite`, strato dati, schermate, test Vitest, workflow CI (a ogni push e pull request: lint, format, typecheck, test, build).
  - **Fase 1b**: repo privato `app-casa-backup` con keep-alive e backup cifrato (age), passaggio a `casa-prod`, documentazione di fine fase.
    - ⚠️ **Prima di configurare il backup**: ricordare all'utente di **reimpostare le password dei database di `casa-prod` e `casa-dev`** (quelle attuali sono state esposte in una chat).
    - ✅ Impostazioni Auth di `casa-prod` fatte dall'utente il 2026-12-05: registrazione libera, accesso anonimo e manual linking spenti; solo Email, password minima 6; "Require current password when changing password" attiva, "Secure password change" spenta; Site URL = indirizzo di produzione. Utenti al 2026-12-05: nessuno.
    - In `docs/GUIDA-UTENTE.md` sottolineare che la chiave privata age va conservata in **due posti diversi**: senza di essa i backup sono illeggibili. Scelta dell'utente (2026-12-07, `docs/DECISIONI.md`): niente password manager; file locale `C:\age-temp\chiave-backup.txt` (fuori dai repo, non sincronizzato) + copia su chiavetta USB.
  - Keep-alive e backup stanno nel repo **privato**: la disattivazione dei workflow programmati dopo 60 giorni di inattività riguarda solo i repo pubblici (vedi `docs/DECISIONI.md`).
  - Ruoli: chi entra con l'invito diventa anche lui **owner** (stessi diritti per entrambi).
  - Password: minimo **6 caratteri**, nessun obbligo sui tipi (scelta dell'utente, `docs/DECISIONI.md`). Stesso valore in Supabase, `config.jsonc`, Zod dell'app e della Edge Function.
- **Fase 2 – Lista spesa**: liste, voci, negozi e reparti ordinabili, prodotti frequenti con suggerimenti, sincronizzazione realtime, uso offline con coda modifiche.
- **Fase 3 – Calendari**: calendari multipli (colore, icona, condiviso/personale), eventi singoli e ricorrenti, eccezioni, completamento per occorrenza, viste mese / settimana / agenda, filtro calendari.
- **Fase 4 – Differenziata**: tipi di rifiuto configurabili, regole ricorrenti e date singole, eccezioni, vista dedicata "prossime raccolte".
- **Fase 5 – Modelli e campi personalizzati**: sistema `templates` + `field_definitions` applicato a liste, eventi, calendari; eventi-progetto con sezioni.
- **Fase 6 – Foto**: fotocamera/galleria, compressione, storage privato, allegati su voci lista, eventi, sezioni.
  - **CSP**: `img-src` in `public/_headers` dovrà consentire il nostro host Supabase (URL firmati) e `blob:` (anteprime locali delle foto), sempre senza wildcard.
- **Fase 7 – Notifiche e riepiloghi**: Web Push, promemoria, riepiloghi configurabili (mattina, sera prima, recap serale con "sposta a domani" / "fatto").
- **Fase 8 – Rifinitura**: ricerca globale, registro attività, tema scuro, esportazione CSV, revisione sicurezza, test, documentazione d'uso.

### Versione 2
Schede apparecchi + garanzie + storico interventi, manutenzioni, scadenze auto/documenti, rubrica, **bollette e utenze**, bacheca, feed iCal.

### Versione 3
Contatori con grafici, menù e ricette, dispensa, faccende, scanner codici a barre, app nativa (Flutter) con widget, migrazione backend su Raspberry Pi + PocketBase.

---

## 8. Struttura cartelle (prevista)

```
/
├─ CLAUDE.md
├─ docs/            CHANGELOG.md, DECISIONI.md, GUIDA-UTENTE.md
├─ public/          icone PWA, _headers (Cloudflare)
├─ src/
│  ├─ app/          routing, layout, provider
│  ├─ features/     una cartella per area: auth, lists, calendars, waste, projects, ...
│  ├─ data/         repository (unico punto che parla con il backend)
│  ├─ lib/          utilità: date, ricorrenze, immagini, validazione
│  └─ components/   componenti UI riusabili
├─ supabase/
│  ├─ migrations/   SQL versionato
│  └─ functions/    Edge Functions
└─ .github/workflows/  CI (keep-alive e backup sono nel repo privato app-casa-backup)
```

---

## 9. Stato attuale

- **Fase corrente**: Fase 1b (iniziata il 2026-12-05; vedi "Avanzamento 1b"): repo privato `app-casa-backup`, keep-alive, backup cifrato, passaggio a `casa-prod`, documentazione di fine Fase 1. All'inizio: proporre gli aggiornamenti minori **uno alla volta** (vedi Note), poi il promemoria in §7 sulle password dei database. Fase 1a completata il 2026-12-05 (`docs/CHECKLIST-FASE-1A.md`); Fase 0 completata il 2026-12-04.
- **Avanzamento 1b**: piano confermato il 2026-12-05; password dei database reimpostate dall'utente; passo 2 (`keep_alive` su dev) fatto; passo 3 (migrazioni, verifiche, Edge Function su prod) fatto; passo 4 (primo uso reale su prod, due persone, PC/Android/iPhone) fatto il 2026-12-05; intermezzo: pulsante "occhio" nei campi password (2026-12-05); passo 5 (repo privato verificato, chiavi age, `AGE_RECIPIENT`) fatto il 2026-12-07; passo 6 (5 segreti) e passo 7 (workflow `keep-alive.yml` e `backup.yml` nel repo privato, commit locale) fatti il 2026-12-08; passo 8 (backup verde, decifratura, ripristino collaudato su dev, pulizia) fatto il 2026-12-08; prossimo: passo 9 (rilancio del backup dopo l'ultima correzione, chiusura della Fase 1 con checklist). Sul PC: strumenti client PostgreSQL 17 (`C:\Program Files\PostgreSQL\17\bin\psql.exe`, non nel PATH). Disco del PC non cifrato: rischio accettato (`docs/DECISIONI.md`). Mai `db dump --dry-run` su prod (stampa una credenziale temporanea). Aggiunte dell'utente al piano: in GUIDA-UTENTE eliminare **definitivamente** (Shift+Canc o svuotando il cestino) il backup decifrato dopo la prova (la chiave invece resta in `C:\age-temp\chiave-backup.txt`, vedi §7); il **ripristino completo su `casa-dev` al passo 8 è obbligatorio** (collaudo del backup).
- **Stato di `casa-dev`**: 4 migrazioni applicate; Edge Function `redeem-invite` pubblicata (impostazione `ALLOWED_ORIGINS` = localhost e anteprime Cloudflare); dati svuotati dopo il collaudo del backup (2026-12-08); account di prova ricreati: `prova1` e `prova2@example.com`.
- **Stato di `casa-prod`** (2026-12-05): 4 migrazioni applicate; permessi, RLS, policy e trigger identici a `casa-dev` (confronto del catalogo, 56 righe uguali). Edge Function `redeem-invite` pubblicata, con `ALLOWED_ORIGINS` = solo `https://app-casa-3bn.pages.dev`; prove senza account superate. Advisor: 3 avvisi (quello sulle password trapelate non compare, ma l'opzione è non disponibile: vedi `docs/DECISIONI.md`). Nessun account.
- **Rimandato (fase da decidere)**: Edge Function con cui un owner imposta una password temporanea per chi vive nella stessa casa. Per ora: procedura SQL in `docs/GUIDA-UTENTE.md`.
- **Chiuso dalla Fase 0**: installazione su iPhone provata dall'utente il 2026-12-05 (da spuntare nella checklist di fine 1b).
- **Ultimo aggiornamento**: 2026-12-07
- **Note**: app pubblicata su Cloudflare Pages (produzione → `casa-prod`, anteprime → `casa-dev`). Migrazioni: prima su `casa-dev`, poi su `casa-prod` con `--remote=fhvbozgreybbelquxgev` (la CLI resta collegata a dev). Verifica permessi: `supabase/tests/rls_check.sql` (solo su dev, si annulla da sé), **da rilanciare dopo ogni migrazione** insieme all'Advisor (`supabase db advisors --remote`). A ogni fase: `npm audit` e controllo dell'override di `glob` (`docs/DECISIONI.md`). Repo privato `app-casa-backup` da creare in Fase 1b. Aggiornamenti minori: `vite` 8.4.1 e `prettier` 3.10.2 installati il 2026-12-05. `@vitejs/plugin-react` 6.3.1 **rimandato**: `npm` lo rifiuta per un conflitto tra dipendenze facoltative (Babel) a monte; non forzare (`--force`/`--legacy-peer-deps`), riprovare a ogni fase. Push: account GitHub indicato nell'URL di `origin`, eseguito dall'utente.
