# Design and tokens

The look of ASCEND: colours, type, buttons, icons, voice and motion, and the tokens that carry them. Behaviour is in `docs/architecture/controls-and-motion.md`.

## Character

- The app feels like a good map and a good watch: fresh and sporty on dark navy, premium and mobile first.
- The background is deep navy (`--color-bg`), with a light sky band and green mountains at the top of every tab. The app
  is dark only (`color-scheme: dark`); the sky is one light surface, not a light theme.
- Visual first, above all while you train: a line, a bar, a map or a mark before a sentence. Longer text only where it adds
  something the picture does not say, and never overdone (decision `2026-12-23-visual-first.md`).
- Mountain, map and adventure are the influences. The Stoic influence stays subtle.
- It never looks like an RPG or a generic bodybuilding app. There is no bronze and no gold.

## Colour

- One mint accent per screen: the one filled button (`PrimaryButton`) or the one card with the mint glow. Ordinary buttons
  are outlined in mint (`SecondaryButton`). A chosen option and progress (ring, check marks, meters) are mint too.
- Ice blue (`--color-status`) is only status: where you are, today in the week. Amber (`--color-warning`) means watch out.
  The leg day is sage. Everything else is navy: cards, hairlines, dimmed ink.
- Every tab has its own colour (`--color-tab-*`): Vandaag mint, Week ice, Stand lilac, Ascend alpenglow, Logboek light green.
  `src/App.tsx` sets `data-tab`; `Eyebrow` and the tab bar read `--color-page`, on the sky its dark variant. Outside the
  tabs it is mint.
- Contour lines (`topo-texture`, `.topo-mission`) are mint at very low opacity. Only the mission card has them, one per
  screen, and they are never a page background (`ascend-admin/docs/decisions/2026-11-29-rule-3-two-card-styles.md`).
  Seven screens still break this rule through the `texture` option of `Card`: RunDetailScreen, Etappes, Knowledge,
  PackList, SoloOnTrail, Journey and TrainingSpots. Do not add another one.

## The sky

`components/core/SkyBand.tsx` is at the top of every tab: a gradient from `--color-sky-top` to `--color-sky-bottom`, with two
rows of mountains that run into the navy. On it are the header (`AppMark` left, the gear right), the eyebrow, the title and
the first card. `variant="low"` is the lower band of Week. There is no sky halfway a page.

Everything on the sky is dark on light through the class `.on-light`, which switches the ordinary tokens; a `Card` on it
becomes the light card by itself. The setting "Lucht bovenaan" gives a dark sky (`data-sky` on `<html>`,
`engine/settings/skySettings.ts`). A component that uses only the tokens and `.on-light` follows it by itself.

## Type

- Marcellus (`font-display`) is only for words: page titles, names of trainings, a verdict such as "Fris".
- All numbers are in Inter with a fixed digit width (`font-sans tabular-nums`). A number inside a sentence in Marcellus goes
  in `Num`. One very large number of 40 px or more may be in Marcellus, but preferably not.
- The scale is 12 (labels, eyebrows, tab bar), 14 (second line), 16 (body), 20 (card title) and 28 (page title). Numbers are
  semibold at 20, 28, 40 or 56, with the unit in 14 dimmed (`Stat`).
- Nothing is smaller than 12 px, also not in a chart.

## Buttons, eyebrows and tap targets

- Buttons are in sentence case with normal letter spacing, without `uppercase` or `tracking-wide`. Capitals are only for the
  small headings of `Eyebrow`, which makes them itself; do not style one by hand where `Eyebrow` fits.
- Tap targets are at least 44 by 44 px. `PrimaryButton` and `SecondaryButton` do this themselves; a small icon gets an
  invisible extension, as in `InfoButton` and `Toggle`.
- The same choice has the same name everywhere: "Liever niet" (decline a proposal), "Niet nu" (postpone), "Annuleren"
  (abort), "Begrepen" (take note), and "Beter", "Normaal", "Slechter".

## Layout

- A single column (`max-w-md`) with the tab bar at the bottom.
- Spacing is on a 4 px grid: page edge 16, between cards 12, inside a card 16.
- Cards are rounded 16 with a subtle border, buttons 12, pills round. The main button is 52 high, other buttons 44.

