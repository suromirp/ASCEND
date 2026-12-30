// The page with every switch of a card, a question or a proposal, by the place where you meet it.

export const nl = {
  // Beside Kracht, when your week has no strength day.
  notInWeek: 'Niet in je week',
  groups: {
    week: 'Mijn week',
    goal: 'Mijn doel',
    body: 'Lijf en horloge',
    app: 'De app',
    guides: 'Gidsen en kennis',
    advanced: 'Fijn afstellen',
    noBackup: 'Geen back-up',
  },
  newWay: {
    title: 'Nieuwe route als je eraf bent',
    note: 'Raak je tijdens het lopen van je route, dan zoekt de app vanzelf een nieuwe. Het advies is aan.',
    lead: 'Raak je tijdens het lopen van je route, dan zoekt de app vanzelf een nieuwe die verderop weer op je route komt. Het advies is aan.',
    points: [
      { head: 'Aan', text: 'je plek van dat moment gaat naar de routeplanner, zonder je naam. Je oude route blijft daarna twee minuten één tik ver weg.' },
      { head: 'Uit', text: 'je plek blijft op je telefoon. Een pijl wijst naar het dichtstbijzijnde stuk dat nog voor je ligt.' },
      { head: 'Zonder netwerk', text: 'komt er geen nieuwe route en wijst de pijl de weg.' },
    ],
  },
  runGround: {
    title: 'Ondergrond van je loop',
    note: 'Na een loop met route kijkt ASCEND op de kaart van OpenFreeMap hoeveel verhard en onverhard was, zodat lopen op de weg apart staan van heuvels en trail. De kaart hoort alleen welke vakken nodig zijn, nooit die van je begin en einde. Je route wordt niet bewaard.',
    lead: 'Zo staan lopen op de weg apart van heuvels en trail, en is je tempo bij zone 2 eerlijk.',
    points: [
      { head: 'Aan', text: 'na een loop met route zie je hoeveel verhard en onverhard was. Dit werkt nadat je ja zei op de vraag of ASCEND routes mag zoeken.' },
      { head: 'Wat er weggaat', text: 'de kaart van OpenFreeMap hoort welke vakken van ongeveer 1,5 km nodig zijn, nooit die van je begin en einde. Je route wordt niet bewaard.' },
      { head: 'Uit', text: 'de kaart wordt niet gevraagd. Bij een loop buiten vertel je zelf waar je liep.' },
    ],
  },
  askGround: {
    title: 'Vragen waar je liep',
    note: 'Is van een loop de ondergrond niet bekend, dan krijg je de vraag of het weg, gemengd of trail was. Uit: geen vraag, en die loop telt niet mee in je tempo bij zone 2.',
    lead: 'Is van een loop de ondergrond niet bekend, dan vertel je met één tik waar je liep.',
    points: [
      { head: 'Waar', text: 'bij je tempo bij zone 2 op Je stand en bij de loop in het Logboek. Daar verander je je antwoord ook weer.' },
      { head: 'Uit', text: 'geen vraag. Zo een loop telt niet mee in je tempo bij zone 2.' },
    ],
  },
  openingSound: { head: 'Bij het openen', text: 'in de Android-app klinkt één keer per dag zacht een hoorn bij het logo. Staat je telefoon op stil of niet storen, of speelt er muziek, dan hoor je niets.' },
  aboveMissionPlan: { head: 'Boven als er plek is', text: 'een voorstel over je hele plan dat op je Akkoord wacht, als één regel.' },
  darkAfterSunset: 'Donker na zonsondergang',
  darkFrom: (from: string) => `Donker ${from}`,
  languageIncomplete: 'Nog niet af: een deel van de app blijft in het Nederlands',
  shown: {
    title: 'Laat zien en vraagt',
    line: 'Kaarten, vragen en voorstellen',
    allOn: 'Alles aan',
    off: (n: number) => `${n} uit`,
    offTitle: 'Staat uit',
    places: {
      today: 'Vandaag',
      week: 'Week',
      training: 'Bij je training',
      after: 'Na je training',
      forge: 'Forge',
      ascend: 'Ascend en Je stand',
    },
  },
};

export type SettingsText = typeof nl;
