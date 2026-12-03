// Maakt de nagemaakte standen voor de tekstkaart (docs/app-kaart/README.md) en laat elk één planningsronde
// draaien op de vaste klok van de kaart, zodat een start daarna niets meer bijwerkt.
//   node scripts/app-kaart/maak-standen.mjs            maakt alle standen opnieuw
//   node scripts/app-kaart/maak-standen.mjs horloge    maakt alleen die stand (kracht, horloge, vakantie, zonder-doel, zonder-kracht, zonder-kracht-geen-blok, ziek, ziek-eerder, vaardigheid, algemeen, twee-toestellen, voorstel, aangepast, volle-week, voorstel-wacht, rustweek, heuvel, herstel, concept, zonder-sportschool, belangrijk-advies, afsluiten)
// Alles is nagemaakt: de basis is state-kracht.json, de rest zijn kleine wijzigingen met verzonnen getallen.
//
// Waarom "settle": bij de eerste start na het laden van een stand vindt de planningsronde nog iets te
// repareren (de trainingsvoorschriften staan er niet in, want ze zijn afgeleid), schrijft ze en toont
// "Weekplanning bijgewerkt". Dat lag over screenshots heen en liet de kaart soms wisselen. Na één ronde op
// de vaste klok slaan we de stand opnieuw op; een volgende start vindt dan niets meer.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KIT = join(ROOT, '.claude', 'skills', 'lookout', 'kit');
const EXPLICIET = process.env.KAART_PORT !== undefined;
const PORT = EXPLICIET ? Number(process.env.KAART_PORT) : await vrijePoort();
process.env.LOOKOUT_PORT = String(PORT);
process.env.LOOKOUT_SHOTS ??= join(ROOT, 'shots');
const { open, BASE } = await import('../../.claude/skills/lookout/kit/lib.mjs');

export const KLOK = '2026-10-31T08:00:00+01:00';
const VANDAAG = '2026-10-31';

// --- hulpjes om de opgeslagen vorm van Playwright te lezen en te schrijven ----------------------------

