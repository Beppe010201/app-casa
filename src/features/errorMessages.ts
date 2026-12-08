import { DataError, type DataErrorCode } from '@/data/errors.ts'

/** One message for every error code: the Record type makes a missing one a compile error. */
export const ERROR_MESSAGES: Record<DataErrorCode, string> = {
  invalid_credentials: 'Email o password non corrette.',
  wrong_password: 'La password attuale non è corretta.',
  same_password: 'La nuova password deve essere diversa da quella attuale.',
  weak_password: 'Password non accettata: scegline una più lunga.',
  not_signed_in: 'La sessione è scaduta: accedi di nuovo.',
  not_allowed: 'Non hai i permessi per questa operazione.',
  not_found: 'Elemento non trovato: forse è già stato modificato.',
  already_exists: 'Esiste già un elemento con questo nome.',
  already_in_household: 'Fai già parte di una casa.',
  invalid_invite: 'Codice non valido o scaduto.',
  email_taken: 'Questa email ha già un account: accedi con email e password.',
  invalid_request: 'Dati non validi: controlla i campi.',
  rate_limited: 'Troppi tentativi: aspetta qualche minuto e riprova.',
  network: 'Connessione assente o server non raggiungibile: riprova.',
  unknown: 'Qualcosa è andato storto: riprova.',
}

export function errorMessage(error: unknown): string {
  return error instanceof DataError
    ? ERROR_MESSAGES[error.code]
    : ERROR_MESSAGES.unknown
}
