// How to do the calf raises on a machine for the legs: the tips and Lees verder of the exercise.

export const nl = {
  legPress: {
    short: [
      'Voorvoeten onderaan het plateau, duw door je tenen.',
      'Zak diep met je hielen, houd je knieën vrijwel gestrekt.',
      'Stuiteren? Pauzeer onderaan en neem minder gewicht.',
    ] as [string, string, string],
    setup: 'Zit met je rug en hoofd tegen de leuning. Zet alleen je voorvoeten op het plateau, op heupbreedte, met je hielen over de rand. Ontgrendel de veiligheid.',
    movement: 'Duw het plateau weg door je enkels te strekken, op je tenen. Zak daarna gecontroleerd met je hielen tot je kuiten rekken. Je knieën blijven vrijwel gestrekt en buigen niet mee.',
    tempo: 'Eén tel omhoog, twee tellen omlaag. Pauzeer onderaan kort.',
    mistakes: [
      { fault: 'Je stuitert in plaats van te zakken.', fix: 'Pauzeer onderaan kort en neem minder gewicht.' },
      { fault: 'Je knieën buigen en strekken mee.', fix: 'Houd ze vrijwel gestrekt en beweeg alleen met je enkels.' },
    ],
  },
  plates: {
    short: [
      'Voorvoeten op de rand, kom hoog op je tenen, zak diep.',
      'Je knieën blijven gestrekt, alleen je enkels bewegen.',
      'Kijk eerst waar de veiligheid zit en hoe hij vastklikt.',
    ] as [string, string, string],
    setup: 'Hang de schijven op en ga in het toestel staan, bijvoorbeeld de hack squat. Zet je voorvoeten op de rand van het plateau, met je hielen erover. Strek je benen en ontgrendel de veiligheid.',
    movement: 'Duw je op tot je zo hoog mogelijk op je tenen staat en houd even vast. Zak langzaam tot je een rek in je kuiten voelt. Je knieën blijven gestrekt.',
    tempo: 'Eén tel omhoog, even stil, twee tellen omlaag. Adem rustig door.',
    mistakes: [
      { fault: 'Je knieën buigen en strekken mee.', fix: 'Houd ze gestrekt en haal er schijven af.' },
      { fault: 'Je stuitert onderaan.', fix: 'Pauzeer een tel in de rek.' },
    ],
  },
  platesCues: [
    'Doen: schouders onder de kussens, voorvoeten op de rand, kom hoog op je tenen en zak diep.',
    'Let op: je knieën blijven gestrekt, het plateau of de slede beweegt alleen door je enkels.',
    'Vaak fout: de veiligheid pas zoeken als je kuiten al moe zijn.',
  ],
};

export type CalfGuidesText = typeof nl;
