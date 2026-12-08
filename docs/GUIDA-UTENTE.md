# Guida utente

La guida cresce con l'app: ogni fase aggiunge la sua sezione.

## Installare l'app

L'app si apre da un normale indirizzo web e si può installare come le altre app.

**Indirizzo dell'app:** <https://app-casa-3bn.pages.dev>

- **Windows (Chrome o Edge)**: apri l'indirizzo e premi l'icona di installazione nella barra degli indirizzi.
- **Android (Chrome)**: apri l'indirizzo, menu ⋮, poi "Aggiungi a schermata Home" o "Installa app".
- **iPhone (Safari)**: apri l'indirizzo, pulsante Condividi, poi "Aggiungi alla schermata Home".

Le voci dei menu possono cambiare secondo la versione del dispositivo.

## Aggiornamenti

L'app si aggiorna da sola: la versione nuova si scarica in sottofondo e compare alla riapertura successiva.

## Password

La password deve avere almeno 6 caratteri; non servono numeri o simboli obbligatori.
Consiglio: più è lunga, più è sicura. Una frase facile da ricordare, come "gatto rosso in cucina",
è meglio di una parola corta piena di simboli. Non usare la stessa password di altri siti.

Accanto a ogni campo password c'è un **occhio**: premilo per vedere quello che hai scritto, premilo di nuovo
per nasconderlo. Quando premi "Entra" (o il pulsante del modulo) la password torna nascosta da sola.
Se c'è qualcuno vicino, controlla che sia nascosta prima di scriverla.

## Password dimenticata (procedura per chi gestisce l'app)

L'app non può mandare email di recupero: il servizio email gratuito di Supabase consegna solo agli indirizzi
del team del progetto. Se qualcuno dimentica la password, chi gestisce l'app imposta una **password temporanea**
dalla dashboard di Supabase; la persona entra e la cambia subito.

> ⚠️ **Avvertenze, da leggere prima**
>
> - Il comando modifica direttamente una tabella interna di Supabase (`auth.users`). Non è una procedura
>   documentata da Supabase e potrebbe smettere di funzionare in futuro: se dà errore, **non insistere** e
>   chiedi aiuto.
> - L'editor SQL **conserva la cronologia** dei comandi: per questo la password deve essere **solo temporanea**,
>   da cambiare subito. Non usare mai una password che la persona usa altrove.
> - Controlla di essere nel progetto giusto: **`casa-prod`** per le persone vere, `casa-dev` solo per le prove.
> - Comunica la password temporanea **di persona** o a voce, non per email o chat.

**Procedura**

1. Apri la dashboard di Supabase, scegli il progetto e vai in **SQL Editor → New query**.
2. Incolla il comando qui sotto e sostituisci **solo** i due valori tra apici: l'email della persona e la
   password temporanea (almeno 6 caratteri).

   ```sql
   do $$
   declare
     n int;
   begin
     update auth.users
     set encrypted_password = extensions.crypt('PASSWORD-TEMPORANEA', extensions.gen_salt('bf', 10)),
         updated_at = now()
     where email = lower('email@della-persona.it');
     get diagnostics n = row_count;
     if n <> 1 then
       raise exception 'Nessun account con questa email: non è stato modificato nulla';
     end if;
   end $$;
   ```

3. Premi **Run**. Se compare "Success", la password è cambiata. Se compare "Nessun account con questa email",
   controlla l'email: non è stato modificato nulla.
4. Comunica la password temporanea alla persona, di persona.
5. La persona entra nell'app con la password temporanea, apre **Profilo → Cambia password**, scrive la password
   temporanea come "password attuale" e ne sceglie una nuova.
6. Per pulizia, elimina la query dalla cronologia dell'editor SQL, se la dashboard lo consente.

Le sessioni già aperte sugli altri dispositivi restano attive: la nuova password serve per i prossimi accessi.

## Chiave dei backup (age) — per chi gestisce l'app

Ogni settimana GitHub salva una copia del database di `casa-prod` nel repository **privato** `app-casa-backup`,
**cifrata** con il programma age. GitHub conosce solo la **chiave pubblica** (variabile `AGE_RECIPIENT`): con
quella può chiudere il lucchetto, ma non riaprirlo. Per riaprire un backup serve la **chiave privata**, che ha
solo chi gestisce l'app.

> ⚠️ **Senza la chiave privata i backup sono illeggibili, per sempre.** Né GitHub né Supabase possono
> recuperarla. Per questo è conservata in **due posti diversi**.

