// "Waarom staat dit hier?" on a training: first what it is for, then why it stands on this day.

export const nl = {
  purpose: {
    walkJog: 'Met korte stukken joggen wennen je pezen en spieren stap voor stap aan het lopen.',
    walk: 'Een wandeling houdt je in beweging zonder je week zwaarder te maken.',
    rest: 'Rust geeft je lichaam tijd om te herstellen van je trainingen.',
    legs: 'Hiermee maak je je benen sterker.',
    upper: 'Hiermee maak je je borst, rug, schouders en armen sterker.',
    wholeBody: 'Hiermee maak je je hele lichaam sterker.',
    race: 'Dit is je wedstrijd, op de dag die je zelf koos.',
    test: 'Met deze test zie je hoe snel je nu bent.',
    longRun: 'Met je lange loop leer je langer volhouden.',
    hills: 'Heuvels maken je benen sterker en verbeteren je conditie.',
    fastRun: 'Met de snelle stukken leer je een hoger tempo volhouden.',
    easyRun: 'Rustig lopen bouwt je uithouding op zonder je benen veel te vermoeien.',
    hike: 'Met lange wandelingen wen je aan uren op de been.',
    stairs: 'Met trappen afdalen wennen je bovenbenen aan het dalen in de bergen.',
    uphill: 'Bergop wandelen traint je hart en je benen zonder de klappen van het lopen.',
    bike: 'Fietsen traint je hart en longen en spaart je benen de klappen van het lopen.',
  },
  usualDay: (weekday: string) => `De vaste dag voor deze training is ${weekday}.`,
  otherDay: (usual: string, now: string) => `De vaste dag is ${usual}, maar deze keer staat hij op ${now}.`,
  planDay: (weekday: string) => `In je plan staat deze training op ${weekday}.`,
  movable: 'Past een andere dag beter, dan kun je hem verplaatsen.',
  movedFrom: (day: string) => `Eerst stond hij op ${day}, maar je plan is daarna aangepast.`,
};

export type PlaceText = typeof nl;
