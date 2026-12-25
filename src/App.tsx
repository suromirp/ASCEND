import { resolveMorningNotice } from './engine/body/morningNotice';
import { syncMorningNotice } from './utils/morningNotice';
import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { HashRouter, Routes, Route, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BOOT_LOCK_BUSY_TEXT, BOOT_STEAL_FLAG } from './engine/core/bootWatch';
import { AppDataProvider, useAppData } from './state/AppDataContext';
import { BootScreen } from './components/core/BootScreen';
import { PageLoading } from './components/core/PageLoading';
import { CompletionMoment } from './components/history/CompletionMoment';
import { UpdatePrompt, UpdatedNotice } from './components/core/UpdatePrompt';
import { DeviceNoticesHost } from './components/core/DeviceNoticesHost';
import { DeviceShellHost } from './components/core/DeviceShellHost';
import { GuidedRunHost } from './components/route/guide/GuidedRunHost';
import { LiveUpdateHost } from './components/core/LiveUpdateHost';
import { AutoBackupHost } from './components/integrations/AutoBackupHost';
import { PermissionWelcome } from './components/core/welcome/PermissionWelcome';
import { JUST_UPDATED, SHOW_SPLASH } from './utils/updateFlag';
import { ChangeNotice } from './components/core/ChangeNotice';
import { FirstAdviceHost } from './components/today/FirstAdviceHost';
import { ErrorBoundary } from './components/core/ErrorBoundary';
import { Icon, type IconName } from './components/core/icons';
import { useOverlayA11y } from './components/core/useOverlayA11y';
import { useScrollRestoration } from './components/core/useScrollRestoration';
import { useHapticsSetting, useMotionAttribute } from './components/core/motion';
import { useLanguageSetting } from './components/core/useLanguageSetting';
import { useExerciseArtPrefetch } from './components/forge/exercises/useExerciseArtPrefetch';
import { usePlaceTerrainPrefetch } from './components/route/usePlaceTerrainPrefetch';
import { useKeyboardAttribute } from './components/core/useKeyboardAttribute';
import { useSkyAttribute } from './components/core/sky';
import { StatusStrip } from './components/core/StatusStrip';
import { useStatusBarTone } from './components/core/useStatusBarTone';
import { resolveNavigation } from './engine/settings/navigationSettings';
import { PLACES_ROUTE } from './pages/settings/placesRoute';
import { localStorageOrNull, planLaunch, readLastRoute, writeLastRoute } from './utils/launchRoute';
import { SCROLLER_ID, scrollMainToTop } from './utils/scrollMain';
import { planTabNavigation, type TabState } from './utils/tabNav';
import { playIntroDrumsOnFirstInteraction } from './utils/sound';
import { tapFollowsOverlayClose } from './utils/overlayGuard';
import { TodayPage } from './pages/Today';
import { WeekPage } from './pages/Week';
import { AscendPage } from './pages/Ascend';
import { HistoryPage } from './pages/History';
import { SessionPillSlot } from './components/forge/session/SessionPill';
import { useOpenRequest, useSessionHousekeeping, useSessionPill, useTrainingReturn } from './components/forge/session/useForgeSession';
import { TrekOnly } from './components/route/journey/TrekOnly';
// Pages you open now and then load on demand, so the first start only downloads what Today needs. The service
// worker precaches every chunk, so they work offline.
const SettingsOverview = lazy(() => import('./pages/settings/SettingsOverview').then((m) => ({ default: m.SettingsOverview })));
const SettingsGroupPage = lazy(() => import('./pages/settings/SettingsGroupPage').then((m) => ({ default: m.SettingsGroupPage })));
const PlacesPage = lazy(() => import('./pages/settings/PlacesPage').then((m) => ({ default: m.PlacesPage })));
const SportsPage = lazy(() => import('./pages/settings/SportsPage').then((m) => ({ default: m.SportsPage })));
const KindAmountPage = lazy(() => import('./pages/settings/KindAmountPage').then((m) => ({ default: m.KindAmountPage })));
const KnowledgePage = lazy(() => import('./pages/Knowledge').then((m) => ({ default: m.KnowledgePage })));
const KnowledgeTopicPage = lazy(() => import('./pages/Knowledge').then((m) => ({ default: m.KnowledgeTopicPage })));
const StretchAreaRedirect = lazy(() => import('./pages/StretchAreaRedirect').then((m) => ({ default: m.StretchAreaRedirect })));
const BodyPage = lazy(() => import('./pages/Body').then((m) => ({ default: m.BodyPage })));
const BodySpotPage = lazy(() => import('./pages/BodySpot').then((m) => ({ default: m.BodySpotPage })));
const WatchLinkPage = lazy(() => import('./pages/WatchLink').then((m) => ({ default: m.WatchLinkPage })));
const WatchFieldsPage = lazy(() => import('./pages/WatchFields').then((m) => ({ default: m.WatchFieldsPage })));
const MacroFactorImportPage = lazy(() => import('./pages/MacroFactorImport').then((m) => ({ default: m.MacroFactorImportPage })));
const SourcesPage = lazy(() => import('./pages/Sources').then((m) => ({ default: m.SourcesPage })));
const WeatherPage = lazy(() => import('./pages/Weather').then((m) => ({ default: m.WeatherPage })));
const ForgeSessionHost = lazy(() => import('./components/forge/session/ForgeSessionHost'));
const ForgePage = lazy(() => import('./pages/Forge').then((m) => ({ default: m.ForgePage })));
const StrengthBlockPage = lazy(() => import('./pages/StrengthBlockPage').then((m) => ({ default: m.StrengthBlockPage })));
const TrainingSpotsPage = lazy(() => import('./pages/TrainingSpots').then((m) => ({ default: m.TrainingSpotsPage })));
const StandingPage = lazy(() => import('./pages/Standing').then((m) => ({ default: m.StandingPage })));
const StandingDetailPage = lazy(() => import('./pages/StandingDetail').then((m) => ({ default: m.StandingDetailPage })));
const JourneyPage = lazy(() => import('./pages/Journey').then((m) => ({ default: m.JourneyPage })));
const PackListPage = lazy(() => import('./pages/PackList').then((m) => ({ default: m.PackListPage })));
const StagesPage = lazy(() => import('./pages/Stages').then((m) => ({ default: m.StagesPage })));
const SoloOnTrailPage = lazy(() => import('./pages/SoloOnTrail').then((m) => ({ default: m.SoloOnTrailPage })));