**Dove si trova**

1. Sul PC: `C:\age-temp\chiave-backup.txt`, in una cartella **fuori** dai repository e **non sincronizzata**
   con il cloud (OneDrive, Google Drive…).
2. Una copia su **chiavetta USB**, tenuta in un posto sicuro di casa, lontano dal PC.

Il file contiene tre righe: data di creazione, chiave pubblica (`age1pq1…`) e chiave privata (`AGE-SECRET-KEY-…`).
È una chiave **post-quantum** (age 1.4.0): per aprire i backup serve age **1.4.0 o più recente**.

**Regole**

- Non spostare né rinominare il file senza aggiornare questa guida. Il nome della cartella contiene "temp":
  **non cancellarla** pensando che sia temporanea.
- Mai copiare la chiave privata in un repository, in un servizio cloud, in una chat o in un'email.
- Il file è leggibile da chiunque usi il tuo account Windows: tieni il PC protetto da password e, se possibile,
  con la **crittografia del disco** attiva (*Impostazioni → Privacy e sicurezza → Crittografia dispositivo*, o
  BitLocker): così, se il PC venisse rubato, il file non sarebbe leggibile. Oggi la crittografia **non è attiva**
  (rischio accettato, vedi `docs/DECISIONI.md`); vale lo stesso per i file con le password dei database.
- **Una volta all'anno** controlla che la chiavetta si legga ancora e che il file sia uguale a quello del PC.
  Una chiavetta dimenticata in un cassetto può rovinarsi.
- Se perdi entrambe le copie: i backup già fatti non si possono più aprire. Va generata subito una nuova coppia
  di chiavi (`age-keygen`) e aggiornata la variabile `AGE_RECIPIENT`, così almeno i backup successivi saranno
  leggibili.
- Se pensi che qualcuno abbia copiato la chiave privata: genera una nuova coppia, aggiorna `AGE_RECIPIENT` e
  valuta di cancellare dal repository i backup vecchi.

**File decifrati.** Un backup decifrato contiene i dati della casa in chiaro. Dopo l'uso va eliminato
**definitivamente**: in Esplora file con **Shift+Canc**, oppure svuotando subito il cestino. Da PowerShell,
`Remove-Item` elimina senza passare dal cestino.

## Email "workflow fallito" (repository `app-casa-backup`)

GitHub manda un'email quando `keep-alive` o `backup` falliscono. Apri il repository, scheda **Actions**, clicca
l'esecuzione rossa e poi il passaggio rosso: l'ultima riga dice cosa non va. Se chiedi aiuto, copia il messaggio
d'errore, ma prima controlla che non contenga password o la stringa `postgresql://…`.

| Messaggio nel log | Causa | Cosa fare |
|---|---|---|
| `PROD_DB_URL must be the Session pooler string` | Il segreto non è la stringa Session pooler | Supabase `casa-prod` → **Connect** → Method **Session pooler**; copia la stringa, metti la password del database al posto di `[YOUR-PASSWORD]` e aggiorna il segreto `PROD_DB_URL` |
| `password authentication failed` | È cambiata la password del database | Aggiorna `PROD_DB_URL` con la password nuova |
| `Network is unreachable` | La stringa usa la connessione diretta (IPv6) | Come la prima riga |
| `sha256sum: WARNING` / `FAILED` nel passaggio "Install age" | Il file di age scaricato non è quello verificato | **Non** cambiare l'impronta alla cieca: chiedi aiuto, va verificato |
| errore di `curl` nel `keep-alive` | Un progetto Supabase non risponde, forse **sospeso** | Dashboard Supabase → il progetto → **Restore/Resume**; poi rilancia il workflow a mano |
| il workflow programmato non parte più | GitHub l'ha disattivato | Scheda **Actions** → il workflow → **Enable workflow** |

Un workflow si rilancia a mano da **Actions** → il workflow → **Run workflow**.

## Messaggi sullo stato

| Messaggio | Significato | Cosa fare |
|---|---|---|
| Backend raggiungibile ✓ | Tutto funziona | Nulla |
| Backend non raggiungibile ✗ | Manca la rete, oppure il server non risponde | Controlla la connessione e riapri l'app |
| Backend raggiunto, ma la chiave non è accettata ✗ | Errore di configurazione | Avvisa chi gestisce l'app |
| Configurazione non valida | Errore di configurazione | Avvisa chi gestisce l'app |
