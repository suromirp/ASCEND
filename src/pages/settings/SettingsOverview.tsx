import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AdjustedSheet } from '../../components/settings/AdviceReset';
import { useAdviceReset } from '../../components/settings/useAdviceReset';
import { SummaryRow } from '../../components/settings/groups/SummaryRow';
import { rowShown } from '../../components/settings/groups/rowShown';
import { Eyebrow } from '../../components/core/ui';
import { usePageState } from '../../components/core/usePageState';
import { Icon } from '../../components/core/icons';
import { SkyBand } from '../../components/core/SkyBand';
import { SettingsList, SettingsRow } from '../../components/settings/SettingsList';
import { useSettingsFacts } from '../../components/settings/useSettingsFacts';
import { jumpRoute, normalizeJumpTarget, useJumpState } from '../../components/settings/jump';
import { SETTINGS_INDEX } from '../../data/settingsIndex';
import { ADJUSTED_ROW, SETTINGS_PAGES, placementOf, settingsPageRoute, settingsPageTitle, type SettingsPageId } from '../../data/settingsLayout';
import { noteFor } from '../../engine/settings/settingsDefs/derive';
import { strengthTrainingOn } from '../../engine/forge/program/strengthTraining';
import { searchSettings } from '../../engine/settings/settingsSearch';
import { settingAvailabilityOnPage } from '../../engine/settings/settingsAvailability';
import { groupSummary } from '../../engine/settings/summary/summaryGroups';
import { searchResultValue } from '../../engine/settings/settingsSummary';
import { backupSpoken, directionStatus, statusCells } from '../../engine/settings/settingsStatus';
import { isOutOfSight } from '../../engine/settings/fixedSettings';
import { visibleInSearch } from '../../engine/goals/journeyAccess';

const MAX_RESULTS = 10;

