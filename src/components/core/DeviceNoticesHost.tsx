import { heartRateByDay } from '../../engine/body/heartAnchors';
import { resolveIntensityCounting } from '../../engine/settings/intensitySettings';
import { useKeyFocus } from './useKeyFocus';
import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { morningNoticeSchedule, nextWeekNoticeAt, resolveDeviceNotices, weekNoticeSchedule, weekNoticeText } from '../../engine/core/deviceNotices';
import { creatineSchedule, resolveCreatine } from '../../engine/core/creatine';
import { buildWeekReview } from '../../engine/week/weekReview';
import { plannedByIdOf } from '../../engine/history/logDay';
import { morningFromMinutes, resolveOverviews } from '../../engine/settings/overviewSettings';
import { notificationPort, syncTimedNotices } from '../../integrations/notifications';
import { mondayOfWeek, toISODate, todayISO } from '../../utils/dates';
import { EveningNoticeHost } from '../today/EveningNoticeHost';
import { noticeWeatherFor } from '../../engine/weather/dayWeather';
import { inDutch } from '../../text/language';

// What comes and when is decided in engine/core/deviceNotices.ts. This passes it on after a change and when the app
// opens again. In the browser the layer below does nothing. Notices are in Dutch, whatever the language of the app.
export function DeviceNoticesHost() {
  const { settings, plannedSessions, sessionLogs, templates, program, planChangeLog, openDraftId, weather } = useAppData();
  const { heartRate, heartRateHistory, zoneAnswers } = settings;
  const keyFocus = useKeyFocus();
  const navigate = useNavigate();
  const port = notificationPort();
  const notices = resolveDeviceNotices(settings);
  const haptics = settings.haptics !== false;
  const counting = resolveIntensityCounting(settings);

  const creatine = resolveCreatine(settings);
  // Training days move with the planning; the key keeps a render from scheduling again.
  const creatineKey = JSON.stringify([creatine, creatine.mode === 'training' ? plannedSessions.map((p) => [p.scheduledDate, p.status, p.templateId]) : [], settings.illnessEpisodes]);

  // The week review of the week that holds the coming Sunday.
  const weekText = useMemo(() => {
    if (!port.timed || !notices.week) return null;
    const sunday = toISODate(nextWeekNoticeAt(new Date(), notices.weekTime));
    const weekStart = mondayOfWeek(sunday);
    return inDutch(() => weekNoticeText(buildWeekReview({ weekStart, plannedById: plannedByIdOf(plannedSessions), plannedSessions, logs: sessionLogs, templates, program, planChangeLog, asOf: todayISO(), illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, openDraft: openDraftId, weeklyChecks: settings.weeklyHealthChecks, heartRate: heartRateByDay({ heartRate, heartRateHistory, zoneAnswers }), intensityCounting: counting, keyFocus })));
  }, [openDraftId, keyFocus, port.timed, notices.week, notices.weekTime, plannedSessions, sessionLogs, templates, program, planChangeLog, settings.illnessEpisodes, settings.leavePeriods, settings.weeklyHealthChecks, heartRate, heartRateHistory, zoneAnswers, counting]);

  // The weather goes into a notice that is scheduled ahead, so a new forecast schedules the notices again.
  const forecast = notices.morning.weather ? weather.forecast : undefined;
  const morningKey = JSON.stringify([notices.morning, resolveOverviews(settings.overviews).morningCheckIn, morningFromMinutes(settings.overviews), (settings.morningCheckIns ?? []).map((c) => c.date).slice(-3), forecast?.fetchedAt]);

  useEffect(() => {
    if (!port.timed) return;
    const plan = () => {
      const now = new Date();
      const morning = morningNoticeSchedule({
        now,
        enabled: notices.morning.enabled,
        time: notices.morning.time,
        morningFromMinutes: morningFromMinutes(settings.overviews),
        checkInOn: resolveOverviews(settings.overviews).morningCheckIn,
        checkedIn: (settings.morningCheckIns ?? []).map((c) => c.date),
        haptics,
        weatherFor: (date, at) => inDutch(() => noticeWeatherFor(forecast, date, at)),
      });
      const week = weekNoticeSchedule({ now, enabled: notices.week, time: notices.weekTime, text: weekText, haptics });
      const reminders = inDutch(() => creatineSchedule({ now, ...creatine, planned: plannedSessions, templateById: new Map(templates.map((t) => [t.id, t])), episodes: settings.illnessEpisodes }));
      void syncTimedNotices(port, [...morning, ...(week ? [week] : []), ...reminders]).catch(() => undefined);
    };
    // A series of changes in a row has to schedule only once.
    const timer = window.setTimeout(plan, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') plan();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // `morningKey` sums up the morning and `creatineKey` the reminder; the lists themselves would schedule again on every render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [port, morningKey, notices.week, notices.weekTime, weekText, haptics, creatineKey]);

  useEffect(() => port.onTap((link) => navigate(link.replace(/^#/, '') || '/')), [port, navigate]);

  // The notice of the evening before has its own number and exists only in the app.
  return port.timed ? <EveningNoticeHost port={port} /> : null;
}