## Icons and logo

- Icons come from two sets of our own, without a library. Controls use the line set in `components/core/icons.tsx`: a 1.6 px
  line, round ends, the colour of the text around it.
- Sports, rest and body are small illustrations in `components/core/pictograms.tsx`: three tints of the sport colour, the full
  shape carrying the silhouette. Strength without weights has its own picture instead of the dumbbell; the choice is made by
  `engine/history/sportKind.ts#isBodyweightTemplate` and `engine/history/sportKind.ts#isBodyweightLog`.
- Do not use loose characters such as a check mark or arrow where an icon fits.
- The logo is a light ring, a ridge with three peaks that ends on the ring, a mountain, a winding path and a mint dot. The app
  icon is in `public/`, the small sign is `AppMark` (ring and ridge only). The opening screen is `AscendSplashLogo` and
  `AscendAnimatedLogo`, with only the tokens `--color-logo-*`. It builds up from glow to word and then moves quietly while
  it is in view; Rustig draws it briefly, Uit shows the end state at once.
- The opening screen sounds only in the Android app (`src/utils/openingSound.ts`): once a day, together with the logo, soft,
  the last chord as the path reaches the summit. Never at a tap, never late, never in a browser, and silent when the phone
  is silent, on do not disturb, in a call or already playing something. In Rustig and Uit the logo is done sooner and the
  sound ends over Vandaag, because Beweging is about what moves. The setting Geluid turns it off. Source and licence of the
  recording: `public/sounds/opening/SOURCE.md`. A new sound is made from recorded instruments, not computed tones.

## Voice

The voice is Gids: a mountain guide who walks beside you. Whole, ordinary sentences about what the person does, in words
you would say out loud. Read a text aloud; if a guide would not say it that way, rewrite it.
- First ask whether the sentence can go: a picture, a number in its place or nothing.
- The person is the subject, never the app's bookkeeping ("staat gepland", "telt", "werkt door"). Never "ik".
- A whole sentence or a bare label, nothing in between: no telegram, no semicolon, no "Label: fragment".
- At most two sentences per card on the screen; the reason behind the info button (at most about 40 words).
- A proposal says what changes. A warning is never tucked away and keeps its exact meaning. Humour is light and rare.
- English is written as English, never translated word by word.
- In legends, done is solid and planned is dotted.

The rules with right and wrong examples are in `ascend-admin/docs/decisions/2026-12-24-voice-gids.md`; the fixed words and the care
rules in `ascend-admin/docs/decisions/2026-11-09-voice-of-ascend.md`.

## Motion

Motion is subtle and short: 150 to 400 ms, ease-out, without a bounce, in CSS (`mx-*` in `src/index.css`) and small hooks
(`components/core/motion.ts`), without a library. An animation plays only when an element appears, never on every render.
The few allowed loops are listed in `components/core/loops.scan.test.ts`.

The setting "Beweging" (Normaal, Rustig, Uit; `engine/settings/motionSettings.ts`) is `data-motion` on `<html>`, and
`prefers-reduced-motion: reduce` always counts as Uit. A new animation stands in its end state in both.

## Tokens

Tokens are defined once in `src/index.css` under `@theme` and used through Tailwind (`bg-[var(--color-card)]`) or an inline
`style`. A component never holds a hex or rgba value; new work extends the tokens.

- Backgrounds: `--color-bg`, `--color-charcoal`, `--color-surface`, `--color-card`, `--color-raised`, `--color-card-border`,
  `--color-shadow`, and `--color-control-border` for buttons, fields and switches.
- Text: `--color-ink` and `--color-ink-dim`.
- Action: `--color-action` (line and text), `--color-action-fill` (the main button), `--color-on-action` (text on it),
  `--color-action-muted` (a switch that is on, a chosen chip), `--color-action-soft`.
- Status and progress: `--color-status`, `--color-on-status`, `--color-progress`, `--color-track` (the empty track).
- Signal: `--color-success`, `--color-success-text`, `--color-warning`, `--color-danger` (fill), `--color-danger-text`.
- Calm tint: `--color-sage`, for "fresh" and for a phase or kind; it is not a status and not an action. Periods use
  `--color-period-tint` and `--color-period-edge`.
