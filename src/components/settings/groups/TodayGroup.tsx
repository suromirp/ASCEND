import { clearStartPlaceChoices } from '../../../storage/route/startPlaceChoice';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PLACES_ROUTE } from '../../../pages/settings/placesRoute';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES } from '../../../data/settingsChoices';
import { morningFromMinutes, resolveOverviews, type OverviewSettings } from '../../../engine/settings/overviewSettings';
import { resolveNavigation } from '../../../engine/settings/navigationSettings';
import { resolveMotion } from '../../../engine/settings/motionSettings';
import { resolveQuoteLanguage } from '../../../engine/settings/quoteSettings';
import { resolveSky } from '../../../engine/settings/skySettings';
import type { RunInsightSettings } from '../../../engine/running/runInsightSettings';
import { SettingsList, SettingsSection } from '../SettingsList';
import { resolveRouteStyle } from '../../../engine/route/routeTarget';
import { resolveDriveFactor } from '../../../engine/route/placeAdvice';
import { resolveRouteStart } from '../../../engine/route/routeStart';
import { groundSettings, resolveMapGround } from '../../../engine/route/routeMap';
import { resolveRouteSearch } from '../../../engine/settings/routeSearchSetting';
import { resolveWalkKm } from '../../../engine/route/walkPlan';
import { resolveAscentLean, resolveHeightCheckMode, ASCENT_LENGTH_VALUES, RUN_OVER_VALUES, type RunOverSetting, resolveDriveLimit, type AscentLengthSetting, resolveLoopPrioritySetting } from '../../../engine/route/routeClimbPlan';
import { resolveLoopBand, resolveLoopRepeat } from '../../../engine/route/planner/loopBand';
import { RouteStartFooter } from './RouteStartFooter';
import { BundleSheet } from './BundleSheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { ShownPointer } from '../ShownPointer';
import { offlineText } from '../../../text/offline';
import { OfflineSheet } from '../../offline/OfflineSheet';
import { SummaryRow } from './SummaryRow';
import { rowShown } from './rowShown';
import { resolveMorningNotice } from '../../../engine/body/morningNotice';
import { disableMorningNotice, enableMorningNotice } from '../../../utils/morningNotice';
import { ClothingSheet, NoticeInfoSheet, PlaceSheet } from './TodaySheets';
import { PermissionAskButton } from './PermissionSheets';
import { notificationPort } from '../../../integrations/notifications';
import { noticesNeed, resolveDeviceNotices } from '../../../engine/core/deviceNotices';
import { lockShows, storedLockShows } from '../../../engine/settings/forgeLockSetting';
import { forgeLockText } from '../../../text/forgeLock';
import { creatineText } from '../../../text/creatine';
import { settingsText } from '../../../text/settings';
import { resolveCreatine } from '../../../engine/core/creatine';
import { resolveEveningBefore } from '../../../engine/today/eveningBefore';
import type { GroupProps } from './types';