const winkel = (state, naam) => state.origins[0].indexedDB[0].stores.find((s) => s.name === naam);
// Playwright bewaart een veld met undefined als valueEncoded; de datum lezen we er dan uit.
const veld = (rec, naam) => {
  if (rec.value) return rec.value[naam];
  const o = rec.valueEncoded?.o?.find((x) => x.k === naam);
  return o ? o.v : undefined;
};
const meta = (state, sleutel) => winkel(state, 'meta').records.find((r) => r.key === sleutel);
const verwijderPlanning = (state, welke) => {
  const w = winkel(state, 'plannedSessions');
  w.records = w.records.filter((r) => !welke(veld(r, 'scheduledDate')));
};
const dagen = (van, n) => new Date(Date.parse(`${van}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// --- de standen -------------------------------------------------------------------------------------

// Een rustige, nagemaakte reeks van 28 ochtenden (vandaag erbij): rusthartslag rond 52, HRV rond 62,
// slaap rond 7 uur. Vandaag iets korter en met een lagere HRV, zodat de ochtendkaart iets te zeggen heeft.
function metHorloge(state) {
  const rust = [52, 51, 53, 52, 50, 52, 53, 51, 52, 54, 52, 51, 50, 52, 53, 52, 51, 52, 55, 53, 52, 51, 52, 53, 52, 54, 53, 55];
  const hrv = [63, 65, 62, 64, 66, 63, 61, 64, 65, 62, 63, 66, 67, 64, 62, 63, 65, 64, 60, 62, 64, 65, 63, 62, 64, 61, 60, 56];
  const slaap = [440, 425, 450, 430, 445, 420, 435, 440, 415, 430, 450, 445, 425, 440, 430, 420, 445, 435, 410, 430, 440, 450, 435, 425, 430, 415, 420, 395];
  const score = [82, 78, 85, 80, 84, 77, 81, 83, 75, 79, 86, 84, 78, 82, 80, 76, 84, 81, 72, 79, 83, 86, 81, 77, 80, 74, 76, 68];
  const w = winkel(state, 'recoveryMetrics');
  w.records = rust.map((r, i) => {
    const date = dagen(VANDAAG, i - 27);
    return { value: { id: `intervals.icu:${date}`, date, restingHeartRate: r, hrv: hrv[i], sleepScore: score[i], sleepMinutes: slaap[i], source: 'garmin' } };
  });
  // Een run met detail: 6 km in 39 minuten, kilometer voor kilometer, zoals de horlogegegevens het geven.
  const log = winkel(state, 'sessionLogs').records.find((r) => r.value?.id === 'fake_2').value;
  const secs = [392, 388, 390, 386, 391, 393];
  const hr = [141, 146, 148, 150, 152, 155];
  const kms = secs.map((sec, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec, paceSecKm: sec, hrAvg: hr[i], hrMax: hr[i] + 6, cadence: 168 + (i % 3), gainM: 3 + (i % 2) * 4, lossM: 4 - (i % 2) * 2 }));
  const n = 31;
  const distM = [], timeSec = [], paceSecKm = [], hrLijn = [], altitudeM = [];
  for (let i = 0; i < n; i++) {
    const d = (6000 * i) / (n - 1);
    distM.push(Math.round(d));
    timeSec.push(Math.round((2340 * i) / (n - 1)));
    paceSecKm.push(386 + ((i * 7) % 9));
    hrLijn.push(140 + Math.round((15 * i) / (n - 1)));
    altitudeM.push(12 + Math.round(6 * Math.sin(i / 4)));
  }
  log.runDetail = { version: 1, wholeKm: 6, wholeMinutes: 39, builtAt: '2026-10-23T09:00:00.000Z', totalM: 6000, movingSec: 2340, pauseSec: 0, kms, line: { n, distM, timeSec, paceSecKm, hr: hrLijn, altitudeM } };
}

// Een vakantie zonder training in de komende twee weken (9 tot en met 13 november). De trainingen op die
// dagen zijn er al af, zoals ze na Akkoord op het voorstel zouden zijn.
function metVakantie(state) {
  const s = meta(state, 'settings').value;
  s.leavePeriods = [{ id: 'leave_kaart_1', kind: 'no_training', startDate: '2026-11-09', endDate: '2026-11-13' }];
  verwijderPlanning(state, (d) => d >= '2026-11-09' && d <= '2026-11-13');
}

// Geen doel, een richting: Fit blijven. Het blad met de golven (I-157) is al eens getoond, zodat de schermen van
// deze stand de schermen zelf laten zien en niet het blad erboven.
function zonderDoel(state) {
  winkel(state, 'trainingGoals').records = [];
  const s = meta(state, 'settings').value;
  s.direction = 'maintain';
  s.firstSheet = { 'nogoal-waves': { shownOn: VANDAAG, snoozes: 0 } };
}

// Zonder doel, de richting Rustig aan, en krachttraining uit (besluit 2026-11-14-keuzes-avond.md, punt 3). Rustig aan
// ligt onder de richtlijn, dus de richtlijnzin staat er. Voor de invariant Kracht uit: geen kracht in het budget.
function zonderKracht(state) {
  zonderDoel(state);
  const s = meta(state, 'settings').value;
  s.direction = 'easy';
  s.strengthTraining = false;
}

// Als zonder-kracht, maar zonder krachtblok: dan staat de rij Krachtblok niet op Ascend (strengthBlockRowLine).
function zonderKrachtGeenBlok(state) {
  zonderKracht(state);
  winkel(state, 'strengthProgramStrategies').records = [];
}

// Ziek gemeld sinds vandaag, verkouden boven de nek. De trainingen van vandaag en morgen zijn eraf.
function ziek(state) {
  const s = meta(state, 'settings').value;
  s.illnessEpisodes = [{ id: 'ill_kaart_1', kind: 'above_neck', startDate: VANDAAG }];
  verwijderPlanning(state, (d) => d >= VANDAAG && d <= '2026-11-01');
}

// Ziek sinds twee dagen (donderdag 29 oktober), met een training vóór de melding (Benen A op woensdag 28, gemist) en
// één binnen de ziekte (de testloop op donderdag 29, vervallen). Voor de invariant Vervallen tegen gemist
// (scripts/app-kaart/invarianten.mjs): die vraagt een stand met dagen vóór de meldingsdag.
function ziekEerder(state) {
  const s = meta(state, 'settings').value;
  s.illnessEpisodes = [{ id: 'ill_kaart_2', kind: 'below_neck', startDate: '2026-10-29' }];
}

// Eén vaardigheid (F4e): Pull-Up op de ladder Optrekken, met de eerste twee stappen gehaald.
function metVaardigheid(state) {
  const goal = { id: 'skill_kaart_1', name: 'Pull-Up', ladderId: 'pull-up', targetStep: 4, createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-20T08:00:00.000Z' };
  const rij = (step, exerciseId, clearedDate) => ({ id: `skillstep_kaart_${step}`, goalId: goal.id, ladderId: 'pull-up', step, exerciseId, clearedDate });
  const w = winkel(state, 'meta');
  w.records = w.records.filter((r) => r.key !== 'skillGoals');
  w.records.push({ key: 'skillGoals', value: { goals: [goal], progress: [rij(1, 'dead-hang', '2026-10-14'), rij(2, 'scapular-pull-up', '2026-10-24')] } });
}

// Algemeen sterk met eigen gewicht: één doel dat vijf ladders volgt, gestart op 20 oktober. Bij de start stond de
// push-up op stap 3; één nagemaakt log van 28 oktober zet hem op stap 4 (toets gehaald) en de pull-up op stap 4.
function metAlgemeen(state) {
  const goal = {
    id: 'skill_kaart_algemeen', name: 'Algemeen sterk met eigen gewicht', ladderId: 'algemeen', targetStep: 1,
    createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-20T08:00:00.000Z',
    general: { ladderIds: ['push-up', 'pull-up', 'dip', 'pistol', 'l-sit'], startDate: '2026-10-20', baseline: { 'push-up': 3, 'pull-up': 0, dip: 0, pistol: 0, 'l-sit': 0 } },
  };
  const w = winkel(state, 'meta');
  w.records = w.records.filter((r) => r.key !== 'skillGoals');
  w.records.push({ key: 'skillGoals', value: { goals: [goal], progress: [] } });
  const sets = (reps) => [1, 2, 3].map(() => ({ reps, rir: 2 }));
  const logs = winkel(state, 'sessionLogs');
  const voorbeeld = logs.records.find((r) => r.value?.strengthData);
  logs.records.push({
    ...voorbeeld,
    ...(voorbeeld && 'key' in voorbeeld ? { key: 'fake_algemeen_1' } : {}),
    value: {
      id: 'fake_algemeen_1', templateId: voorbeeld?.value?.templateId ?? 'tpl_upper_a', type: 'strength', completedDate: '2026-10-28', completedAt: '2026-10-28T18:00:00Z',
      variant: 'full', durationMinutes: 40, source: 'manual',
      strengthData: [{ exerciseId: 'push-up', exerciseName: 'Push-Up', sets: sets(8) }, { exerciseId: 'pull-up', exerciseName: 'Pull-Up', sets: sets(5) }],
    },
  });
}

// Twee toestellen uit één familie (I-241): twee nagemaakte logs, een borstpers aan een toestel en dumbbell-bankdrukken,
// zodat onder de geschiedenis van een van beide "Ook op een ander toestel" staat. Verzonnen getallen.
function metTweeToestellen(state) {
  const logs = winkel(state, 'sessionLogs');
  const voorbeeld = logs.records.find((r) => r.value?.strengthData);
  const sets = (kg, reps) => [1, 2, 3].map(() => ({ weightKg: kg, reps, rir: 2 }));
  const maak = (id, datum, exerciseId, exerciseName, kg) => ({
    ...voorbeeld,
    ...(voorbeeld && 'key' in voorbeeld ? { key: id } : {}),
    value: {
      id, templateId: voorbeeld?.value?.templateId ?? 'tpl_upper_a', type: 'strength', completedDate: datum, completedAt: `${datum}T18:00:00Z`,
      variant: 'full', durationMinutes: 40, source: 'manual',
      strengthData: [{ exerciseId, exerciseName, sets: sets(kg, 8) }],
    },
  });
  logs.records.push(maak('fake_toestel_1', '2026-10-20', 'machine-chest-press', 'Machine Chest Press', 40), maak('fake_toestel_2', '2026-10-27', 'dumbbell-bench-press', 'Dumbbell Bench Press', 32));
}

// Een voorstel voor spieren voor de berg in de weekterugblik (docs/beslissingen/2026-11-12-je-week-tot-nu.md):
// naast de wedstrijd een tweede, verzonnen doel, een huttentocht, en het programma vier weken eerder gestart
// (28 september), zodat de laatste weken meetellen. In die weken staat alleen bovenlichaam en lopen, dus het
// voorstel komt vanzelf uit engine/mountainMuscles.ts; niets ervan wordt geforceerd.
function metVoorstel(state) {
  const doelen = winkel(state, 'trainingGoals');
  const basis = doelen.records[0];
  doelen.records.push({
    ...basis,
    ...(basis && 'key' in basis ? { key: 'goal_kaart_tocht' } : {}),
    value: {
      id: 'goal_kaart_tocht', name: 'Huttentocht', requirements: [], status: 'active', kind: 'trek_hut', targetDate: '2027-07-10',
      createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-20T08:00:00.000Z',
    },
  });
  for (const r of winkel(state, 'programs').records) if (r.value) r.value.startDate = '2026-09-28';
}

// Een meerdaagse tocht als hoofddoel, van voor de soorten: de migratie zette hem op hutten (geen tentnacht in het
// etappeplan) zonder eigen keuze. Start 15 maart 2027, dus op de klok van de kaart (31 oktober) zijn de vroege taken
// van de Reisplanner al voorbij: Nu regelen, en de vraag "Je tocht staat op hutten. Klopt dat?" (backlogpunt G).
function metTocht(state) {
  const doelen = winkel(state, 'trainingGoals');
  const basis = doelen.records[0];
  doelen.records = [{
    ...basis,
    ...(basis && 'key' in basis ? { key: 'goal_kaart_trek' } : {}),
    value: {
      id: 'goal_kaart_trek', name: 'Lange tocht', status: 'active', targetDate: '2027-03-15', kind: 'trek_hut', priority: 'top', execution: 'stages',
      details: { shelter: 'hut', homeDaysInRow: 2, distanceKm: 600 },
      requirements: [{ id: 'req_kaart_trek', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 600, unit: 'km' }, discipline: 'hiking' }],
      createdAt: '2026-05-01T08:00:00.000Z', updatedAt: '2026-05-01T08:00:00.000Z',
    },
  }];
  // De ladder maakt hem het hoofddoel (engine/mainGoal.ts): de eerste drie treden van de Ascent Ladder.
  const treden = [
    ['40 min rustig: hardlopen of stevig wandelen', { kind: 'duration', activityType: ['cardio', 'hiking'], minMinutes: 40 }],
    ['60 min bergconditie volhouden', { kind: 'duration', activityType: 'hiking', minMinutes: 60 }],
    ['15 km wandeling', { kind: 'distance', minKm: 15 }],
  ];
  winkel(state, 'goalMilestones').records = treden.map(([title, requirement], i) => ({
    value: { id: `ms_kaart_trek_${i + 1}`, goalId: 'goal_kaart_trek', order: i + 1, title, requirement },
  }));
}

// Aangepast door ASCEND (docs/beslissingen/2026-11-12-week-minimaal.md): twee nagemaakte, aangenomen voorstellen in
// deze week. Een voorstel van de weekcontrole zette de Lange duurloop van zaterdag naar zondag (na een snel Akkoord, dus het blad zegt alleen de datum); een voorstel na een gemiste
// training maakte Benen A lichter, na jouw Akkoord. De rijen dragen het slot van hun voorstel, zoals na Akkoord.
function metAanpassingen(state) {
  const rijen = winkel(state, 'plannedSessions').records;
  const rij = (id) => rijen.find((r) => r.value?.id === id).value;
  const weg = { id: 'planchange_kaart_weg', trigger: 'plan_check', issue: 'Twee zware dagen achter elkaar', alternatives: [], consequences: '', explanation: '',
    createdAt: '2026-10-29T19:00:00.000Z', resolvedAt: '2026-10-29T19:00:02.000Z', resolution: 'accepted',
    changes: [{ plannedSessionId: 'planned_mvsb9yots96v8v5', action: 'move', fromDate: '2026-10-31', toDate: '2026-11-01', reason: 'Zo zit er een dag tussen je testloop en je lange duurloop.' }] };
  const licht = { id: 'planchange_kaart_licht', trigger: 'session_skipped', issue: 'Benen A lichter', alternatives: [], consequences: '', explanation: '',
    createdAt: '2026-10-29T07:00:00.000Z', resolvedAt: '2026-10-29T07:02:00.000Z', resolution: 'accepted',
    changes: [{ plannedSessionId: 'planned_mvsb9yotvrxtjp6', action: 'reduce', reason: 'Je sliep twee nachten kort; een lichtere krachttraining past beter.' }] };
  winkel(state, 'planChangeProposals').records.push({ value: weg }, { value: licht });
  Object.assign(rij('planned_mvsb9yots96v8v5'), { status: 'moved', movedFromDate: '2026-10-31', lock: { by: 'proposal', proposalId: weg.id, at: weg.resolvedAt } });
  Object.assign(rij('planned_mvsb9yotvrxtjp6'), { lock: { by: 'proposal', proposalId: licht.id, at: licht.resolvedAt } });
}

// Week minimaal (docs/beslissingen/2026-11-12-week-minimaal.md): drie standen voor Week op de vaste klok (zaterdag 31
// oktober). Alles nagemaakt; de rijen die erbij komen dragen jouw slot, zoals na zelf neerzetten.
const eigen = (id, templateId, date, order) => ({ value: { id, templateId, scheduledDate: date, weekStartDate: '2026-10-26', status: 'planned', order, lock: { by: 'user', at: '2026-10-30T18:00:00.000Z' } } });

// Let op met de volle week: de testloop van donderdag viel weg en zaterdag en zondag staan er elk twee trainingen.
function metVolleWeek(state) {
  winkel(state, 'plannedSessions').records.push(
    eigen('planned_kaart_vol_1', 'tpl_easy_run', VANDAAG, 7), eigen('planned_kaart_vol_2', 'tpl_upper_a', VANDAAG, 8),
    eigen('planned_kaart_vol_3', 'tpl_easy_run', '2026-11-01', 9),
  );
}

// Een voorstel dat wacht naast Let op: zondag staat een herstelwandeling die jij erbij zette en vandaag niets meer
// (REST-PULL, de rustdag naar vandaag), en zondag ook een testloop naast de lange duurloop (TEST-DAY in Let op).
function metWachtendVoorstel(state) {
  winkel(state, 'plannedSessions').records.push(
    eigen('planned_kaart_wacht_1', 'tpl_herstel', '2026-11-01', 7), eigen('planned_kaart_wacht_2', 'tpl_test_run', '2026-11-01', 8),
  );
}

// Een rustweek: het programma begon drie weken eerder, zodat deze week de vierde van de basisfase is.
function metRustweek(state) {
  for (const r of winkel(state, 'programs').records) if (r.value) r.value.startDate = '2026-10-05';
}

// Heuvelintervallen vandaag (docs/beslissingen/2026-11-12-briefing-per-manier.md): de Lange duurloop van zaterdag is
// hier een heuveltraining, zodat de Briefing per manier (heuvel, loopband op helling, StairMaster) op de kaart staat.
function metHeuvel(state) {
  const rij = winkel(state, 'plannedSessions').records.find((r) => r.value?.id === 'planned_mvsb9yots96v8v5').value;
  rij.templateId = 'tpl_hill_intervals';
}

// Alleen herstel in een maand: een losse Herstelwandeling van 56 minuten op zondag 1 november, verder niets in die
// maand. De logboekkop noemt dan het herstel met de minuten en zegt nooit "niets" (engine/logbookMonth.ts).
function metHerstel(state) {
  winkel(state, 'sessionLogs').records.push({ value: { id: 'fake_herstel', templateId: 'tpl_herstel', type: 'recovery', completedDate: '2026-11-01', completedAt: '2026-11-01T10:00:00Z', variant: 'full', durationMinutes: 56, source: 'manual', outdoorData: { durationMinutes: 56, distanceKm: 4.8, source: 'manual' } } });
}

// Een training die bleef liggen (besluit 2026-11-15-concept-loopt-nog.md): Benen A van woensdag 28 oktober is in Forge
// begonnen en ligt als concept, drie werksets afgevinkt, laatste handeling die avond. De planner noemt hem "loopt nog",
// niet gemist. Het concept staat in localStorage (utils/forgeSessionStore.ts), net als in de app.
function metConcept(state) {
  const id = 'planned_mvsb9yotvrxtjp6';
  const key = `ascend.afvinkconcept.${id}:forge`;
  const start = Date.parse('2026-10-28T19:30:00+01:00');
  const rij = (rid, kind, done) => ({ id: rid, kind, done, weightKg: 60, reps: 8 });
  const concept = {
    v: 1, savedAt: start + 25 * 60_000, startedAt: start, lastActionAt: start + 25 * 60_000, pauses: [], column: 'target',
    exercises: [{ slot: 'kaart_a', rows: [rij('w1', 'warmup', true), rij('r1', 'work', true), rij('r2', 'work', true), rij('r3', 'work', true), rij('r4', 'work', false)] }],
    log: [],
  };
  const wijzer = { key, templateId: 'tpl_lower_a', name: 'Benen A', plannedSessionId: id, scheduledDate: '2026-10-28' };
  const ls = state.origins[0].localStorage;
  ls.push({ name: key, value: JSON.stringify(concept) }, { name: 'ascend.forge.sessie', value: JSON.stringify(wijzer) });
}

// Zonder sportschool van dinsdag 27 tot en met vrijdag 30 oktober (besluit 2026-11-15-week-telling-zonder-sportschool.md):
// een rustige duurloop op dinsdag die niet gedaan is (gemist), Benen A op woensdag (sportschool, vervallen), de testloop op
// donderdag (gemist) en Bovenlichaam B op vrijdag overgeslagen. Voor de invariant: het getal op "Je hebt n training
// gemist" is het aantal dagrijen die gemist zeggen. Bovenlichaam A van maandag deed je pas op dinsdag: de rij blijft op
// maandag en zegt "gedaan di 27" (I-43). Alles nagemaakt.
function zonderSportschool(state) {
  meta(state, 'settings').value.leavePeriods = [{ id: 'leave_kaart_gym', kind: 'no_gym', startDate: '2026-10-27', endDate: '2026-10-30' }];
  const overgeslagen = eigen('planned_kaart_gym_2', 'tpl_upper_b', '2026-10-30', 8);
  overgeslagen.value.status = 'skipped';
  winkel(state, 'plannedSessions').records.push(eigen('planned_kaart_gym_1', 'tpl_easy_run', '2026-10-27', 7), overgeslagen, eigen('planned_kaart_gym_3', 'tpl_upper_a', '2026-10-26', 9));
  winkel(state, 'sessionLogs').records.push({ value: { id: 'fake_kaart_gym_3', plannedSessionId: 'planned_kaart_gym_3', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-27', completedAt: '2026-10-27T18:30:00Z', variant: 'full', durationMinutes: 50, source: 'manual' } });
}

// Het blad Belangrijk advies (I-157, I-164): zonder doel, de golven zijn nog niet getoond. De settle mag het blad niet
// openen (dan staat het als getoond opgeslagen), dus de instelling staat tijdens de settle uit en gaat erna aan, met een
// schone onthouden-lijst; `NA` doet dat op de opgeslagen stand.
function belangrijkAdvies(state) {
  zonderDoel(state);
  const s = meta(state, 'settings').value;
  delete s.firstSheet;
  s.firstAdviceSheet = false;
}
const NA = {
  'belangrijk-advies': (state) => {
    const r = meta(state, 'settings');
    if (r.value) { delete r.value.firstSheet; delete r.value.firstAdviceSheet; return; }
    r.valueEncoded.o = r.valueEncoded.o.filter((x) => x.k !== 'firstSheet' && x.k !== 'firstAdviceSheet');
  },
};

// Doel afsluiten (docs/ontwerp/Doel afsluiten 2026-12-03.md): de 10 km van de basis was gisteren, vrijdag 30 oktober,
// en staat nog open. Een nagemaakt racelog van 49 minuten op 10,1 km, zodat het blad een tijd uit je log voorstelt.
function metAfsluiten(state) {
  for (const r of winkel(state, 'trainingGoals').records) if (r.value) r.value.targetDate = '2026-10-30';
  verwijderPlanning(state, (d) => d === '2026-10-30');
  winkel(state, 'sessionLogs').records.push({ value: { id: 'fake_kaart_race', templateId: 'tpl_race', type: 'cardio', completedDate: '2026-10-30', completedAt: '2026-10-30T10:52:00Z', variant: 'full', durationMinutes: 49, rpe: 8, source: 'manual', cardioData: { durationMinutes: 49, distanceKm: 10.1, source: 'manual' } } });
}

export const STANDEN = {
  kracht: () => {},
  horloge: metHorloge,
  vakantie: metVakantie,
  'zonder-doel': zonderDoel,
  'zonder-kracht': zonderKracht,
  'zonder-kracht-geen-blok': zonderKrachtGeenBlok,
  ziek,
  'ziek-eerder': ziekEerder,
  vaardigheid: metVaardigheid,
  algemeen: metAlgemeen,
  'twee-toestellen': metTweeToestellen,
  voorstel: metVoorstel,
  aangepast: metAanpassingen,
  'volle-week': metVolleWeek,
  'voorstel-wacht': metWachtendVoorstel,
  rustweek: metRustweek,
  heuvel: metHeuvel,
  herstel: metHerstel,
  tocht: metTocht,
  concept: metConcept,
  'zonder-sportschool': zonderSportschool,
  'belangrijk-advies': belangrijkAdvies,
  afsluiten: metAfsluiten,
};

// --- één planningsronde op de vaste klok -------------------------------------------------------------

async function settle(bestand) {
  const o = await open(390, { timezoneId: 'Europe/Amsterdam', locale: 'nl-NL', serviceWorkers: 'block', stand: bestand });
  try {
    await o.page.clock.setFixedTime(new Date(KLOK));
    await o.page.goto(BASE + '#/');
    await o.page.waitForTimeout(10000);
    // Nog een keer langs Week, zodat ook een ronde die daar pas start klaar is.
    await o.page.goto(BASE + '#/week');
    await o.page.waitForTimeout(6000);
    return await o.ctx.storageState({ indexedDB: true });
  } finally { await o.browser.close(); }
}

// Een poort die het besturingssysteem vrij geeft.
function vrijePoort() {
  return new Promise((ok, fout) => {
    const s = net.createServer();
    s.on('error', fout);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
  });
}

function poortOpen(p) {
  return new Promise((ok) => { const c = net.connect(p, '127.0.0.1'); c.on('connect', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); });
}

async function dienstStart() {
  if (EXPLICIET && (await poortOpen(PORT))) { console.log(`LET OP: KAART_PORT=${PORT}: de draaiende server wordt gebruikt zonder te bouwen.`); return () => {}; }
  const dist = mkdtempSync(join(tmpdir(), 'standen-dist-'));
  console.log('Bouwen...');
  execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore' });
  const pv = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
  for (let i = 0; i < 60 && !(await poortOpen(PORT)); i++) await new Promise((r) => setTimeout(r, 500));
  return () => { try { process.kill(-pv.pid); } catch { pv.kill(); } rmSync(dist, { recursive: true, force: true }); };
}

const gekozen = process.argv.slice(2);
const namen = gekozen.length ? gekozen : Object.keys(STANDEN);
const stop = await dienstStart();
try {
  // De basis blijft de stand zoals hij nu is; een tweede keer draaien verandert dus niets meer.
  const basis = JSON.parse(readFileSync(join(KIT, 'state-kracht.json'), 'utf8'));
  for (const naam of namen) {
    if (!STANDEN[naam]) { console.error(`Onbekende stand ${naam}. Kies uit: ${Object.keys(STANDEN).join(', ')}`); process.exit(3); }
    const state = JSON.parse(JSON.stringify(basis));
    STANDEN[naam](state);
    const pad = join(KIT, `state-${naam}.json`);
    // De stand hoort bij localhost:4697; lib.mjs zet hem om naar de poort die draait.
    const tijdelijk = join(process.env.LOOKOUT_SHOTS, `maak-${naam}.json`);
    writeFileSync(tijdelijk, JSON.stringify(state));
    const klaar = await settle(tijdelijk);
    NA[naam]?.(klaar);
    // De route waar de app laatst was hoort niet bij de stand: terug naar Vandaag, zoals in de basis.
    for (const l of klaar.origins[0].localStorage) if (l.name === 'ascend.lastRoute') l.value = JSON.stringify({ path: '/', at: 1793203889192 });
    writeFileSync(pad, JSON.stringify(klaar).replaceAll(`localhost:${PORT}`, 'localhost:4697'));
    console.log(`${naam}: opgeslagen in ${pad}`);
  }
} finally { stop(); }
