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

## Messaggi sullo stato

| Messaggio | Significato | Cosa fare |
|---|---|---|
| Backend raggiungibile ✓ | Tutto funziona | Nulla |
| Backend non raggiungibile ✗ | Manca la rete, oppure il server non risponde | Controlla la connessione e riapri l'app |
| Backend raggiunto, ma la chiave non è accettata ✗ | Errore di configurazione | Avvisa chi gestisce l'app |
| Configurazione non valida | Errore di configurazione | Avvisa chi gestisce l'app |
