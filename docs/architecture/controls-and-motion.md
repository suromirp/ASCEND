# Controls and motion

How the back button, scrolling, the tab bar, the settings, haptics, transitions and the Android shell work.
The traps are in `docs/work-briefs/controls-and-motion.md`; colours and type are in `docs/architecture/design-and-tokens.md`.

## The back button

Every sheet, dialog and full-screen overlay goes through `utils/useSheetClose.ts`, or `utils/useBackToClose.ts` for a menu or
view that is not a sheet. That gives it one history step with the same address and a marker in the state. The back
button closes the top layer first, and closing the layer yourself takes the step away again. The address must therefore
stay as it is while a layer is open.

## Scrolling and resuming

The page scrolls in `<main id="app-scroll">`, not in the window. `useScrollRestoration` gives every history step its own
height: forward starts at the top, back restores it. State that must survive a visit to another page, such as the chosen
week, a search term or an open section, uses `usePageState` instead of `useState`.

The tab bar follows `tabBack` of `AppSettings` (`utils/tabNav.ts`). The app reopens where you were within
`resumeMinutes` (`utils/launchRoute.ts`).

## Tab bar and gear

The tabs are Vandaag, Week, Stand, Ascend and Logboek (`BottomNav` in `src/App.tsx`): opaque, labels in sentence case, the
active tab and the line above it in the colour of that tab. The settings are not a tab but the gear in the top right
(`components/settings/SettingsGear.tsx`). It is only the icon, without a circle or border, with a tap target of 44 by 44 px,
on every tab in exactly the same place, and it scrolls with the page.

What a page needs in the top right itself goes in `actions` of `SkyBand`: icons without a circle, directly left of the
gear, in the same size and colour. The body button of Vandaag is the one exception: it is mint, because the colour of the
gear belongs to the settings.

## Settings

`/more` is an overview with the state of things, five groups (`/more/:groep`: Mijn week, Mijn doel, Kracht,
Lijf en horloge, De app) and, in blocks of their own, the page Laat zien en vraagt (`/more/laat-zien`) and Gidsen en
kennis. Old group routes forward to the group that took over.

- Laat zien en vraagt has every on or off switch of a card, question or proposal, by the place where you meet it
  (`engine/settings/shownSettings.ts`), with what you turned off on top. The groups where switches moved away end with a
  row that goes to their section. Putting the page back to the advice leaves the switches that decide whether the weather
  is fetched.

- Every setting is one `SettingsRow` (`components/settings/SettingsList.tsx`): the title left, the value right, at most one
  line below with a fact or a source, never an explanation. A row is 52 or 68 px high and is the tap target as a whole.
- The explanation is behind the info button: one sentence and short points. It lives per group in
  `engine/settings/settingsDefs/help`, is assembled by `data/settingsHelp.ts`, and stays out of the start load.
- A choice opens a sheet, on or off is a switch in the row, and actions are in the sheet, never on the page. What ASCEND
  keeps up itself carries the label "auto". A switch that is on is muted mint, so the filled button stays the one accent.
- Value and line come from pure functions in `engine/settings/summary/`, so the row, the search result and the
  overview say the same.
- Facts load per source (`components/settings/settingsFactsParts.ts#settingsParts`, `utils/loadParts.ts`), each with its own
  limit of 2 to 4 seconds and a fallback. The first time, a waiting row says "Bezig"
  (`engine/settings/settingsPending.ts`). A new source gets a line in both.
- "Fijn afstellen" is a page of its own (`/more/:groep/geavanceerd`). The group shows one row with the titles under it, and a
  jump to an advanced row goes to that page by itself.

## Haptics

