# Registro delle modifiche

Le modifiche più recenti sono in alto. Le scelte e i loro motivi sono in [DECISIONI.md](DECISIONI.md).

## Fase 0 – Fondamenta (completata il 2026-12-04)

### Aggiunto

- Progetto React + TypeScript + Vite, con Tailwind CSS e alias `@/` per gli import.
- Struttura delle cartelle prevista da `CLAUDE.md`.
- Pagina "Hello casa" con lo stato del collegamento al backend.
- Collegamento a Supabase, isolato in `src/data/`.
- Supabase CLI e prima migrazione, vuota, applicata a `casa-dev`.
- PWA: app installabile che si apre anche senza rete; icona provvisoria.
- Pubblicazione su Cloudflare Pages (produzione collegata a `casa-prod`).

### Sicurezza

- File `.env` e impostazioni locali (`.claude/`) esclusi dal repository.
- Validazione della configurazione all'avvio e nella build: una chiave segreta blocca la build.
- Header di sicurezza e Content-Security-Policy limitata al progetto Supabase della build.
- oxlint vieta il client Supabase fuori da `src/data/` e l'import diretto di Zod.

### Qualità

- oxlint, Prettier, controllo dei tipi e test con Vitest.

### Verificato

- Anteprime collegate a `casa-dev`, produzione a `casa-prod`.
- Installazione su Windows e Android, con le istruzioni di `GUIDA-UTENTE.md`; apertura senza rete.

### Ancora aperto

- Prova di installazione su iPhone, con le relative istruzioni di `GUIDA-UTENTE.md`.
