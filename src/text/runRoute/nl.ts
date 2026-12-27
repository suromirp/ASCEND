// The time of a loop for a run, in the route sheet and the Briefing.

export const nl = {
  time: (hours: number, minutes: number) => (hours === 0 ? `${minutes} minuten` : minutes === 0 ? `${hours} uur` : `${hours} uur ${minutes}`),
  // The amber line starts with `loopTime`, and routeSheet.ts#loopLines recognises it by that start.
  loopTime: 'Deze route duurt ongeveer',
  shorter: (loop: string, asked: string) => `Deze route duurt ongeveer ${loop}, korter dan je training van ${asked}.`,
  longer: (loop: string, asked: string) => `Deze route duurt ongeveer ${loop}, langer dan je training van ${asked}.`,
  shorterThanAsked: (loop: string) => `Deze route duurt ongeveer ${loop}, korter dan je vroeg.`,
  longerThanAsked: (loop: string) => `Deze route duurt ongeveer ${loop}, langer dan je vroeg.`,
  easyAround: (asked: string) => `De rest van je ${asked} loop je rustig, vooraf en achteraf.`,
  markShorter: (minutes: number) => `${minutes} min korter`,
  markLonger: (minutes: number) => `${minutes} min langer`,
  about: (time: string) => `ongeveer ${time}`,
  noLoop: (size: string) => `Hier ligt geen rondje van ${size}.`,
  // After asking a direction; `other` is "Een andere kant op".
  noGoodLoop: {
    north: 'Naar het noorden ligt geen goede lus. De lus blijft zoals hij was.',
    east: 'Naar het oosten ligt geen goede lus. De lus blijft zoals hij was.',
    south: 'Naar het zuiden ligt geen goede lus. De lus blijft zoals hij was.',
    west: 'Naar het westen ligt geen goede lus. De lus blijft zoals hij was.',
    other: 'Aan een andere kant ligt geen goede lus. De lus blijft zoals hij was.',
  },
  // On the map, beside the line of another loop: only what differs from yours.
  climbDifference: (metres: string) => `${metres} m klimmen`,
  chosenLine: 'groen',
  otherLine: 'blauwgrijs',
  sameSize: 'Even lang',
  chooseLoop: (name: string, difference: string) => `Kies ${name}: ${difference}`,
  searchedFor: (time: string) => `gezocht op ${time}`,
  asks: (time: string, size: string) => `${time}, ongeveer ${size}`,
  // How far the minutes of a run bring you, in the Briefing.
  nearToFar: (near: number, far: number) => `${near} tot ${far}`,
  distance: (km: string, pace: string) => `Dat is ongeveer ${km} km${pace}.`,
  distanceWithClimb: (metres: number, km: string, pace: string) => `Met ${metres} m klimmen is dat ongeveer ${km} km${pace}.`,
  paceOfLastRun: ', op het tempo van je laatste rustige loop',
  paceOfLastRuns: ', op het tempo van je laatste rustige lopen',
};

export type RunRouteText = typeof nl;
