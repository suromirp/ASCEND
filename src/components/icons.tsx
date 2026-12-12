import type { ReactNode } from 'react';

// De iconenset van ASCEND ("steen en contour"): eigen lijniconen, 1,6 px dik,
// ronde uiteinden, in de kleur van de tekst eromheen (currentColor). Geen
// bibliotheek. Kleur zet de aanroeper: brons of goud voor wat actief is, de
// gedempte inktkleur voor de rest. Alle tekens staan op een raster van 24 bij 24.
//
// Gebruik: <Icon name="stand" /> of <Icon name="gedaan" size={24} />.
// Een icoon naast een woord is versiering (aria-hidden); een icoon dat alleen
// staat, krijgt een `label` en wordt dan voorgelezen.

const PATHS = {
  // Tabbalk
  vandaag: (
    <>
      <path d="M3 18h18" />
      <path d="M6.5 18a5.5 5.5 0 0 1 11 0" />
      <path d="M12 6.5V8.5" />
      <path d="M5.6 10.1l1.3 1.3" />
      <path d="M18.4 10.1l-1.3 1.3" />
      <path d="M7 21h10" />
    </>
  ),
  week: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 9.5h17" />
      <path d="M8 3v3.5M16 3v3.5" />
      <path d="M6.5 17l3-3.2 2 1.6 3-3.4 3 5" />
    </>
  ),
  stand: (
    <>
      <path d="M3 19h18" />
      <path d="M5.5 15.5c2.2-.6 3.8-4 6.5-4s4.3 3.4 6.5 4" />
      <path d="M8.5 11.5c1.2-.5 2-3 3.5-3s2.3 2.5 3.5 3" />
      <path d="M11 6.2c.3-.4.6-1.2 1-1.2s.7.8 1 1.2" />
    </>
  ),
  ascend: (
    <>
      <path d="M3 19l6-10 3.5 5.5 2.5-3.5L21 19z" />
      <path d="M15 11V5.5l3 1-3 1" />
    </>
  ),
  logboek: (
    <>
      <path d="M12 6.5C9.8 5 7 4.6 4 5.2v13c3-.6 5.8-.2 8 1.3 2.2-1.5 5-1.9 8-1.3v-13c-3-.6-5.8-.2-8 1.3z" />
      <path d="M12 6.5v13" />
    </>
  ),
  // Het tandwiel (Meer): acht tanden rond een gat.
  tandwiel: (
    <>
      <path d="M10.39 4.78L10.95 2.46H13.05L13.61 4.78L15.97 5.75L18 4.51L19.49 6L18.25 8.03L19.22 10.39L21.54 10.95V13.05L19.22 13.61L18.25 15.97L19.49 18L18 19.49L15.97 18.25L13.61 19.22L13.05 21.54H10.95L10.39 19.22L8.03 18.25L6 19.49L4.51 18L5.75 15.97L4.78 13.61L2.46 13.05V10.95L4.78 10.39L5.75 8.03L4.51 6L6 4.51L8.03 5.75Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  // Waar je bent (een speld) en zoeken (een vergrootglas).
  locatie: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  zoeken: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20" />
    </>
  ),
  // Toestand van een training
  gedaan: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.3l2.7 2.6L16.2 9.5" />
    </>
  ),
  gepland: <circle cx="12" cy="12" r="8.5" />,
  vandaagStip: (
    <>
      <circle cx="12" cy="12" r="8.5" opacity=".45" />
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
    </>
  ),
  rustdag: <path d="M3 9.5c3 0 4.5 5 9 5s6-5 9-5" />,
  verplaatst: (
    <>
      <path d="M5 16a7 7 0 0 1 12.5-6" />
      <path d="M18 5v5h-5" />
    </>
  ),
  // Soorten training en onderweg
  test: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4h11l-2 3.5 2 3.5H6" />
    </>
  ),
  lopen: (
    <>
      <path d="M3 16.5V13l3-1 2-5h3l1 3 4 1.5c2.5.9 5 2 5 4v1H3z" />
      <path d="M3 19.5h18" />
    </>
  ),
  pauze: <path d="M9 6.5v11M15 6.5v11" />,
  // Een slot: een vaste afspraak die de planning niet verplaatst.
  slot: (
    <>
      <rect x="5.5" y="11" width="13" height="9.5" rx="2" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </>
  ),
  kracht: <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />,
  wandelen: (
    <>
      <path d="M8 3l3 18" />
      <path d="M6.5 6.5h4" />
      <path d="M15 4c1.7 0 3 1.3 3 3s-1.3 3-3 3" />
      <path d="M15 10l2 11" />
    </>
  ),
  rugzak: (
    <>
      <path d="M8 7V5.5A2.5 2.5 0 0 1 10.5 3h3A2.5 2.5 0 0 1 16 5.5V7" />
      <rect x="5.5" y="7" width="13" height="14" rx="3.5" />
      <path d="M9 14h6v4H9z" />
    </>
  ),
  bivak: (
    <>
      <path d="M3 20L12 5l9 15z" />
      <path d="M12 5v15" />
      <path d="M9 20l3-5 3 5" />
    </>
  ),
  horloge: (
    <>
      <rect x="7" y="6.5" width="10" height="11" rx="3" />
      <path d="M9 6.5L9.6 3h4.8l.6 3.5M9 17.5l.6 3.5h4.8l.6-3.5" />
      <path d="M12 9.5V12l1.6 1" />
    </>
  ),
  // Een zandloper, zodat de timer niet meer op het Logboek lijkt.
  // Een video bekijken: een afspeelknop in een rond vlak.
  video: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.4 8.9l4.6 3.1-4.6 3.1z" />
    </>
  ),
  // Een bel: meldingen.
  bel: (
    <>
      <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  // Een wekker: de exacte wekker voor het einde van de rust.
  wekker: (
    <>
      <circle cx="12" cy="13" r="7" />
      <path d="M12 9.5V13l2.5 1.5" />
      <path d="M4 6.5L6.5 4M20 6.5L17.5 4" />
    </>
  ),
  timer: (
    <>
      <path d="M7 3h10M7 21h10" />
      <path d="M8 3v2.5c0 1.4.7 2.6 1.9 3.4L12 10.5l2.1-1.6C15.3 8.1 16 6.9 16 5.5V3" />
      <path d="M8 21v-2.5c0-1.4.7-2.6 1.9-3.4L12 13.5l2.1 1.6c1.2.8 1.9 2 1.9 3.4V21" />
    </>
  ),
  rekken: (
    <>
      <circle cx="12" cy="4.5" r="1.6" />
      <path d="M12 7v7M7 9.5l5 1.5 5-1.5M9 21l3-7 3 7" />
    </>
  ),
  // Een klein lichaam met één gemarkeerde plek (de knie): het knopje voor rekken en
  // klachten op Vandaag.
  lichaam: (
    <>
      <circle cx="12" cy="4" r="2" />
      <path d="M8.4 8.6h7.2M12 8.6v6M12 14.6l-3.2 6.4M12 14.6l3.2 6.4M8.4 8.6L6.9 14.6M15.6 8.6l1.5 6" />
      <circle cx="13.8" cy="18" r="2.1" fill="currentColor" stroke="none" />
    </>
  ),
  // Een poppetje dat met gekruiste benen rustig uitrust: de rustdag in de weekstrook.
  ontspannen: (
    <>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 8v5" />
      <path d="M12 9.4c-1.6.4-3 1.4-4 3.4M12 9.4c1.6.4 3 1.4 4 3.4" />
      <path d="M3.6 19.2c.6-2.8 3-4.2 5.6-4.2H15c2.6 0 5 1.4 5.6 4.2" />
      <path d="M7.4 15.4c1.4 1.6 3 2.2 4.6 2.2s3.2-.6 4.6-2.2" />
    </>
  ),
  // Een driehoek met een uitroepteken: let op (een reden om naar een fysio te gaan).
  letOp: (
    <>
      <path d="M12 3.5l9 15.5H3z" />
      <path d="M12 10v4" />
      <path d="M12 16.8v.4" />
    </>
  ),
  // Een pijltje naar rechts, voor een regel die naar een ander scherm gaat.
  verder: <path d="M9.5 6l6 6-6 6" />,
  // Terug naar het vorige scherm, en het teken in een InfoButton.
  terug: <path d="M14.5 6l-6 6 6 6" />,
  info: (
    <>
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.1" />
    </>
  ),
  // Een pijltje schuin omhoog uit een vak, voor een link die buiten ASCEND opent.
  buiten: <path d="M10 6H7a1.5 1.5 0 0 0-1.5 1.5v9.5A1.5 1.5 0 0 0 7 18.5h9.5A1.5 1.5 0 0 0 18 17v-3M13.5 5.5h5v5M18.5 5.5l-7 7" />,
  // Een vlag (een doel of mijlpaal) en een pijltje omlaag (een uitklapbaar stuk).
  vlag: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4.5h11.5l-2.5 4 2.5 4H6" />
    </>
  ),
  omlaag: <path d="M6 9.5l6 6 6-6" />,
  // Een korte pijl omhoog: Forge zette een set zwaarder (I-398).
  omhoog: <path d="M12 18.5V6.5M7 11.5l5-5 5 5" />,
  // Een gebogen pijl terug: Ongedaan maken.
  ongedaan: <path d="M8.5 5.5L4 10l4.5 4.5M4 10h10a5 5 0 0 1 0 10h-3" />,
  // Bij een stapper en een eigen waarde.
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  min: <path d="M5.5 12h13" />,
  // Een rondje met een min: een set weghalen (vegen in Forge).
  minrond: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12h7" />
    </>
  ),
  sluiten: <path d="M7 7l10 10M17 7L7 17" />,
  // Het workoutscherm van Forge (components/forge/).
  vinkje: <path d="M5.5 12.5l4.2 4L18.5 7.5" />,
  meer: (
    <>
      <circle cx="6" cy="12" r="0.9" />
      <circle cx="12" cy="12" r="0.9" />
      <circle cx="18" cy="12" r="0.9" />
    </>
  ),
  // Het invoerpaneel van Forge: toetsenbord verbergen, de stang, wissen, volgende veld, een schijf.
  toetsenbordweg: (
    <>
      <rect x="3.5" y="4" width="17" height="9.5" rx="2" />
      <path d="M7.5 7.8h.01M11 7.8h.01M14.5 7.8h.01M17 7.8h.01M8 10.8h8" />
      <path d="M9.5 17l2.5 2.5 2.5-2.5" />
    </>
  ),
  stang: <path d="M2.5 12h19M6 7.5v9M9 5.5v13M15 5.5v13M18 7.5v9" />,
  wissen: (
    <>
      <path d="M9 6.5h9.5A1.5 1.5 0 0 1 20 8v8a1.5 1.5 0 0 1-1.5 1.5H9L3.5 12z" />
      <path d="M12.5 9.5l4 5M16.5 9.5l-4 5" />
    </>
  ),
  // Een potlood: iets zelf aangepast (het verloop van een training).
  potlood: (
    <>
      <path d="M4.5 19.5l.9-4L16 4.9a1.8 1.8 0 0 1 2.6 0l.5.5a1.8 1.8 0 0 1 0 2.6L8.5 18.6z" />
      <path d="M14.2 6.7l3.1 3.1" />
    </>
  ),
  pijlrechts: <path d="M4.5 12h15M13.5 6.5l5.5 5.5-5.5 5.5" />,
  schijf: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  // Het verloop van een training (een tijdlijn met drie momenten) en het teken van zonder spotter (een schild).
  verloop: (
    <>
      <path d="M6.5 4.5v15" />
      <circle cx="6.5" cy="6.5" r="1.4" />
      <circle cx="6.5" cy="12" r="1.4" />
      <circle cx="6.5" cy="17.5" r="1.4" />
      <path d="M11 6.5h8M11 12h6M11 17.5h8" />
    </>
  ),
  schild: <path d="M12 3.5l7 2.5v5.5c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6z" />,
  ruilen: <path d="M5 8.5h13M14.5 5l3.5 3.5L14.5 12M19 15.5H6M9.5 12L6 15.5 9.5 19" />,
  notitie: <path d="M9 3.5h6M10 3.5v5.5l-3 3.5h10l-3-3.5V3.5M12 12.5V20.5" />,
  // Het teken bij een training met een hartslag die afwijkt (Wat speelde er): een hartslaglijn.
  hartslag: <path d="M2.5 12.5h4l2.2-5 3.6 10 2.6-7 1.6 2H21.5" />,
  // Alles in beeld op de kaart bij Route voorstellen: een lus binnen vier hoeken (geen volledig scherm).
  inbeeld: <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 7.5l4.5 4.5-4.5 4.5-4.5-4.5Z" />,
  // Het weer van de dag (vandaag/DayWeatherStrip.tsx).
  weerZon: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </>
  ),
  weerHalf: (
    <>
      <path d="M9 4.5v1.2M3.8 9.8H5M5.2 6l.9.9M12.8 6l-.9.9" />
      <path d="M6.4 12.3A3.6 3.6 0 1 1 12.4 8.6" />
      <path d="M8 19.5h9.5a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 8 19.5z" />
    </>
  ),
  weerBewolkt: <path d="M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.8A3.1 3.1 0 0 0 7 18.5z" />,
  weerRegen: (
    <>
      <path d="M7 14.5h10.5a3.8 3.8 0 0 0 .4-7.6 5.8 5.8 0 0 0-11.2 1.7A3 3 0 0 0 7 14.5z" />
      <path d="M8.5 17.5l-1 2.5M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5" />
    </>
  ),
  weerSneeuw: (
    <>
      <path d="M7 14.5h10.5a3.8 3.8 0 0 0 .4-7.6 5.8 5.8 0 0 0-11.2 1.7A3 3 0 0 0 7 14.5z" />
      <path d="M8 18.5h.01M12 20h.01M16 18.5h.01" strokeWidth="2.4" />
    </>
  ),
  weerOnweer: (
    <>
      <path d="M7 14.5h10.5a3.8 3.8 0 0 0 .4-7.6 5.8 5.8 0 0 0-11.2 1.7A3 3 0 0 0 7 14.5z" />
      <path d="M12.5 14.5l-2 3.5h3l-2 3.5" />
    </>
  ),
  weerMist: <path d="M4 9h16M6 13h12M4 17h16" />,
  weerVorst: <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 2 2-2M10 19.5l2-2 2 2" />,
  weerDruppel: <path d="M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z" />,
  // Zonder kaart bij Route voorstellen: een gevouwen kaart met een streep erdoor (status, geen waarschuwing).
  zonderKaart: <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.5v13M15 6.5v13M3 3l18 18" />,
  // Groter op de kaart bij Route voorstellen: twee pijlen naar de hoeken (de kaart op volle hoogte).
  groter: <path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5" />,
  // De greep om een doel te slepen: zes punten.
  greep: (
    <g fill="currentColor" stroke="none">
      <circle cx="9" cy="6.5" r="1.5" /><circle cx="15" cy="6.5" r="1.5" />
      <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="17.5" r="1.5" /><circle cx="15" cy="17.5" r="1.5" />
    </g>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 22,
  label,
  className,
  strokeWidth = 1.6,
}: {
  name: IconName;
  size?: number;
  /** Alleen invullen als het icoon zonder woord staat. */
  label?: string;
  className?: string;
  /** Alleen voor een klein teken in een badge, waar 1,6 te dun wordt. */
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      {PATHS[name]}
    </svg>
  );
}