- Effort zones: `--color-effort-1` to `--color-effort-5`. The walk between two jogs: `--color-effort-walk`.
- Sports: `--color-sport-run`, `-strength`, `-walk`, `-stretch` and `-mountain`, also the order of `--color-chart-*`. A mountain
  trip is told apart from a walk by `engine/history/sportKind.ts#isMountainTrip`.
- Weight plates: `--color-plate-*`. A second route on the map: `--color-route-other`.
- The sky: `--color-sky-top`, `--color-sky-bottom`, `--color-light-card`, `--color-light-border`, `--color-light-control`,
  `--color-light-track`, `--color-on-light`, `--color-on-light-dim`, and an `-on-light` variant of action, status, warning,
  danger, the sports and the other route. The mountains are `--color-mountain-back` and `--color-mountain-front`.
- Tabs: `--color-tab-vandaag`, `-week`, `-stand`, `-ascend` and `-logboek`, each with a `-light` variant for the sky, and
  `--color-page` for the tab you are on.
- Type: `--font-display` and `--font-sans`.
- The names `--color-gold`, `--color-bronze`, `--color-bronze-dark`, `--color-on-gold`, `--color-alpine`, `--color-stone`,
  `--color-sky` and `--color-snow` are aliases of the palette above. Do not use them in new work.

## Shared parts

Reuse these instead of building a card or button again in a page:
- `components/core/ui.tsx`: `Card`, `LightCard`, `PrimaryButton`, `SecondaryButton`, `Toggle`, `InfoButton`, `Eyebrow`,
  `PageHeader`, `Chip`, `Segmented`, `Stepper`, `Stat`, `Num`, `StatusPill`, `Ring`, `Meter`, `ZoneBar`, `SheetGrip`;
- `components/core/TextButton.tsx`: `TextButton` and `TextLink`, a small action in mint or dimmed, 44 px high and without an
  underline. Only a source link outside the app is underlined;
- `components/core/SkyBand.tsx` for the sky;
- `components/core/stage/` for a full-screen proposal or story, see below.

### The stage

A full screen that shows a proposal or tells something in steps is always built the same way, so nothing looks placed by
chance. `Stage` is the low light sky with back, close, eyebrow, title and one `HeroCard`; below the ridge everything is in a
tile; `StageBar` with one or two buttons stays in view. The caller keeps the state and passes `closing` and `requestClose` of
`useSheetClose`. While an answer is being saved it gives `busy` to `Stage` and also a `canClose` to `useSheetClose`, because
the back button of the phone goes past `busy`. A sheet opened from a stage needs a layer of `z-[60]` or higher.
`screen` names the current screen: another one starts at its top and takes the focus to its title.
- Four kinds of tile: `HeroCard` (one per screen, on the sky), `DataTile` or `ValueTile` (one heading or label with one
  chart, group of controls or value), `ListTile` (rows) and `NoteTile` (a caveat or a consequence). Two halves side by side in
  `HalfTiles`, never three; never a card in a card; never loose text on the navy.
- Rows: `FactRow`, `SwitchRow`, `OpenRow` and `StepperRow`, with `RowValue` at the end of a fact.
- `ChoicePills` for one choice out of a few. `advised` marks the advice; without a choice nothing is filled in.
- `LineChart` for one line over the weeks, inside a `DataTile`. A week without a value is `null` and stays a hole. `goal` is the
  day itself: a dotted last piece with an open dot. `label` says in words what the line shows, missing weeks included.
- Type sizes are 12, 14, 16, 20, 28, 40 and 56 px and nothing else; 56 only for the hero number. A digit is Inter, also
  inside a title. The unit of a number is on its baseline.
- Mint is for the buttons, the chosen pill, a switch and a check. A chart takes the colour of its sport, amber only a result
  that went down or a warning. Chart labels are HTML of 12 or 14 px, never text in an SVG that scales.
- A second line breaks evenly, so write non-breaking spaces inside an exercise name, a date and a number with its unit.
- Down is the icon `gedaald`; `omlaag` is the chevron that opens something.