export function TodayGroup({ facts, reload, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { settings, updateSettings } = useAppData();
  const o = resolveOverviews(settings.overviews);
  // Adds only the changed key; what you did not touch stays absent and so means the default.
  const set = (patch: Partial<OverviewSettings>) => void updateSettings({ overviews: { ...settings.overviews, ...patch } });
  const nav = resolveNavigation(settings);
  const sky = resolveSky(settings);
  const setInsight = (patch: Partial<RunInsightSettings>) => void updateSettings({ runInsight: { ...settings.runInsight, ...patch } });
  const close = () => setSheet(null);
  // A choice in a sheet opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  const closeInner = () => setInner(null);
  const notice = resolveMorningNotice(settings.morningNotice);
  // Why turning it on just failed, for the sheet: Chrome can refuse the background work.
  const [noticeFailure, setNoticeFailure] = useState<'denied' | 'no_background' | 'sync_refused' | undefined>();

  // Turning it on is your tap: first the phone asks for permission, then ASCEND registers for the periodic sync. When
  // one of them fails the switch stays off and the sheet says why. Turning it off removes the sync again.
  async function setNotice(on: boolean) {
    if (!on) {
      await updateSettings({ morningNotice: { ...settings.morningNotice, enabled: false } });
      await disableMorningNotice();
      reload();
      return;
    }
    // In the app the phone itself asks for notifications; after that ASCEND schedules the question on time.
    const port = notificationPort();
    const result = port.timed ? ((await port.requestNotifications()) === 'granted' ? 'ok' : 'denied') : await enableMorningNotice();
    if (result === 'ok') await updateSettings({ morningNotice: { ...settings.morningNotice, enabled: true, time: notice.time } });
    else {
      setNoticeFailure(result);
      setInner('ochtendmelding-info');
    }
    reload();
  }

  const creatine = resolveCreatine(settings);

  // In the app the phone is asked for notifications first, so that the reminder is planned once the answer is there.
  // The choice is kept also when it says no, and the bundle shows that the permission is off.
  async function setCreatine(mode: typeof creatine.mode) {
    const port = notificationPort();
    if (mode !== 'off' && port.timed) await port.requestNotifications().catch(() => 'unavailable');
    await updateSettings({ creatineReminder: mode });
    reload();
  }

  return (
    <>
      <SettingsSection title="Meldingen">
        <SummaryRow id="bundel-meldingen" title="Meldingen" facts={facts} onClick={() => setSheet('bundel-meldingen')} />
      </SettingsSection>

      <SettingsSection title="Weer">
        <SummaryRow id="weerplaats" title="Plaats" facts={facts} onClick={() => setSheet('weerplaats')} />
        <SummaryRow id="bundel-weer" title="Weer, routes en kleding" facts={facts} onClick={() => setSheet('bundel-weer')} />
        <SummaryRow id="zonder-internet" title={offlineText.title} facts={facts} onClick={() => setSheet('zonder-internet')} />
      </SettingsSection>

      <SettingsSection title="Uiterlijk en geluid">
        <SummaryRow id="lucht" title="Lucht bovenaan" facts={facts} onClick={() => setSheet('lucht')} />
        <SummaryRow id="bundel-gevoel" title="Geluid en gevoel" facts={facts} onClick={() => setSheet('bundel-gevoel')} />
      </SettingsSection>

      {sheet === 'zonder-internet' && <OfflineSheet onClose={close} />}
      {sheet === 'bundel-gevoel' && (
        <BundleSheet eyebrow="De app" title="Geluid en gevoel" line="Hoe de app beweegt, trilt en klinkt." onClose={close}>
          <SummaryRow id="beweging" title="Beweging" facts={facts} onClick={() => setInner('beweging')} />
          <SummaryRow id="trillen" title="Trillen" facts={facts} onChange={(on) => void updateSettings({ haptics: on })} />
          <SummaryRow id="geluid" title="Geluid" facts={facts} onChange={(on) => void updateSettings({ introSoundEnabled: on })} />
        </BundleSheet>
      )}
      {sheet === 'bundel-momenten' && (
        <BundleSheet eyebrow="De app" title="Ochtend en avond" line="Wanneer je ochtend en avond beginnen." onClose={close}>
          <SummaryRow id="ochtend-vanaf" title="Ochtend begint om" facts={facts} onClick={() => setInner('ochtend-vanaf')} />
          <SummaryRow id="avond-ervoor-tijd" title="Avond begint om" facts={facts} onClick={() => setInner('avond-ervoor-tijd')} />
          <SummaryRow id="weekterugblik-dag" title="Dag van de terugblik" facts={facts} onClick={() => setInner('weekterugblik-dag')} />
        </BundleSheet>
      )}
      {sheet === 'bundel-meldingen' && (
        <BundleSheet
          eyebrow="De app"
          title="Meldingen"
          line="Welke meldingen je op je telefoon krijgt, en wanneer."
          onClose={close}
          footer={facts.device && facts.device !== 'unknown' && facts.device.timed ? <PermissionAskButton device={facts.device} need={noticesNeed(settings, facts.device)} onDone={reload} /> : undefined}
        >
          <SummaryRow id="ochtendmelding" title="Ochtendvraag" facts={facts} onChange={(on) => void setNotice(on)} onClick={() => setInner('ochtendmelding-info')} />
          <SummaryRow id="ochtendmelding-tijd" title="Tijd van de ochtendvraag" facts={facts} onClick={() => setInner('ochtendmelding-tijd')} />
          <SummaryRow id="ochtendmelding-weer" title="Weer in de ochtendvraag" facts={facts} onChange={(on) => void updateSettings({ morningNotice: { ...settings.morningNotice, weather: on } })} />
          <SummaryRow id="rust-melding" title="Einde van de rust" facts={facts} onChange={(on) => void updateSettings({ restNotice: on })} />
          <SummaryRow id="training-op-slot" title={forgeLockText.setting.title} facts={facts} onClick={() => setInner('training-op-slot')} />
          <SummaryRow id="weekmelding" title="Weekmelding op zondag" facts={facts} onChange={(on) => void updateSettings({ weekNotice: on })} />
          <SummaryRow id="weekmelding-tijd" title="Tijd van de weekmelding" facts={facts} onClick={() => setInner('weekmelding-tijd')} />
          <SummaryRow id="avond-melding" title="Melding de avond ervoor" facts={facts} onChange={(on) => void updateSettings({ eveningNotice: on })} />
          <SummaryRow id="creatine" title={creatineText.title} facts={facts} onClick={() => setInner('creatine')} />
        </BundleSheet>
      )}
      {inner === 'training-op-slot' && <ChoiceFromDef def={CHOICES.trainingOpSlot} value={lockShows(settings.forgeOnLock)} onPick={(v) => void updateSettings({ forgeOnLock: storedLockShows(v) })} onClose={closeInner} />}
      {(inner === 'creatine' || inner === 'creatine-tijd') && (
        <ChoiceFromDef
          def={CHOICES.creatine}
          value={creatine.mode}
          onPick={(v) => void setCreatine(v)}
          onClose={closeInner}
          keepOpen
          footer={
            // Only the Android app can come at a set time; elsewhere the sheet says what you get instead.
            !notificationPort().timed ? (
              <p className="st-hint">{creatineText.noNotice}</p>
            ) : creatine.mode !== 'off' ? (
              <SettingsList>
                <SummaryRow id="creatine-tijd" title={creatineText.timeRow} facts={facts} onClick={() => setInner('creatine-tijd')} />
              </SettingsList>
            ) : undefined
          }
        />
      )}
      {inner === 'creatine-tijd' && <ChoiceFromDef def={CHOICES.creatineTijd} value={creatine.time} onPick={(v) => void updateSettings({ creatineTime: v })} onClose={() => setInner('creatine')} />}
      {inner === 'weekmelding-tijd' && <ChoiceFromDef def={CHOICES.weekmeldingTijd} value={resolveDeviceNotices(settings).weekTime} onPick={(v) => void updateSettings({ weekNoticeTime: v })} onClose={closeInner} />}
      {sheet === 'bundel-weer' && (
        <BundleSheet eyebrow="De app" title="Weer, routes en kleding" line="Het weer onderweg, je routes en je kleding." onClose={close} footer={<div style={{ marginTop: 16 }}><SettingsList><ShownPointer place="training" onLeave={close} /></SettingsList></div>}>
          <SummaryRow id="weer-plek" title="Weer van de gekozen plek" facts={facts} onChange={(on) => set({ placeWeather: on })} />
          <SummaryRow id="weeralarm" title="Weerwaarschuwingen" facts={facts} onChange={(on) => void updateSettings({ weatherWarnings: on })} />
          <SummaryRow id="lawinegevaar" title="Lawinegevaar" facts={facts} onChange={(on) => void updateSettings({ avalancheBulletin: on })} />
          <SummaryRow id="regen-uur" title="Regen in het komende uur" facts={facts} onChange={(on) => set({ rainSoon: on })} />
          <SummaryRow id="heuvels-buurt" title="Heuvels en trappen in de buurt" facts={facts} onChange={(on) => set({ hillsNearby: on })} />
          <SummaryRow id="kaart-bewaren" title="Kaart van de omgeving langer bewaren" facts={facts} onChange={(on) => void updateSettings({ terrainKeepLong: on })} />
          <SummaryRow id="kaart-vooraf" title="Kaart vooraf ophalen bij je plekken" facts={facts} onChange={(on) => void updateSettings({ terrainPrefetch: on })} />
          <SummaryRow id="route-voorstel" title="Route voorstellen" facts={facts} onChange={(on) => void updateSettings({ routeProposal: on })} />
          <SummaryRow id="route-soort" title="Welke route eerst" facts={facts} onClick={() => setInner('route-soort')} />
          <SummaryRow id="route-start" title="Startpunt van je route" facts={facts} onClick={() => setInner('route-start')} />
          <SummaryRow id="je-plekken" title="Je plekken" facts={facts} onClick={() => { close(); navigate(PLACES_ROUTE); }} />
          <SummaryRow id="route-zoeken" title="Route zoeken" facts={facts} onClick={() => setInner('route-zoeken')} />
          <SummaryRow id="wandel-afstand" title="Afstand van een wandeling" facts={facts} onClick={() => setInner('wandel-afstand')} />
          <SummaryRow id="route-voorrang" title="Wat gaat voor in een route" facts={facts} onClick={() => setInner('route-voorrang')} />
          <SummaryRow id="rijtijd-heuvels" title="Rijtijd naar heuvels" facts={facts} onClick={() => setInner('rijtijd-heuvels')} />
          <SummaryRow id="rijden-advies" title="Wanneer adviseert de app de rit" facts={facts} onClick={() => setInner('rijden-advies')} />
          <SummaryRow id="langer-voor-hoogte" title="Langer voor hoogtemeters" facts={facts} onClick={() => setInner('langer-voor-hoogte')} />
          <SummaryRow id="lus-langer" title="Route mag langer zijn" facts={facts} onClick={() => setInner('lus-langer')} />
          <SummaryRow id="rondje-lengte" title="Ruimte in de lengte van een Rondje" facts={facts} onClick={() => setInner('rondje-lengte')} />
          <SummaryRow id="rondje-dubbel" title="Dubbel lopen in een Rondje" facts={facts} onClick={() => setInner('rondje-dubbel')} />
          <SummaryRow id="hoogte-twijfel" title="Hoogtemeters bij twijfel" facts={facts} onClick={() => setInner('hoogte-twijfel')} />
          <SummaryRow id="hoogte-ijken" title="Hoogte ijken" facts={facts} onClick={() => setInner('hoogte-ijken')} />
          <SummaryRow id="loop-ondergrond" title={settingsText.runGround.title} facts={facts} onChange={(on) => void updateSettings({ runGround: on })} />
          <SummaryRow id="route-grote-wegen" title="Grote wegen mijden" facts={facts} onChange={(on) => void updateSettings({ routeAvoidBigRoads: on })} />
          <SummaryRow id="route-opnieuw" title={settingsText.newWay.title} facts={facts} onChange={(on) => void updateSettings({ routeNewWay: on })} />
          <SummaryRow id="route-wind" title="Wind bepaalt de richting" facts={facts} onChange={(on) => void updateSettings({ routeWind: on })} />
          <SummaryRow id="plek-onthouden" title="Gekozen plek onthouden" facts={facts} onChange={(on) => { void updateSettings({ rememberStartPlace: on }); if (!on) void clearStartPlaceChoices(); }} />
          <SummaryRow id="route-bij-plek" title="Route ook bij de plek bewaren" facts={facts} onChange={(on) => void updateSettings({ routeAtPlace: on })} />
          <SummaryRow id="hoogte-bij-plekken" title="Hoogte bij plekken in de buurt" facts={facts} onChange={(on) => { void updateSettings({ adventureRelief: on }); }} />
          <SummaryRow id="route-kaart" title="Ondergrond van de kaart" facts={facts} onClick={() => setInner('route-kaart')} />
          <SummaryRow id="kleding-voorkeur" title="Je kleding" facts={facts} onClick={() => setInner('kleding-voorkeur')} />
          <SummaryRow id="bergweer" title="Bergweer op hoogte" facts={facts} onChange={(on) => void updateSettings({ mountainWeather: on })} />
          <SummaryRow id="luchtkwaliteit" title="Luchtkwaliteit" facts={facts} onChange={(on) => void updateSettings({ airQuality: on })} />
          <SummaryRow id="loopweer" title="Weer bij loopinzicht" facts={facts} onChange={(on) => setInsight({ weather: on })} />
        </BundleSheet>
      )}
      {inner === 'route-soort' && <ChoiceFromDef def={CHOICES.routeSoort} value={resolveRouteStyle(settings.routeStyle)} onPick={(v) => void updateSettings({ routeStyle: v })} onClose={closeInner} />}
      {inner === 'route-voorrang' && <ChoiceFromDef def={CHOICES.routeVoorrang} value={resolveLoopPrioritySetting(settings.routeLoopPriority)} onPick={(v) => void updateSettings({ routeLoopPriority: v })} onClose={closeInner} />}
      {inner === 'rijtijd-heuvels' && <ChoiceFromDef def={CHOICES.rijtijdHeuvels} value={resolveDriveLimit(settings.routeDriveMinutes)} onPick={(v) => void updateSettings({ routeDriveMinutes: v })} onClose={closeInner} />}
      {inner === 'rijden-advies' && <ChoiceFromDef def={CHOICES.rijAdvies} value={resolveDriveFactor(settings.routeDriveFactor)} onPick={(v) => void updateSettings({ routeDriveFactor: v })} onClose={closeInner} />}
      {inner === 'rondje-lengte' && <ChoiceFromDef def={CHOICES.rondjeLengte} value={resolveLoopBand(settings.routeLoopBand)} onPick={(v) => void updateSettings({ routeLoopBand: v })} onClose={closeInner} />}
      {inner === 'rondje-dubbel' && <ChoiceFromDef def={CHOICES.rondjeDubbel} value={resolveLoopRepeat(settings.routeLoopRepeat)} onPick={(v) => void updateSettings({ routeLoopRepeat: v })} onClose={closeInner} />}
      {inner === 'hoogte-twijfel' && <ChoiceFromDef def={CHOICES.hoogteTwijfel} value={resolveAscentLean(settings.routeAscentLean)} onPick={(v) => void updateSettings({ routeAscentLean: v })} onClose={closeInner} />}
      {inner === 'hoogte-ijken' && <ChoiceFromDef def={CHOICES.hoogteIjken} value={resolveHeightCheckMode(settings.routeHeightCheck)} onPick={(v) => void updateSettings({ routeHeightCheck: v })} onClose={closeInner} />}
      {inner === 'langer-voor-hoogte' && <ChoiceFromDef def={CHOICES.langerVoorHoogte} value={ASCENT_LENGTH_VALUES.includes(settings.routeAscentLength as AscentLengthSetting) ? (settings.routeAscentLength as AscentLengthSetting) : undefined} noAdviceTag onPick={(v) => void updateSettings({ routeAscentLength: v })} onClose={closeInner} />}
      {inner === 'lus-langer' && <ChoiceFromDef def={CHOICES.lusLanger} value={RUN_OVER_VALUES.includes(settings.routeRunOver as RunOverSetting) ? (settings.routeRunOver as RunOverSetting) : undefined} noAdviceTag onPick={(v) => void updateSettings({ routeRunOver: v })} onClose={closeInner} />}
      {inner === 'wandel-afstand' && <ChoiceFromDef def={CHOICES.wandelAfstand} value={resolveWalkKm(settings.walkPlanKm)} onPick={(v) => void updateSettings({ walkPlanKm: v })} onClose={closeInner} />}
      {inner === 'route-zoeken' && <ChoiceFromDef def={CHOICES.routeZoeken} value={resolveRouteSearch(settings.routeSearch)} onPick={(v) => void updateSettings({ routeSearch: v })} onClose={closeInner} />}
      {inner === 'route-kaart' && <ChoiceFromDef def={CHOICES.routeKaart} value={resolveMapGround(settings)} onPick={(v) => void updateSettings(groundSettings(v, settings))} onClose={closeInner} />}
      {inner === 'route-start' && <ChoiceFromDef def={CHOICES.routeStart} value={resolveRouteStart(settings.routeStart)} onPick={(v) => void updateSettings({ routeStart: v })} onClose={closeInner} keepOpen footer={<RouteStartFooter mode={resolveRouteStart(settings.routeStart)} />} />}
      {sheet === 'lucht' && (
        <ChoiceFromDef
          def={CHOICES.lucht}
          value={sky.sky}
          onPick={(v) => void updateSettings({ sky: v })}
          onClose={close}
          footer={
            rowShown('lucht-vanaf', facts) ? (
              <div style={{ marginTop: 16 }}>
                <SettingsList>
                  <SummaryRow id="lucht-vanaf" title="Donker" facts={facts} onClick={() => setInner('lucht-vanaf')} />
                </SettingsList>
              </div>
            ) : undefined
          }
        />
      )}
      {inner === 'lucht-vanaf' && <ChoiceFromDef def={CHOICES.luchtVanaf} value={sky.nightFrom} onPick={(v) => void updateSettings({ skyNightFrom: v })} onClose={closeInner} />}
      {sheet === 'dagcitaat' && <ChoiceFromDef def={CHOICES.dagcitaat} value={resolveQuoteLanguage(settings)} onPick={(v) => void updateSettings({ quoteLanguage: v })} onClose={close} />}
      {inner === 'avond-ervoor-tijd' && <ChoiceFromDef def={CHOICES.avondVanaf} value={resolveEveningBefore(settings).time} onPick={(v) => void updateSettings({ eveningBeforeTime: v })} onClose={closeInner} />}
      {inner === 'beweging' && <ChoiceFromDef def={CHOICES.beweging} value={resolveMotion(settings)} onPick={(v) => void updateSettings({ motion: v })} onClose={closeInner} />}
      {sheet === 'terugknop' && <ChoiceFromDef def={CHOICES.terugknop} value={nav.tabBack} onPick={(v) => void updateSettings({ tabBack: v })} onClose={close} />}
      {sheet === 'hervatten' && <ChoiceFromDef def={CHOICES.hervatten} value={nav.resumeMinutes as 0 | 60 | 120 | 240 | 480} onPick={(v) => void updateSettings({ resumeMinutes: v })} onClose={close} />}
      {inner === 'ochtend-vanaf' && <ChoiceFromDef def={CHOICES.ochtendVanaf} value={o.morningCardFrom} onPick={(v) => set({ morningCardFrom: v })} onClose={closeInner} />}
      {inner === 'weekterugblik-dag' && <ChoiceFromDef def={CHOICES.terugblikDag} value={o.weekReviewDay} onPick={(v) => set({ weekReviewDay: v })} onClose={closeInner} />}
      {inner === 'ochtendmelding-tijd' && <ChoiceFromDef def={CHOICES.ochtendTijd} fromHour={Math.floor(morningFromMinutes(settings.overviews) / 60)} value={notice.time} onPick={(v) => void updateSettings({ morningNotice: { ...settings.morningNotice, time: v } })} onClose={closeInner} />}
      {inner === 'ochtendmelding-info' && <NoticeInfoSheet support={facts.notice?.support} failure={noticeFailure} onClose={() => { setNoticeFailure(undefined); closeInner(); }} />}
      {sheet === 'weerplaats' && <PlaceSheet onClose={close} />}
      {inner === 'kleding-voorkeur' && <ClothingSheet onClose={closeInner} />}
    </>
  );
}