The tap is 15 ms (`haptics.ts#TAP_MS`). Only `tap` and `success` obey the setting "Trillen"; the signals of timers (`alarm`
and `pattern`) vibrate whatever "Trillen" says (Forge's rest signal has its own setting), because you are waiting for
them. Akkoord in `components/planning/ProposalSheet.tsx` and `components/week/RescheduleDialog.tsx` gives a tap.

## Transitions

Dragging: every sheet follows your finger down one to one (`utils/sheetDragDom.ts`, `components/core/sheetDrag.ts`). It does
so only when the content is at the top, and never on input, sliders or `data-no-sheet-drag`. Letting go closes through
`requestClose`, so the back button and `canClose` hold. Dragging is a gesture and has no setting.

The panel of the route start screen (`components/route/start/StartTray.tsx`) is no sheet but follows the finger the same
way: its height is the finger's (`engine/route/startTray.ts#heldHeight`), between the strip and open, and it shows the
content of the nearest of its three sizes on the way (`sizeAtHeight`, which holds the size shown until the finger is
clearly past the middle). Letting go rests it at that size, or one step on after a short drag (`releasedSize`), with a short
transition in Normaal only. A touch that moved less than `SWIPE_STEP_PX` is a tap, which steps a size as before.

Growing, only in Normaal: a row with `data-sheet-from` remembers where you tapped, and the sheet grows out of it as a
quiet surface (`components/planning/growPlan.ts`). Closing through `requestClose` shrinks it back; a sheet that the page
closes after an action does not.

Sliding: on Week a moved training slides to its day. `armFlip` measures the rows and
`components/core/useFlipList.ts#useFlipList` plays it in `components/week/WeekPlanner.tsx`, after a proposal sheet is gone and
from the place of the floating row after dragging. In Rustig the row only appears briefly; Uit does nothing. Only Week plays
this slide.

The notice at the bottom (`components/core/ChangeNotice.tsx`) folds after 6 seconds into a round button of 44 px and
disappears after 10 minutes. Those seconds count only when no layer is open. A change made while a sheet is open shows at
the top above that sheet for 6 seconds, so Ongedaan maken is in reach, and again at the bottom once the sheet closes.

## Loops

Three elements may move without end, listed with their reason in `components/core/loops.scan.test.ts`: the breath of the
mission card, the dot of a running training, and the opening screen while it is in view. Each stands still in Rustig, in
Uit and with reduced motion.

## The Android app

What the app does differently from the browser sits behind `integrations/deviceShell.ts` (vibration, keeping the screen on,
the back button, the status bar, turning down other audio, free rotation), `integrations/notifications.ts` and
`integrations/liveUpdate.ts`. No other code knows on which device it runs. The back button of the app uses the same history
as the browser (`engine/core/backPress.ts`, `components/core/DeviceShellHost.tsx`), so a new sheet needs nothing extra.

## The top edge

The app draws under the status bar. `components/core/useStatusBarTone.ts` looks at what lies there: `data-bar` on `<html>` says
whether that is the light sky or the page, and `deviceShell.ts` gives the clock and icons the other tone. A screen of its
own that scrolls to the top edge carries `data-bar-layer` and holds a `<StatusStrip />`, which covers what scrolls under
the bar; a screen with a sticky heading fills that space itself (`2026-12-24-status-bar-follows-the-page.md`).

## The bottom edge

In the Android app the gesture bar lies under the content. Everything fixed to the bottom counts on one variable,
`--edge-bottom` in `src/index.css`: the larger of the safe area of the browser and the one Capacitor sets, and 0 in an
ordinary browser. A sheet gets it as a border by itself through `.animate-sheet-in`, in the colour `--sheet-foot`, so
nothing scrolls under the navigation buttons (`2026-12-24-bottom-edge-and-keyboard.md`). While the keyboard is open
(`core/useKeyboardAttribute.ts`) what carries `above-keyboard` is hidden. Tab bar, notices, pills and button bars
use `var(--edge-bottom)`; `components/core/bottomEdge.scan.test.ts` finds the rest.
To try it in a browser: `document.documentElement.style.setProperty('--edge-bottom', '48px')`.
