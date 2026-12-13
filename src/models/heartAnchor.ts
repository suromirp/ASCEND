// ASCEND: het verloop van je drempelhartslag en je maximale hartslag (I-423, hartslagankers stap 1,
// docs/onderzoek/Hartslagankers en hoe ze automatisch kloppen.md hoofdstuk 6, besluit
// docs/beslissingen/2026-12-13-drempel-en-max-stellen-zich-bij.md). Een lijst naast de logs, alleen toevoegen:
// per wijziging het veld, het getal, de bron, de dag van de meting en de dag van de wijziging. Het getal zelf
// blijft in `settings.heartRate`; dit is het spoor erachter. Optioneel en additief, dus het schemanummer van de
// back-up verandert niet (storage/migrationsHeartAnchors.ts#migrateHeartRateHistory).

// `restingHr` kwam erbij met I-424 stap 2 (engine/sourceAnchors.ts): je rusthartslag uit je ochtenden.
export const ANCHOR_FIELDS = ['lthr', 'maxHr', 'restingHr'] as const;
export type AnchorField = (typeof ANCHOR_FIELDS)[number];

// De bron als `source`-veld, nooit een leveranciersveld.
export const ANCHOR_SOURCES = ['zelf', 'testloop', 'labtest', 'horloge', 'intervals.icu', 'eigen logs', 'ochtenden'] as const;
export type AnchorSource = (typeof ANCHOR_SOURCES)[number];

export const MAX_ANCHOR_ENTRIES = 100;

export interface AnchorEntry {
  field: AnchorField;
  value: number;
  source: AnchorSource;
  // De dag van de meting; zonder: onbekend, dan telt de dag van de wijziging.
  measuredOn?: string;
  // De dag waarop de regel erbij kwam.
  changedOn: string;
  // Eén tik terug: de regel zet de vorige regel weer als getal (waarde, bron en meetdag van die regel).
  back?: true;
  // Het getal stond er al voor het verloop bestond; de herkomst is niet bekend.
  baseline?: true;
  // De app zette dit getal zelf, uit een bron (I-424 stap 2, besluit 2026-12-13); zonder: jij deed het.
  auto?: true;
  // Wat de bron zei toen jij dit getal koos; je keuze geldt tot de bron daar zinnig van afwijkt (rusthartslag).
  against?: number;
}
