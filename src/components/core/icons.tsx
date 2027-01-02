import type { ReactNode } from 'react';

// Line icons on a grid of 24 by 24, 1.6 px thick, in the colour of the text around them (currentColor). An icon
// beside a word is decoration (aria-hidden); an icon on its own gets a `label` and is then read aloud.

const PATHS = {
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
  tandwiel: (
    <>
      <path d="M10.39 4.78L10.95 2.46H13.05L13.61 4.78L15.97 5.75L18 4.51L19.49 6L18.25 8.03L19.22 10.39L21.54 10.95V13.05L19.22 13.61L18.25 15.97L19.49 18L18 19.49L15.97 18.25L13.61 19.22L13.05 21.54H10.95L10.39 19.22L8.03 18.25L6 19.49L4.51 18L5.75 15.97L4.78 13.61L2.46 13.05V10.95L4.78 10.39L5.75 8.03L4.51 6L6 4.51L8.03 5.75Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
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
  // A fixed appointment that the planning does not move.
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
  video: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.4 8.9l4.6 3.1-4.6 3.1z" />
    </>
  ),
  bel: (
    <>
      <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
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
  // The button for stretching and complaints.
  lichaam: (
    <>
      <circle cx="12" cy="4" r="2" />
      <path d="M8.4 8.6h7.2M12 8.6v6M12 14.6l-3.2 6.4M12 14.6l3.2 6.4M8.4 8.6L6.9 14.6M15.6 8.6l1.5 6" />
      <circle cx="13.8" cy="18" r="2.1" fill="currentColor" stroke="none" />
    </>
  ),
  // The rest day in the week strip.
  ontspannen: (
    <>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 8v5" />
      <path d="M12 9.4c-1.6.4-3 1.4-4 3.4M12 9.4c1.6.4 3 1.4 4 3.4" />
      <path d="M3.6 19.2c.6-2.8 3-4.2 5.6-4.2H15c2.6 0 5 1.4 5.6 4.2" />
      <path d="M7.4 15.4c1.4 1.6 3 2.2 4.6 2.2s3.2-.6 4.6-2.2" />
    </>
  ),
  // "Let op", such as a reason to see a physiotherapist.
  letOp: (
    <>
      <path d="M12 3.5l9 15.5H3z" />
      <path d="M12 10v4" />
      <path d="M12 16.8v.4" />
    </>
  ),
  // For a line that goes to another screen.
  verder: <path d="M9.5 6l6 6-6 6" />,
  // `info` is the sign inside an InfoButton.
  terug: <path d="M14.5 6l-6 6 6 6" />,
  info: (
    <>
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.1" />
    </>
  ),
  // With its own circle, before a note.
  infoRond: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.1" />
    </>
  ),
  // A link that opens outside ASCEND.
  buiten: <path d="M10 6H7a1.5 1.5 0 0 0-1.5 1.5v9.5A1.5 1.5 0 0 0 7 18.5h9.5A1.5 1.5 0 0 0 18 17v-3M13.5 5.5h5v5M18.5 5.5l-7 7" />,
  vlag: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4.5h11.5l-2.5 4 2.5 4H6" />
    </>
  ),
  omlaag: <path d="M6 9.5l6 6 6-6" />,
  // Forge made a set heavier.
  omhoog: <path d="M12 18.5V6.5M7 11.5l5-5 5 5" />,
  // A result that went down; `omlaag` is the chevron that opens something.
  gedaald: <path d="M12 5.5v12M7 12.5l5 5 5-5" />,
  heuvel: <path d="M3 18.500h18M4.500 18.500c4 0 4.500-10.500 8-10.500s4 10.500 7 10.500M9.500 5.500l3-2.500 3 2.500" />,
  // "Ongedaan maken".
  ongedaan: <path d="M8.5 5.5L4 10l4.5 4.5M4 10h10a5 5 0 0 1 0 10h-3" />,
  // For a stepper and an own value.
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  min: <path d="M5.5 12h13" />,
  // Removes a set.
  minrond: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12h7" />
    </>
  ),
  sluiten: <path d="M7 7l10 10M17 7L7 17" />,
  vinkje: <path d="M5.5 12.5l4.2 4L18.5 7.5" />,
  meer: (
    <>
      <circle cx="6" cy="12" r="0.9" />
      <circle cx="12" cy="12" r="0.9" />
      <circle cx="18" cy="12" r="0.9" />
    </>
  ),
  toetsenbordweg: (
    <>
      <rect x="3.5" y="4" width="17" height="9.5" rx="2" />
      <path d="M7.5 7.8h.01M11 7.8h.01M14.5 7.8h.01M17 7.8h.01M8 10.8h8" />
      <path d="M9.5 17l2.5 2.5 2.5-2.5" />
    </>
  ),
  stang: <path d="M2.5 12h19M6 7.5v9M9 5.5v13M15 5.5v13M18 7.5v9" />,
  archief: (
    <>
      <rect x="3.5" y="5" width="17" height="4.5" rx="1.2" />
      <path d="M5 9.5v8A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5v-8M10 13h4" />
    </>
  ),
  wissen: (
    <>
      <path d="M9 6.5h9.5A1.5 1.5 0 0 1 20 8v8a1.5 1.5 0 0 1-1.5 1.5H9L3.5 12z" />
      <path d="M12.5 9.5l4 5M16.5 9.5l-4 5" />
    </>
  ),
  // Something the user changed.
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
  lijnen: <path d="M3.5 9l4.5-3.5 4 4 4-3.5 4.5 3M3.5 17l4.5 1.5 4-3 4 2 4.5-2" />,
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
  koppel: <path d="M10.5 13.5a3.8 3.8 0 0 0 5.4 0l2.9-2.9a3.8 3.8 0 0 0-5.4-5.4l-1.2 1.2M13.5 10.5a3.8 3.8 0 0 0-5.4 0l-2.9 2.9a3.8 3.8 0 0 0 5.4 5.4l1.2-1.2" />,
  ruilen: <path d="M5 8.5h13M14.5 5l3.5 3.5L14.5 12M19 15.5H6M9.5 12L6 15.5 9.5 19" />,
  // The start screen of a route: where you are, what the app advises, and how you get to a place.
  huis: <path d="M4.5 11.5 12 5l7.5 6.5M6.5 10v8.5h11V10" />,
  ster: <path d="M12 4.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 10l5.2-.7Z" />,
  // A briefcase, for the place where you work.
  werk: <path d="M4.5 8.5h15v10h-15ZM9 8.5V6h6v2.5M4.5 13h15" />,
  // Keep for later: a bookmark.
  bewaar: <path d="M7 4.5h10v15l-5-3.5-5 3.5Z" />,
  auto: (
    <>
      <path d="M4.5 16.5v-3.2l1.8-4.6a1.5 1.5 0 0 1 1.4-1h8.6a1.5 1.5 0 0 1 1.4 1l1.8 4.6v3.2M4.5 13.3h15" />
      <circle cx="7.8" cy="16.5" r="1.5" />
      <circle cx="16.2" cy="16.5" r="1.5" />
    </>
  ),
  notitie: <path d="M9 3.5h6M10 3.5v5.5l-3 3.5h10l-3-3.5V3.5M12 12.5V20.5" />,
  // For a training with a heart rate that stands out.
  praten: <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7L7.5 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z" />,
  hartslag: <path d="M2.5 12.5h4l2.2-5 3.6 10 2.6-7 1.6 2H21.5" />,
  // Shows the whole route on the map; it is not a full screen.
  inbeeld: <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 7.5l4.5 4.5-4.5 4.5-4.5-4.5Z" />,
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
  weerWind: <path d="M3 9.5h10.5a2.75 2.75 0 1 0-2.6-3.6M3 13.5h15a2.75 2.75 0 1 1-2.6 3.6M3 17.5h7" />,
  weerMaan: <path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z" />,
  weerMist: <path d="M4 9h16M6 13h12M4 17h16" />,
  weerVorst: <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 2 2-2M10 19.5l2-2 2 2" />,
  weerDruppel: <path d="M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z" />,
  // A route without a map: a status and not a warning.
  zonderKaart: <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.5v13M15 6.5v13M3 3l18 18" />,
  // Keep on this phone, for without internet.
  ophalen: <path d="M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3zM12 7.5V14M9.7 11.8 12 14l2.3-2.2" />,
  // The map at full height.
  groter: <path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5" />,
  eten: <path d="M5 6c.5 7.5 5 12.5 13.5 13 .9 0 1.3-1 .7-1.7C14 15 10.5 11.5 9 5.3 8.7 4 5 4.5 5 6zM9 5.3 8.5 3.5" />,
  bidon: <path d="M10 3h4v3h-4zM9 6h6l1 3.5V19a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9.5zM8 13h8" />,
  // A light to take along in the dark.
  lampje: <path d="M9.5 18.5h5M10.5 21h3M12 3.5a5.8 5.8 0 0 0-3.4 10.5c.6.5.9 1.1.9 1.8h5c0-.7.3-1.3.9-1.8A5.8 5.8 0 0 0 12 3.5z" />,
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
  /** Only for an icon without a word. */
  label?: string;
  className?: string;
  /** Only for a small sign in a badge, where 1.6 becomes too thin. */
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
