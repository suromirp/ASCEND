// The one strength training of a week with three runs (`tpl_full_body`): legs first, then one push and one pull. Also the
// way back to two strength trainings after the race (engine/running/thirdRun.ts).

export const nl = {
  name: 'Full body',
  focus: 'Benen • Borst • Rug',
  notes: 'Je enige krachttraining van de week. Eerst je benen, dan duwen en trekken. Weinig tijd? Dan zijn de eerste vier oefeningen genoeg.',
  otherRow: 'Of een andere roeibeweging.',
  style: 'hele lichaam',
  purpose: 'Je kracht op peil houden terwijl je meer loopt: benen eerst, daarna borst en rug.',
  stop: { pain: 'je knie of rug scherp pijn doet', form: 'je techniek wegzakt bij de laatste herhalingen' },
  summary: 'Eén keer kracht voor je hele lichaam: squat, hinge, duwen en trekken.',
  builds: { legs: 'Sterke benen en pezen vangen de klappen van het lopen op.', upper: 'Eén keer per week is genoeg om je borst en rug een paar maanden op peil te houden.' },
  guide: {
    subtitle: 'Kracht · hele lichaam',
    goal: 'Je kracht houden in de maanden voor een wedstrijd. Groeien doe je hier minder van dan van twee keer per week.',
    orderHead: 'Volgorde',
    order: 'De squat en de hinge komen eerst, als je nog fris bent. Daarna duwen en trekken.',
    checkHead: 'Controlepunt',
    check: 'Zijn je benen bij je stevige loop nog zwaar, doe dan een set minder voor je benen en houd het gewicht.',
    gear: ['normale gymuitrusting', 'een fles water', 'geschikt schoeisel'],
  },
  // After the race, for a week with this training and three runs.
  back: {
    offer: {
      title: 'Weer twee keer kracht per week',
      brief: 'Je wedstrijd is geweest of staat er niet meer. Een loopje kan weer een krachttraining worden.',
      effect: 'Je doet twee keer kracht, voor je benen en je bovenlichaam, en loopt twee keer. Het blijven vier trainingen. Met Liever niet blijft je plan zoals het is.',
      why: 'Eén keer kracht per week houdt je kracht een paar maanden op peil. Om weer sterker te worden heb je meer nodig.',
    },
    from: (upper: string, weekday: string, week: string) => `Vanaf de week van ${week} doe je op ${weekday} ${upper}.`,
    legs: (whole: string, legs: string) => `${whole} wordt weer ${legs}.`,
    run: (weekday: string) => `Je derde loopje, op ${weekday}, vervalt.`,
    same: (weeks: number) => (weeks === 1 ? 'Eén week blijft zoals hij is.' : `${weeks} weken blijven zoals ze zijn.`),
    reason: 'Weer twee keer kracht per week.',
  },
};

export type WholeBodyText = typeof nl;