// The five tabs. "Meer" is the gear top right, not a tab; /more stays for old links. Each tab has its own colour
// (--color-tab-* in index.css).
const TABS: { to: string; icon: IconName; label: string; key: TabKey }[] = [
  { to: '/', icon: 'vandaag', label: 'Vandaag', key: 'vandaag' },
  { to: '/week', icon: 'week', label: 'Week', key: 'week' },
  { to: '/stand', icon: 'stand', label: 'Stand', key: 'stand' },
  { to: '/ascend', icon: 'ascend', label: 'Ascend', key: 'ascend' },
  { to: '/history', icon: 'logboek', label: 'Logboek', key: 'logboek' },
];
type TabKey = 'vandaag' | 'week' | 'stand' | 'ascend' | 'logboek';
const TAB_ROUTES = TABS.map((t) => t.to);

// Which tab an address belongs to, for the page colour (data-tab). A subpage of Ascend belongs to Ascend; anything
// outside the tabs stays mint.
function tabKeyFor(pathname: string): TabKey | undefined {
  return TABS.find((t) => (t.to === '/' ? pathname === '/' : pathname === t.to || pathname.startsWith(`${t.to}/`)))?.key;
}

// What is fixed at page start: how the app was opened (new, reload or back) and where you were last. Read once,
// before the first render overwrites the last address (utils/launchRoute.ts).
function navigationTypeAtLaunch(): string {
  try {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return entry?.type ?? 'navigate';
  } catch {
    return 'navigate';
  }
}
const LAUNCH_NAVIGATION_TYPE = navigationTypeAtLaunch();
const LAST_ROUTE_AT_LAUNCH = readLastRoute(localStorageOrNull());
const routerIdx = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

