// The connection with intervals.icu, straight from the phone with the user's own athlete id and API key
// (Basic authentication, user name "API_KEY"). The key lives on this device and never goes into an export.
// Paths and field names follow the OpenAPI description (https://intervals.icu/api/v1/docs); only this
// folder knows them.

export const INTERVALS_BASE_URL = 'https://intervals.icu';
export const INTERVALS_ADAPTER_ID = 'intervals.icu';

export interface IntervalsConnection {
  athleteId: string;
  apiKey: string;
}

type IntervalsErrorKind = 'input' | 'auth' | 'athlete' | 'rate' | 'server' | 'network' | 'response' | 'write' | 'rejected';

/** The message is ready to show to the user. */
export class IntervalsError extends Error {
  kind: IntervalsErrorKind;
  constructor(kind: IntervalsErrorKind, message: string) {
    super(message);
    this.name = 'IntervalsError';
    this.kind = kind;
  }
}

export const MESSAGES: Record<Exclude<IntervalsErrorKind, 'input'>, string> = {
  auth: 'intervals.icu herkent je API-sleutel niet. Kopieer de sleutel opnieuw uit de instellingen van intervals.icu.',
  athlete: 'Met deze sleutel is er geen toegang tot deze athlete-id. Controleer de id; die begint met een i, bijvoorbeeld i12345.',
  rate: 'intervals.icu vraagt even te wachten met opnieuw proberen. Probeer het over een paar minuten nog eens.',
  server: 'intervals.icu heeft op dit moment een storing. Probeer het later nog eens; je eigen gegevens in ASCEND zijn niet geraakt.',
  network: 'Geen verbinding met intervals.icu. Controleer je internet en probeer het later opnieuw.',
  response: 'intervals.icu gaf een onleesbaar antwoord. Probeer het later nog eens.',
  write: 'Deze sleutel geeft geen recht om trainingen in je agenda te zetten. Maak in intervals.icu een nieuwe API-sleutel aan en plak hem opnieuw in ASCEND.',
  rejected: 'intervals.icu nam de training niet aan. Probeer het later nog eens; blijft het gebeuren, laat het dan weten.',
};

export function normalizeConnection(raw: { athleteId: string; apiKey: string }): IntervalsConnection {
  const athleteId = raw.athleteId.trim();
  const apiKey = raw.apiKey.trim();
  if (!athleteId) throw new IntervalsError('input', 'Vul je athlete-id in. Je vindt hem in de instellingen van intervals.icu.');
  if (!/^[A-Za-z0-9_-]+$/.test(athleteId)) throw new IntervalsError('input', 'Je athlete-id mag alleen letters en cijfers bevatten, bijvoorbeeld i12345.');
  if (!apiKey) throw new IntervalsError('input', 'Vul je API-sleutel in. Je maakt hem aan in de instellingen van intervals.icu, onder Developer.');
  return { athleteId, apiKey };
}

export function basicAuthHeader(apiKey: string): string {
  return `Basic ${btoa(`API_KEY:${apiKey}`)}`;
}

/** "intervals.icu:i123" becomes "i123"; undefined for an id of another provider. */
export function intervalsActivityId(externalId: string): string | undefined {
  const prefix = `${INTERVALS_ADAPTER_ID}:`;
  return externalId.startsWith(prefix) && externalId.length > prefix.length ? externalId.slice(prefix.length) : undefined;
}

export function intervalsUrl(activityId: string): string {
  return `${INTERVALS_BASE_URL}/api/v1/activity/${encodeURIComponent(activityId)}/intervals`;
}

/** Anything that is not an error of this file reads as a connection problem. */
export function intervalsErrorMessage(err: unknown): string {
  return err instanceof IntervalsError ? err.message : MESSAGES.network;
}
