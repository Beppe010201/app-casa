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
