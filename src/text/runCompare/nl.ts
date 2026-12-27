const NUMBER: Record<number, string> = { 1: 'één', 2: 'twee', 3: 'drie', 4: 'vier', 5: 'vijf', 6: 'zes' };
const word = (n: number) => NUMBER[n] ?? String(n);

// `count`: for how many of the earlier ones it holds.
const of = (trainings: string, count: number) => `bij ${word(count)} van je eerdere ${trainings}`;
const flatPiece = (minutes: number, after: number, within?: number) => `${within ? `tussen minuut ${after} en ${within}` : `na de eerste ${after} minuten`} geen vlak stuk van ${minutes} minuten in gelijk tempo`;

/**
 * Why a run or hike is not compared with the earlier ones. `own` is about this training, `earlier` about the ones
 * before it: a sentence never says of today what was true of an earlier run. Each is a clause after a colon.
 */
export const nl = {
  /** Goes into the sentences below. */
  runs: 'lopen',
  run: 'loop',
  hikes: 'tochten',
  hike: 'tocht',
  note: (trainings: string, why: string) => `Niet te vergelijken met je laatste ${trainings}: ${why}.`,
  /** A long run with nothing to compare: what it was. The note with the reason follows. */
  longFacts: (km: string, time: string, pace: string, heartRate: number | undefined) =>
    `Je liep ${km} km in ${time} zonder stilstaan, gemiddeld ${pace} per km${heartRate === undefined ? '' : `, hartslag gemiddeld ${heartRate}`}.`,
  warmer: (degrees: number) => `het was ${degrees} graden warmer`,
  colder: (degrees: number) => `het was ${degrees} graden kouder`,
  noneYet: (trainings: string) => `er zijn nog geen vergelijkbare ${trainings}`,
  onlyOne: (training: string, needed: number) => `er is pas één vergelijkbare ${training} en er zijn er ${word(needed)} nodig`,
  tooFew: (trainings: string, found: number, needed: number) => `er zijn pas ${word(found)} vergelijkbare ${trainings} en er zijn er ${word(needed)} nodig`,
  heartRateSource: 'je hartslag kwam niet altijd van dezelfde bron',
  otherWeather: 'het weer verschilde te veel',
  own: {
    windy: 'het woei veel',
    rainy: 'het regende veel',
    legs: {
      legDay: 'je had in de twee dagen ervoor een zware beendag',
      descent: 'je liep in de twee dagen ervoor veel bergaf',
      pain: 'je had pijn in je benen',
      index: 'je benen waren niet uitgerust',
    },
    treadmill: 'een loopband heeft zijn eigen cijfers',
    noDetail: 'de details van deze training ontbreken',
    otherKind: 'dit was een andere soort training',
    flatPiece: (minutes: number, after: number, within?: number) => `er was ${flatPiece(minutes, after, within)}`,
    noHeartRate: 'er is te weinig hartslag van onderweg bewaard',
    hilly: 'de route was te heuvelachtig',
    outsideZone: 'je hartslag lag buiten zone 2',
    noStretch: 'er was geen klim of daling om mee te vergelijken',
    altitudeDisagrees: 'de hoogtemeting wijkt te veel af van die van je horloge',
    noDynamics: 'je horloge gaf geen loopvorm',
    paceChanged: 'je tempo veranderde te veel',
    tooShort: 'de loop was te kort',
  },
  earlier: {
    legs: {
      legDay: (trainings: string, count: number) => `${of(trainings, count)} had je vlak ervoor een zware beendag`,
      descent: (trainings: string, count: number) => `${of(trainings, count)} liep je vlak ervoor veel bergaf`,
      pain: (trainings: string, count: number) => `${of(trainings, count)} had je pijn in je benen`,
      index: (trainings: string, count: number) => `${of(trainings, count)} waren je benen niet uitgerust`,
    },
    treadmill: (trainings: string, count: number) => `${of(trainings, count)} liep je op een loopband`,
    noDetail: (trainings: string, count: number) => `${of(trainings, count)} ontbreken de details`,
    otherKind: (trainings: string, count: number) => `${of(trainings, count)} was het een andere soort training`,
    flatPiece: (trainings: string, count: number, minutes: number, after: number, within?: number) => `${of(trainings, count)} was er ${flatPiece(minutes, after, within)}`,
    noHeartRate: (trainings: string, count: number) => `${of(trainings, count)} is te weinig hartslag van onderweg bewaard`,
    hilly: (trainings: string, count: number) => `${of(trainings, count)} was de route te heuvelachtig`,
    outsideZone: (trainings: string, count: number) => `${of(trainings, count)} lag je hartslag buiten zone 2`,
    noStretch: (trainings: string, count: number) => `${of(trainings, count)} was er geen klim of daling om mee te vergelijken`,
    altitudeDisagrees: (trainings: string, count: number) => `${of(trainings, count)} wijkt de hoogtemeting te veel af van die van je horloge`,
    noDynamics: (trainings: string, count: number) => `${of(trainings, count)} gaf je horloge geen loopvorm`,
    paceChanged: (trainings: string, count: number) => `${of(trainings, count)} veranderde je tempo te veel`,
    tooShort: (trainings: string, count: number) => `${of(trainings, count)} duurde de loop te kort`,
    outdoor: (trainings: string, count: number) => `${of(trainings, count)} liep je buiten`,
    noMatch: (trainings: string, count: number) => `${of(trainings, count)} was de helling of het rugzakgewicht anders`,
    otherDistance: (trainings: string, count: number) => `${of(trainings, count)} was de afstand of de klim anders`,
    otherHeartRate: (trainings: string, count: number) => `${of(trainings, count)} was je hartslag duidelijk hoger of lager`,
  },
};