// The settings overview: the standing in three boxes, search, what you changed yourself, the five groups, the page
// with every switch and the guides, each with a true value and line.
export function SettingsOverview() {
  const navigate = useNavigate();
  const jump = useJumpState();
  const { facts } = useSettingsFacts();
  const [query, setQuery] = usePageState('query', '');

  // An old link (`instelling-forge`) finds its group and forwards. The adjusted choices are on this page itself.
  const legacy = normalizeJumpTarget(jump.jumpTo);
  const [adjustedOpen, setAdjustedOpen] = useState(legacy?.row === ADJUSTED_ROW);
  // Lives here and not in the sheet, so the proposal and the outcome stay when the sheet is closed.
  const advice = useAdviceReset();
  if (legacy && legacy.row !== ADJUSTED_ROW) {
    return <Navigate replace to={settingsPageRoute(legacy.page)} state={{ jumpTo: legacy.row, openSheet: legacy.sheet || jump.openSheet }} />;
  }

  const [phase, goal, backup] = statusCells({
    today: facts.today,
    position: facts.position,
    goal: facts.goal ?? facts.raceGoal ?? null,
    lastExportedAt: facts.settings.lastExportedAt,
    ...(facts.noGoal ? { direction: directionStatus(facts.settings, facts.today) } : {}),
  });
  const searching = query.trim().length > 0;
  const results = searching ? searchSettings(query, visibleInSearch(SETTINGS_INDEX, facts.trekGoal === true).filter((i) => !isOutOfSight(i.id, facts.settings)).map((i) => ({ ...i, note: noteFor(i.id, strengthTrainingOn(facts.settings)) }))).slice(0, MAX_RESULTS) : [];
  // The gear on a tab passes `from`: that tab's group lights up.
  const highlighted: SettingsPageId[] = jump.from === '/week' ? ['planning'] : jump.from === '/' ? ['app'] : [];

  function open(page: SettingsPageId, row: string, sheet?: boolean, reason?: string) {
    const r = jumpRoute(page, { jumpTo: row, openSheet: sheet, reason });
    navigate(r.to, { state: r.state });
  }

  return (
    <div className="st-page st-home animate-page-in">
      <SkyBand variant="low" gear={false}>
        <Eyebrow>Meer</Eyebrow>
        <h1 className="st-title">Instellingen</h1>
      </SkyBand>

      <div className="st-status">
        {[phase, goal, backup].map((c) => (
          <button
            key={c.key}
            type="button"
            className={`st-cell${c.attention ? ' attn' : ''}${c.dim ? ' dim' : ''}`}
            aria-label={c.key === 'backup' ? backupSpoken(facts.settings.lastExportedAt, facts.today) : `${c.label}: ${c.value}, ${c.detail}`}
            onClick={() => open(c.target.page, c.target.row, c.target.sheet)}
          >
            <span className="k">{c.label}</span>
            <span className="v st-num">{c.value}</span>
            <span className="d st-num">
              {c.attention && <span className="st-dot gold" aria-hidden="true" />}
              {c.detail}
            </span>
          </button>
        ))}
      </div>

      <div className="st-search">
        <label>
          <span className="sr-only">Zoek in de instellingen</span>
          <Icon name="zoeken" size={20} />
          <input
            id="settings-search"
            type="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Zoek, bijvoorbeeld horloge"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {searching ? (
        results.length > 0 ? (
          <>
            <div className="st-eyebrow"><Eyebrow>{results.length === 1 ? '1 resultaat' : `${results.length} resultaten`}</Eyebrow></div>
            <SettingsList>
              {results.map(({ item }) => {
                const placement = placementOf(item.id);
                if (!placement) return null;
                const availability = settingAvailabilityOnPage(item.id, facts);
                // A setting that is absent now says why; a tap goes to the row that fixes it.
                if (!availability.available) {
                  const parent = placementOf(availability.parent);
                  return (
                    <SettingsRow
                      key={item.id}
                      id={`zoek-${item.id}`}
                      title={item.title}
                      result
                      sub={availability.reason}
                      value="Verborgen"
                      dim
                      onClick={() => (parent ? open(parent.page, parent.row, parent.sheet, availability.reason) : open(placement.page, placement.row, placement.sheet, availability.reason))}
                    />
                  );
                }
                // The setting's own value, not that of the row its sheet opens in.
                const value = searchResultValue(item.id, facts);
                return (
                  <SettingsRow
                    key={item.id}
                    id={`zoek-${item.id}`}
                    title={item.title}
                    result
                    sub={item.id === ADJUSTED_ROW ? 'Instellingen' : settingsPageTitle(placement.page)}
                    value={placement.link ? undefined : value.text}
                    dim={value.dim}
                    onClick={() => (item.id === ADJUSTED_ROW ? setAdjustedOpen(true) : placement.link && item.route ? navigate(item.route) : open(placement.page, placement.row, placement.sheet, placement.link ? item.note : undefined))}
                  />
                );
              })}
            </SettingsList>
          </>
        ) : (
          <>
            <div className="st-eyebrow"><Eyebrow>Niets gevonden</Eyebrow></div>
            <SettingsList>
              <div className="st-empty"><p>Probeer horloge, gewicht of back-up.</p></div>
            </SettingsList>
          </>
        )
      ) : (
        <>
          {rowShown(ADJUSTED_ROW, facts) && (
            <>
              <div className="st-eyebrow-gap" />
              <SettingsList>
                <SummaryRow id="aangepast" title="Wat je zelf veranderde" facts={facts} onClick={() => setAdjustedOpen(true)} />
              </SettingsList>
            </>
          )}
          {(['groups', 'shown', 'guides'] as const).map((part) => (
            <div key={part}>
              <div className="st-eyebrow-gap" />
              <SettingsList>
                {SETTINGS_PAGES.filter((p) => p.part === part).map((p) => {
                  const g = groupSummary(p.id, facts);
                  return (
                    <SettingsRow
                      key={p.id}
                      id={`groep-${p.id}`}
                      title={p.title}
                      group
                      highlight={highlighted.includes(p.id)}
                      sub={g.sub}
                      value={g.value}
                      dim={g.dim}
                      dot={g.dot}
                      onClick={() => navigate(settingsPageRoute(p.id))}
                    />
                  );
                })}
              </SettingsList>
            </div>
          ))}
        </>
      )}
      {advice.note && <p className="st-hint" role="status">{advice.note}</p>}
      {adjustedOpen && <AdjustedSheet facts={facts} advice={advice} onClose={() => setAdjustedOpen(false)} />}
      {advice.impact}

      {!searching && (
        <p className="st-foot">
          Versie <span className="st-num">{facts.buildLabel}</span>
          <br />
          Train. Progress. Explore. Ascend.
        </p>
      )}
    </div>
  );
}
