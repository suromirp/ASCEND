// ASCEND: wat een bron zelf als hartslagankers voor hardlopen houdt (I-424 stap 2,
// docs/onderzoek/Hartslagankers en hoe ze automatisch kloppen.md hoofdstuk 6 stap 2). Een algemene vorm met de
// bron in `source`, nooit een leveranciersveld; een adapter vult hem via `fetchHeartAnchors`
// (integrations/types.ts). Bewaard op het toestel, niet in een back-up (storage/sourceAnchors.ts).

export interface SourceHeartAnchors {
  // De bron, het id van de adapter ("intervals.icu").
  source: string;
  // Drempelhartslag en maximale hartslag voor hardlopen zoals de bron ze nu heeft.
  lthr?: number;
  maxHr?: number;
  // ISO-tijdstip van de laatste keer dat lezen lukte.
  readAt?: string;
  // ISO-tijdstip van de laatste poging, gelukt of niet (de rem tussen twee pogingen).
  triedAt?: string;
  // De laatste poging mislukte; wat hier staat kan ouder zijn.
  failed?: boolean;
}

// "Getallen van je bronnen": zelf bijstellen (het advies), alleen tonen, of uit.
export type SourceAnchorMode = 'auto' | 'show' | 'off';

// "Maximum uit je eigen lopen" (engine/ownMaxHr.ts, I-424 stap 3): zelf bijstellen (het advies), alleen tonen, of uit.
export type OwnMaxMode = 'auto' | 'show' | 'off';
