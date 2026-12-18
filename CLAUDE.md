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
4. **Prima il piano, poi il codice**: all'inizio di ogni fase un piano completo, approvato dall'utente; poi si lavora come descritto nella regola 13.
5. **Commit piccoli e frequenti**, con messaggi chiari. Mai committare file `.env` o segreti.
6. **Nuove dipendenze**: chiedi conferma prima di installarle, spiegando perché servono. Preferisci librerie mantenute e diffuse.
7. **Database**: ogni modifica allo schema passa da un file di migrazione in `supabase/migrations/`. Mai modifiche manuali non tracciate. Chiedi conferma esplicita prima di qualunque operazione distruttiva (DROP, DELETE di massa, reset).
8. **Mai disattivare RLS** o allargare permessi per "far funzionare" qualcosa. Se una query fallisce per permessi, si corregge la policy.
9. **Tieni traccia delle modifiche**: aggiorna `docs/CHANGELOG.md` e, per scelte architetturali, `docs/DECISIONI.md` (data, decisione, motivo, alternative scartate).
10. **Se qualcosa non è chiaro, chiedi.** Non inventare requisiti.
11. A fine fase: aggiorna la sezione **Stato attuale** di questo file e scrivi la checklist breve della regola 13.
12. **Estetica in Fase 10** (regola dell'utente, dal 2026-12-09; era la Fase 8 fino al cambio di priorità del 2026-12-18): dettagli grafici, ordine e aspetto si curano tutti nella Fase 10. Durante le altre fasi si correggono subito **solo i bug che impediscono l'uso** (layout rotto, pagina bianca, testo illeggibile, errori). Ogni idea estetica o miglioramento non urgente che emerge (di Claude o dell'utente) va annotato in `docs/IDEE-RIFINITURA.md`, senza implementarlo.
13. **Metodo di lavoro per fase** (regola dell'utente, dal 2026-12-10; vale dalla Fase 3):
    - **Un ramo per fase** (es. `fase-3`), con anteprima di Cloudflare su `casa-dev`. Niente sottofasi a/b, salvo necessità reale motivata nel piano.
    - **All'inizio**: piano completo della fase → **attendere l'approvazione**.
    - **Dopo l'approvazione, lavoro in autonomia fino alla fine della fase**: codice, test, migrazioni **solo su `casa-dev`** (con `rls_check` e Advisor), commit sul ramo, verifiche nel browser. Solo brevi aggiornamenti ogni tanto, **senza fermarsi**.
    - **Ci si ferma e si chiede conferma SOLO per**: nuove dipendenze, **qualsiasi** operazione su `casa-prod`, operazioni distruttive, deviazioni dal piano approvato, dubbi sui requisiti.
    - **Push del ramo**: lo fa l'utente, quando Claude lo chiede (Claude dice quando conviene, es. per provare sull'anteprima).
    - **Alla fine**: una sola checklist **breve e mirata** (massimo 15–20 voci, solo ciò che i test automatici non possono verificare), provata dall'utente sull'anteprima; poi migrazioni su `casa-prod` **con conferma dell'utente** e unione su `main` **con conferma dell'utente** (le migrazioni prima dell'unione: regola della produzione in `docs/DECISIONI.md`).
    - Estetica e piccoli miglioramenti: regola 12.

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
| Date/ricorrenze | rrule (RFC 5545) + `Intl` del browser (fusi orari) | fuso **Europe/Rome** sempre esplicito, mai quello del dispositivo; ora legale con regole in `docs/DECISIONI.md`; nomi italiani di giorni e mesi in `src/lib/recurrence/describe.ts` |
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
- `templates` (target_type: list|event|calendar, name, description, payload jsonb, schema_version, is_builtin) — creata in Fase 2 per le liste, estesa in Fase 5; modelli di partenza (Trasloco, Vacanza, Manutenzioni, Compleanni) creati da `private.seed_templates`
- `field_definitions` (calendar_id **o** list_id, key stabile, label, field_type, options jsonb, required, position) — Fase 5; i campi dei modelli stanno nel `payload`; foto/allegato dalla Fase 7 (`docs/DECISIONI.md`)

**Liste** (Fase 2; vedi `docs/DECISIONI.md`)
- `shopping_categories` (name, icon emoji, color `#RRGGBB`, position) — categorie della casa, valide per tutte le liste; sostituiscono i "reparti per negozio" (`store_aisles`, non previsti)
- `lists` (name, kind: shopping|checklist|generic, template_id?, archived, position)
- `list_items` (list_id, name, quantity, unit, category_id?, product_id?, checked, checked_by, checked_at, note, position, custom_fields)
- `products` (catalogo frequenti: name, name_key, category_id?, default_quantity, default_unit, use_count, last_used_at, barcode?) — quantità, unità e categoria "abituali" = quelle dell'ultima volta
- `stores` (name, color, position) · `product_prices` (product_id, store_id?, price_cents, quantity, unit, list_item_id?, recorded_at, recorded_by) — create in Fase 2 **senza interfaccia**, per la versione 2 della lista spesa

**Calendari ed eventi**
- `calendars` (name, color, icon, kind: standard|waste|maintenance|birthdays|custom, visibility: shared|private, owner_id)
- `events` (calendar_id, title, description, all_day, start_at / start_date, end_at / end_date, rrule, rdates date[], until, waste_type_id?, is_project, template_id?, custom_fields) — un progetto non si ripete e può non avere calendario (`calendar_id` vuoto solo per i progetti, Fase 5, migrazione 11); `calendars.template_id` per "Aggiorna il modello"
- `event_exceptions` (event_id, original_occurrence, action: cancelled|moved, new_start)
- `occurrence_status` (event_id, occurrence_key, done, done_by, done_at, note)
- `reminders` (target_type, target_id, user_id?, offset_minutes, at_time?)
- `waste_types` (name, color, icon, instructions) — la raccolta è un evento ricorrente nel calendario di tipo `waste` collegato al tipo di rifiuto

**Eventi-progetto**
- `project_sections` (event_id, title, section_type: checklist|text|list, position, content jsonb) — `photos` dalla Fase 7, `custom` non previsto
- `section_items` (section_id, text, checked, checked_by, checked_at, quantity, unit, position) — senza `custom_fields`

**Spese** (Fase 6, migrazione 12; vedi `docs/DECISIONI.md`)
- `expense_categories` (name, icon emoji, color, position) — 7 categorie di partenza per ogni casa, senza budget
- `expenses` (spent_on date, amount_cents int, category_id? on delete set null, paid_by? → `household_members(user_id, household_id)` on delete set null, note) — niente divisione dei conti
- `expense_budgets` (category_id, valid_from = primo del mese, amount_cents? vuoto = nessun budget) — budget "da questo mese in poi", con storico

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
    - ✅ Completata il 2026-12-08 (`docs/CHECKLIST-FASE-1B.md`). Password dei database reimpostate; Auth di `casa-prod` allineata a dev.
    - Chiave privata age in **due posti** (scelta dell'utente, `docs/DECISIONI.md`): `C:\age-temp\chiave-backup.txt` (fuori dai repo, non sincronizzato) + chiavetta USB. Ripristino: "migrazioni + dati" (`docs/GUIDA-UTENTE.md`).
  - Keep-alive e backup stanno nel repo **privato**: la disattivazione dei workflow programmati dopo 60 giorni di inattività riguarda solo i repo pubblici (vedi `docs/DECISIONI.md`).
  - Ruoli: chi entra con l'invito diventa anche lui **owner** (stessi diritti per entrambi).
  - Password: minimo **6 caratteri**, nessun obbligo sui tipi (scelta dell'utente, `docs/DECISIONI.md`). Stesso valore in Supabase, `config.jsonc`, Zod dell'app e della Edge Function.
- **Fase 2 – Lista spesa**: più liste; voci (nome, quantità e unità, categoria, note, spunta); categorie della casa personalizzabili (nome, emoji, colore, ordine) con categorie di partenza modificabili ed eliminabili; prodotti frequenti con suggerimenti; modelli di lista ("Salva come modello", nessun modello iniziale); sincronizzazione realtime; uso offline con coda modifiche. Divisa in due parti:
  - **Fase 2a – online, solo su `casa-dev`**: migrazione, strato dati, realtime, schermate, modelli, test. Una voce spuntata ha tutto il testo barrato e va **in fondo alla propria categoria**; "Togli i presi" **elimina** le voci spuntate (il catalogo resta). Tabelle `stores` e `product_prices` create senza interfaccia (per la versione 2).
  - **Fase 2b**: copia locale e coda delle modifiche offline (Dexie), gestione dei conflitti, passaggio a `casa-prod`, chiusura della fase.
  - ✅ **Fase 2 completata il 2026-12-10** (`docs/CHECKLIST-FASE-2A.md`, `docs/CHECKLIST-FASE-2B.md`).
- **Fase 3 – Calendari**: calendari multipli (colore, icona, condiviso/personale), eventi singoli e ricorrenti, eccezioni, completamento per occorrenza, viste mese / settimana / agenda, filtro calendari.
- **Fase 4 – Differenziata**: tipi di rifiuto configurabili, regole ricorrenti e date singole, eccezioni, vista dedicata "prossime raccolte".
- **Fase 5 – Modelli e campi personalizzati**: sistema `templates` + `field_definitions` applicato a liste, eventi, calendari; eventi-progetto con sezioni.
  - ✅ **Fase 5 completata il 2026-12-18** (`docs/CHECKLIST-FASE-5.md`).

> **Cambio di priorità del 2026-12-18** (scelta dell'utente, `docs/DECISIONI.md`): nuova Fase 6 Spese; le vecchie Fasi 6, 7 e 8 diventano 7, 9 e 10; la Home "Oggi" diventa la Fase 8.

- **Fase 6 – Spese** (nuova): registro delle spese di casa (data, importo, categoria, chi ha pagato, nota); categorie personalizzabili (nome, emoji, colore, ordine); totali per mese e per categoria; **budget mensile per categoria** con avviso dentro l'app quando ci si avvicina o si supera. **Niente divisione dei conti** tra le due persone (nessun "chi deve quanto").
  - ✅ **Fase 6 completata il 2026-12-18** (`docs/CHECKLIST-FASE-6.md`).
- **Fase 7 – Foto** (era la Fase 6): fotocamera/galleria, compressione, storage privato, allegati su voci lista, eventi, sezioni; campi di tipo foto e allegato; backup esteso alle foto.
  - **CSP**: `img-src` in `public/_headers` dovrà consentire il nostro host Supabase (URL firmati) e `blob:` (anteprime locali delle foto), sempre senza wildcard.
- **Fase 8 – Home "Oggi" a riquadri** (era dentro la vecchia Fase 8): diventa la prima schermata dell'app, con un riquadro per sezione (es. voci da comprare, appuntamenti di oggi/domani, prossima raccolta, scadenze vicine, **spese del mese e budget**). Riquadri **scelti e ordinati dall'utente**. Ispirazione: le dashboard a riquadri delle app di organizzazione familiare, **senza copiarne grafica o marchi**.
- **Fase 9 – Notifiche e riepiloghi** (era la Fase 7): Web Push, promemoria, riepiloghi configurabili (mattina, sera prima, recap serale con "sposta a domani" / "fatto").
  - **Promemoria** (richiesta dell'utente, 2026-12-13): per singolo evento, scelti da ciascuna persona per sé; più un **promemoria predefinito per calendario** (es. "Manutenzioni: 1 settimana prima") proposto per gli eventi nuovi di quel calendario. Vedi `docs/DECISIONI.md`.
  - **Budget**: l'avviso del budget della Fase 6 diventa anche notifica.
- **Fase 10 – Rifinitura** (era la Fase 8): rifinitura grafica (idee in `docs/IDEE-RIFINITURA.md`), accessibilità, peso dell'app; ricerca globale, registro attività, tema scuro, esportazione CSV, revisione sicurezza, test, documentazione d'uso.

### Navigazione (dalla Fase 2a; vedi `docs/DECISIONI.md`)
- Menu laterale: sul telefono pannello aperto da ☰ (si chiude toccando fuori, scegliendo una voce, con Esc o con Indietro); su schermi larghi sempre visibile. Indirizzi dopo il `#`.
- Nel menu le **sezioni principali** con icona (ogni fase aggiunge la sua: Spesa, poi Calendari, Differenziata…); in fondo **Impostazioni**, nome dell'utente ed **Esci**.
- **Impostazioni** è una pagina con l'elenco: Profilo, Casa, Invita (solo owner); poi Categorie (passo 6), Prodotti frequenti (passo 7), **Modelli** (passo 8: pagina unica con i modelli divisi per tipo, per ora solo liste). Una voce compare solo quando il suo passo è pronto.
- Nella sezione Spesa resta l'azione rapida **"Nuova lista da modello"** (passo 8).

### Versione 2
Schede apparecchi + garanzie + storico interventi, manutenzioni, scadenze auto/documenti, rubrica, **bollette e utenze** (collegate al registro spese della Fase 6), bacheca, feed iCal, **app nativa** (Flutter) con widget.

**Lista spesa – versione 2** (le tabelle `stores` e `product_prices` esistono già dalla Fase 2a, senza interfaccia): prezzo e negozio **facoltativi** al momento della spunta, salvati nello storico prezzi; suggerimento del **negozio più conveniente** per ogni prodotto; lista **divisa per negozio**; gestione dei negozi. **Nessuna integrazione** con app o siti dei supermercati.

### Versione 3
Contatori con grafici, menù e ricette, dispensa, faccende, scanner codici a barre, migrazione backend su Raspberry Pi + PocketBase.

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

- **Fase corrente**: **Fase 7 – Foto**: ramo `fase-7` da creare da `main`, piano da preparare e approvare. Metodo: regola 13.
- **Fasi completate**: Fase 0 il 2026-12-04 (`docs/CHECKLIST-FASE-0.md`); Fase 1a il 2026-12-05 (`docs/CHECKLIST-FASE-1A.md`); Fase 1b il 2026-12-08 (`docs/CHECKLIST-FASE-1B.md`) → **Fase 1 completata**; Fase 2a il 2026-12-09 (`docs/CHECKLIST-FASE-2A.md`: 9 passi, migrazioni 5–6 solo su dev, 452 test; tastiera/screen reader non provati, da rifare in Fase 10); Fase 2b il 2026-12-10 (`docs/CHECKLIST-FASE-2B.md`: copia locale Dexie, coda delle modifiche, interfaccia senza rete, 536 test, nessuna migrazione; scelta dell'utente: solo prova minima, il resto e la prova in due su prod si verificano durante l'uso reale) → **Fase 2 completata**. Lista spesa offline in produzione dal 2026-12-10. Fase 3 il 2026-12-13 (`docs/CHECKLIST-FASE-3.md`: calendari, ripetizioni nel fuso Europe/Rome con `Intl`, "Fatto" anche senza rete, colore per evento e scelta rapida aggiunti su richiesta; migrazioni 7–8 su prod, 740 test; iPhone non provato) → **Fase 3 completata**, in produzione dal 2026-12-13. Fase 4 il 2026-12-13 (`docs/CHECKLIST-FASE-4.md`: tipi di rifiuto, sezione Differenziata, "Date scelte" (RDATE) solo nella Differenziata, copia locale v4; migrazione 9 su prod, 792 test; corretta l'unica osservazione della checklist: niente scritta "spostata" nelle righe; iPhone non provato) → **Fase 4 completata**, in produzione dal 2026-12-13. Fase 5 il 2026-12-18 (`docs/CHECKLIST-FASE-5.md`: campi personalizzati su calendari e liste, Progetti con sezioni, modelli di eventi e calendari, progetti senza calendario chiesti durante la fase; migrazioni 10–11 su prod, 923 test; checklist tutta ok) → **Fase 5 completata**, in produzione dal 2026-12-18. Fase 6 il 2026-12-18 (`docs/CHECKLIST-FASE-6.md`: registro delle spese, categorie, budget mensile con storico e avviso 80%/100%, copia locale v6, spese in sola lettura senza rete; migrazione 12 su prod, 1024 test; checklist tutta ok) → **Fase 6 completata**, in produzione dal 2026-12-18. L'app è in uso su `casa-prod` da due persone (PC, Android, iPhone).
- **Stato di `casa-dev`**: 12 migrazioni, come prod (`rls_check` 149 controlli), con i modelli e le categorie di spesa di partenza nelle case di prova; dati di prova delle spese; dati di prova dei calendari (es. "Prova pulizie", "Prova colore", calendario Casa e un vecchio calendario normale chiamato "Differenziata" dell'account di prova) e della Differenziata (regole di prova per i tipi, "Vetro e lattine" rinominato); Edge Function `redeem-invite` (`ALLOWED_ORIGINS` = localhost e anteprime Cloudflare); account di prova `prova1`, `prova2@example.com` e `prova3` (entrato con invito nel giro finale della 2a); dati di prova delle liste presenti (compreso un prodotto finto con nome lunghissimo, utile per le prove di impaginazione).
- **Stato di `casa-prod`**: 12 migrazioni (12 il 2026-12-18, con le 7 categorie di spesa di partenza nella casa reale, senza budget; 10 e 11 il 2026-12-18, con i 4 modelli di partenza nella casa reale, Trasloco e Vacanza senza calendario; 5 e 6 applicate il 2026-12-09; 7 e 8 il 2026-12-13, con il calendario **Casa** creato per la casa reale; 9 il 2026-12-13, con il calendario **Differenziata** e i 5 tipi di partenza, senza regole), catalogo identico a dev (`supabase/tests/catalog_fingerprint.sql`: 342 righe, stessa impronta); `redeem-invite` con `ALLOWED_ORIGINS` = solo `https://app-casa-3bn.pages.dev`; 2 account reali. Advisor: 4 avvisi accettati (i 3 delle funzioni `SECURITY DEFINER` e, da quando compare anche su prod, quello sulle password trapelate, opzione non disponibile: `docs/DECISIONI.md`). **Regola**: il codice arriva su `main` solo quando le sue migrazioni sono già su prod (`docs/DECISIONI.md`, 2026-12-09).
- **Backup e keep-alive** (repo privato `app-casa-backup`, `E:\Documenti\app-casa-backup`): keep-alive lun/gio; backup domenica, cifrato con age v1.4.0 (versione e SHA-256 fissati in `backup.yml`), 26 settimane; rifiuta un backup senza `auth.users`, `households`, `list_items`, `events`, `waste_types`, `field_definitions`, `project_sections` o `expenses` (`events` e `waste_types` aggiunti il 2026-12-13, gli ultimi tre il 2026-12-18; backup manuali di verifica riusciti). Ripristino collaudato il 2026-12-08: procedura "migrazioni + dati" in `docs/GUIDA-UTENTE.md`. Se cambia la password del database di prod: aggiornare il segreto `PROD_DB_URL`. Dalla Fase 7 (foto/Storage) il backup andrà esteso ai file e andrà rivista l'esclusione delle tabelle dello storage.
- **Sul PC dell'utente**: age 1.4.0; strumenti client PostgreSQL 17 (`C:\Program Files\PostgreSQL\17\bin\psql.exe`, non nel PATH); chiave age in `C:\age-temp\chiave-backup.txt` + chiavetta USB. Disco **non cifrato**: rischio accettato (`docs/DECISIONI.md`).
- **Rimandato (fase da decidere)**: Edge Function con cui un owner imposta una password temporanea per chi vive nella stessa casa. Per ora: procedura SQL in `docs/GUIDA-UTENTE.md`.
- **Ultimo aggiornamento**: 2026-12-18
- **Note**: app pubblicata su Cloudflare Pages (produzione → `casa-prod`, anteprime → `casa-dev`). Migrazioni: prima su `casa-dev`, poi su `casa-prod` con `--remote=fhvbozgreybbelquxgev` (la CLI resta collegata a dev). Verifica permessi: `supabase/tests/rls_check.sql` (solo su dev, autonomo, si annulla da sé), **da rilanciare dopo ogni migrazione** insieme all'Advisor (`supabase db advisors --remote`); confronto del catalogo dev/prod dopo ogni migrazione su prod. Mai `db dump --dry-run` con credenziali vere (stampa una password temporanea). A ogni fase: `npm audit` e controllo dell'override di `glob` (`docs/DECISIONI.md`). `@vitejs/plugin-react` 6.3.1 **rimandato**: `npm` lo rifiuta per un conflitto tra dipendenze facoltative (Babel) a monte; non forzare (`--force`/`--legacy-peer-deps`), riprovare a ogni fase. Test dei componenti con `happy-dom` + Testing Library (`// @vitest-environment happy-dom` in testa al file). Impaginazione: righe "nome + comandi" con la regola di `docs/DECISIONI.md` (2026-12-09); verifica a 360/320 px e testo al 150–200%. Push di entrambi i repo: eseguito dall'utente.