// `fixed`, not `sticky`: sticky is pinned to its own scroll container and slid with the content on mobile.
function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = useAppData();
  const { tabBack } = resolveNavigation(settings);

  // A tap on a tab is a real history step, or replaces the previous tab (utils/tabNav.ts).
  function onTab(e: ReactMouseEvent<HTMLAnchorElement>, to: string) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const plan = planTabNavigation({
      mode: tabBack,
      currentPath: location.pathname,
      currentState: location.state as TabState | null,
      target: to,
      historyIdx: routerIdx(),
      tabs: TAB_ROUTES,
      home: '/',
    });
    if (plan.kind === 'top') scrollMainToTop();
    else if (plan.kind === 'back') navigate(-1);
    else if (plan.kind === 'push') navigate(to, { state: plan.state });
    else navigate(to, { replace: true, state: plan.state });
  }

  return (
    <nav
      aria-label="Hoofdmenu"
      // A second tap on the button of a closing sheet would fall through to the tab below (utils/overlayGuard.ts).
      onClickCapture={(e) => {
        if (!tapFollowsOverlayClose()) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      className="above-keyboard fixed inset-x-0 bottom-0 z-40 border-t"
      style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}
    >
      <div className="mx-auto flex w-full max-w-md items-stretch justify-around px-1 pb-[max(var(--edge-bottom),8px)] pt-1.5">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.to === '/'}
            onClick={(e) => onTab(e, tab.to)}
            className="relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 text-xs font-medium"
            style={({ isActive }) => ({ color: isActive ? `var(--color-tab-${tab.key})` : 'var(--color-ink-dim)' })}
          >
            {({ isActive }) => (
              <>
                {isActive && <span aria-hidden="true" className="absolute -top-1.5 h-[3px] w-8 rounded-b-[3px]" style={{ background: `var(--color-tab-${tab.key})` }} />}
                <span style={{ color: isActive ? undefined : `color-mix(in srgb, var(--color-tab-${tab.key}) 72%, var(--color-ink-dim))` }}>
                  <Icon name={tab.icon} />
                </span>
                {tab.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function AppShell() {
  const { loading, bootError, settings, celebration, dismissCelebration, storageNotice, dismissStorageNotice, reportStorageError } = useAppData();

  // A failed write without its own handling still reaches the user, not only the console.
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      const name = e.reason instanceof DOMException || e.reason instanceof Error ? e.reason.name : '';
      if (['QuotaExceededError', 'InvalidStateError', 'TransactionInactiveError', 'AbortError', 'UnknownError', 'DataError'].includes(name)) {
        reportStorageError(e.reason);
      }
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, [reportStorageError]);
  const location = useLocation();
  const navigate = useNavigate();
  useOverlayA11y();
  useMotionAttribute(!loading);
  useHapticsSetting();
  useExerciseArtPrefetch();
  usePlaceTerrainPrefetch();
  useSkyAttribute();
  useStatusBarTone();
  useKeyboardAttribute();

  // Back returns you to the same height, also after a reload.
  const mainRef = useRef<HTMLElement>(null);
  const mainReady = !loading && !bootError;
  useLanguageSetting(mainReady);
  useScrollRestoration(mainRef, mainReady);

  // After a restart back to where you were ("Na een herstart"), with Vandaag under a tab that opens first. Once,
  // when the settings are there (utils/launchRoute.ts).
  const launchHandled = useRef(false);
  useEffect(() => {
    if (!mainReady || launchHandled.current) return;
    launchHandled.current = true;
    const nav = resolveNavigation(settings);
    const target = planLaunch({
      pathname: location.pathname,
      search: location.search,
      historyIdx: routerIdx(),
      navigationType: LAUNCH_NAVIGATION_TYPE,
      now: Date.now(),
      last: LAST_ROUTE_AT_LAUNCH,
      // An update of the Android app starts at the bare address: always back to where you were.
      resumeMinutes: JUST_UPDATED ? Number.POSITIVE_INFINITY : nav.resumeMinutes,
      mode: nav.tabBack,
      tabs: TAB_ROUTES,
      home: '/',
    });
    if (!target) return;
    if (location.pathname !== '/') navigate('/', { replace: true });
    navigate(target, { state: { fromToday: true } satisfies TabState });
    // Only at the first moment the app is ready.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [mainReady]);

  // Where you were, for the next start: on every page and again when the app goes to the background, so the time
  // matches your last use.
  useEffect(() => {
    if (!mainReady) return;
    const storage = localStorageOrNull();
    writeLastRoute(storage, location.pathname, Date.now());
    const onHide = () => {
      if (document.visibilityState === 'hidden') writeLastRoute(storage, location.pathname, Date.now());
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [mainReady, location.pathname]);

  // The morning notice: on opening, register the periodic sync when it is on with permission, else unregister.
  const noticeOn = resolveMorningNotice(settings.morningNotice).enabled;
  useEffect(() => {
    if (!mainReady) return;
    void syncMorningNotice(noticeOn).catch(() => undefined);
  }, [mainReady, noticeOn]);

  // Offline, external links used to open a bare browser error page: stay put and say why.
  const [offlineNotice, setOfflineNotice] = useState(false);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navigator.onLine) return;
      const link = (e.target as Element | null)?.closest?.('a[href^="http"]');
      if (!link) return;
      e.preventDefault();
      setOfflineNotice(true);
    };
    const onOnline = () => setOfflineNotice(false);
    document.addEventListener('click', onClick, true);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // Armed once per app open, not per setting change, so a later interaction does not retrigger it right after the
  // user turned it off.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => playIntroDrumsOnFirstInteraction(settings.introSoundEnabled), []);

  // Without the splash: a quiet empty frame for the few ms IndexedDB needs.
  // The running Forge training: the pill above the tab bar and the screen it opens.
  useSessionHousekeeping();
  const pill = useSessionPill();
  const openSession = useOpenRequest();
  useTrainingReturn();

  if (bootError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
        <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>Opslag niet beschikbaar</p>
        <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{bootError}</p>
        <button
          onClick={() => window.location.reload()}
          className="min-h-[44px] rounded-xl border px-5 py-2.5 text-xs font-semibold"
          style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
        >
          Opnieuw proberen
        </button>
        {bootError === BOOT_LOCK_BUSY_TEXT && (
          <button
            onClick={() => {
              try {
                sessionStorage.setItem(BOOT_STEAL_FLAG, '1');
              } catch {
                // Without session storage the next load just waits again.
              }
              window.location.reload();
            }}
            className="min-h-[44px] rounded-xl border px-5 py-2.5 text-xs font-semibold"
            style={{ borderColor: 'var(--color-action)', color: 'var(--color-ink)' }}
          >
            Toch openen
          </button>
        )}
        <UpdatePrompt />
      </div>
    );
  }

  // With or without splash, the watch takes over when opening takes long.
  if (loading) return <BootScreen splash={SHOW_SPLASH} />;

  return (
    <>
      {storageNotice && (
        <div role="alert" className="fixed inset-x-0 top-0 z-[60] mx-auto flex max-w-md items-start gap-3 border-b px-4 py-3" style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-danger)', paddingTop: 'max(env(safe-area-inset-top), 12px)' }}>
          <p className="flex-1 text-xs" style={{ color: 'var(--color-ink)' }}>{storageNotice}</p>
          <button onClick={dismissStorageNotice} aria-label="Melding sluiten" className="min-h-[44px] min-w-[44px] text-sm" style={{ color: 'var(--color-ink-dim)' }}><Icon name="sluiten" size={20} /></button>
        </div>
      )}
      <main
        id={SCROLLER_ID}
        ref={mainRef}
        data-bar-layer=""
        className="mx-auto w-full max-w-md min-h-0 flex-1 overflow-y-auto overflow-x-clip"
        style={{ paddingBottom: pill ? 'calc(8.25rem + max(var(--edge-bottom), 8px))' : 'calc(4.5rem + max(var(--edge-bottom), 8px))' }}
      >
        <StatusStrip />
        {/* The heading is in SkyBand on every tab, atop the page. data-tab gives the page its colour. */}
        <div className="relative" data-tab={tabKeyFor(location.pathname)}>
        <ErrorBoundary resetKey={location.pathname}>
          {/* A page still loading shows its sky with title and an empty card, never an empty screen. */}
          <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/stand" element={<StandingPage />} />
            {/* The screens behind "Je stand" (pages/StandingDetail.tsx). */}
            <Route path="/stand/:scherm" element={<StandingDetailPage />} />
            <Route path="/week" element={<WeekPage />} />
            <Route path="/ascend" element={<AscendPage />} />
            <Route path="/ascend/doelen" element={<Navigate to="/ascend" replace />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/more" element={<SettingsOverview />} />
            <Route path="/more/planning/sporten" element={<SportsPage />} />
            <Route path="/more/app/plekken" element={<PlacesPage />} />
            <Route path="/more/vandaag/plekken" element={<Navigate replace to={PLACES_ROUTE} />} />
            <Route path="/more/planning/hoeveel" element={<KindAmountPage />} />
            <Route path="/more/laat-zien" element={<SettingsGroupPage page="laat-zien" />} />
            <Route path="/more/:groep/geavanceerd" element={<SettingsGroupPage advanced />} />
            <Route path="/more/:groep" element={<SettingsGroupPage />} />
            <Route path="/lichaam" element={<BodyPage />} />
            <Route path="/lichaam/:plek" element={<BodySpotPage />} />
            {/* The stretch list and the injuries page merged into Lichaam. */}
            <Route path="/stretches" element={<Navigate to="/lichaam" replace />} />
            <Route path="/stretches/:areaId" element={<StretchAreaRedirect />} />
            {/* Old links: the training guide is the sheet "Hoe je het doet", the Garmin guide is under the Garmin connection. */}
            <Route path="/gids" element={<Navigate to="/week" replace />} />
            <Route path="/garmin" element={<Navigate to="/koppelen/horloge" replace />} />
            <Route path="/koppelen/garmin" element={<Navigate to="/koppelen/horloge" replace />} />
            <Route path="/koppelen/horloge" element={<WatchLinkPage />} />
            <Route path="/horloge/datavelden" element={<WatchFieldsPage />} />
            <Route path="/koppelen/macrofactor" element={<MacroFactorImportPage />} />
            <Route path="/bronnen" element={<SourcesPage />} />
            <Route path="/plekken" element={<TrainingSpotsPage />} />
            <Route path="/weer" element={<WeatherPage />} />
            <Route path="/forge" element={<ForgePage />} />
            {/* Strength block: one screen; the old address per step redirects. */}
            <Route path="/forge/krachtblok" element={<StrengthBlockPage />} />
            <Route path="/forge/krachtblok/:stap" element={<StrengthBlockPage />} />
            <Route path="/kracht" element={<Navigate to="/forge" replace />} />
            <Route path="/blessures" element={<Navigate to="/lichaam" replace />} />
            {/* The trek screens belong to a goal that is a trek (engine/goals/journeyAccess.ts). */}
            <Route element={<TrekOnly />}>
              <Route path="/reis" element={<JourneyPage />} />
              <Route path="/reis/paklijst" element={<PackListPage />} />
              <Route path="/etappes" element={<StagesPage />} />
              <Route path="/onderweg" element={<SoloOnTrailPage />} />
              <Route path="/kennis" element={<KnowledgePage />} />
              <Route path="/kennis/:topicId" element={<KnowledgeTopicPage />} />
            </Route>
            {/* An unknown address opens Vandaag, not an empty screen. */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </ErrorBoundary>
        </div>
      </main>
      {offlineNotice && (
        <div role="status" className="fixed inset-x-0 z-50 mx-auto flex max-w-md items-center gap-3 border-t px-4 py-3" style={{ bottom: 'calc(4.5rem + max(var(--edge-bottom), 8px))', background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)' }}>
          <p className="flex-1 text-xs" style={{ color: 'var(--color-ink)' }}>Je bent offline. Deze link opent zodra je weer verbinding hebt. De rest werkt gewoon.</p>
          <button onClick={() => setOfflineNotice(false)} aria-label="Melding sluiten" className="min-h-[44px] min-w-[44px] text-sm" style={{ color: 'var(--color-ink-dim)' }}><Icon name="sluiten" size={20} /></button>
        </div>
      )}
      <SessionPillSlot session={pill} />
      <BottomNav />
      {openSession && (
        <Suspense fallback={null}>
          <ForgeSessionHost />
        </Suspense>
      )}
      <GuidedRunHost />
      <ChangeNotice />
      <FirstAdviceHost ready={mainReady} />
      <UpdatePrompt />
      <UpdatedNotice />
      {/* The Android app: notices on time, self-update and welcome sequence. In the browser they do nothing. */}
      <DeviceNoticesHost />
      <DeviceShellHost />
      <LiveUpdateHost ready={mainReady} />
      {/* Automatic backup: silently to the folder in the app, a card on Vandaag in the browser. */}
      <AutoBackupHost ready={mainReady} />
      <PermissionWelcome ready={mainReady} />
      <CompletionMoment event={celebration} onDismiss={dismissCelebration} />
    </>
  );
}

export default function App() {
  return (
    <AppDataProvider>
      <HashRouter>
        <AppShell />
      </HashRouter>
    </AppDataProvider>
  );
}
