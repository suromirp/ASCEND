import { settingsText } from '../../text/settings';
import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../../components/core/icons';
import { SkyBand } from '../../components/core/SkyBand';
import { SettingsAdjustedContext, SettingsAdvancedContext, SettingsJumpContext } from '../../components/settings/jumpContext';
import { useSettingsFacts } from '../../components/settings/useSettingsFacts';
import { useFlashOnMount, useJumpState } from '../../components/settings/jump';
import type { GroupProps } from '../../components/settings/groups/types';
import { ForgeGroup } from '../../components/settings/groups/ForgeGroup';
import { PlanningGroup } from '../../components/settings/groups/PlanningGroup';
import { AppGroup } from '../../components/settings/groups/AppGroup';
import { BodyAndWatchGroup } from '../../components/settings/groups/BodyAndWatchGroup';
import { GoalGroup } from '../../components/settings/groups/GoalGroup';
import { GuidesGroup } from '../../components/settings/groups/GuidesGroup';
import { ShownGroup } from '../../components/settings/groups/ShownGroup';
import { GroupReset } from '../../components/settings/AdviceReset';
import { adjustedRows } from '../../engine/settings/settingsAvailability';
import { loadSettingsHelp } from '../../data/settingsHelpKeys';
import { ADJUSTED_ROW, OLD_PAGE_IDS, PAGE_ROWS, SETTINGS_ROOT, isAdvancedRow, isSettingsPageId, placementOf, settingsAdvancedRoute, settingsPageRoute, settingsPageTitle, type SettingPlacement, type SettingsPageId } from '../../data/settingsLayout';

// Which content belongs to which group. An unknown group goes to the overview.
const GROUPS: Record<SettingsPageId, ComponentType<GroupProps>> = {
  planning: PlanningGroup,
  forge: ForgeGroup,
  lichaam: BodyAndWatchGroup,
  app: AppGroup,
  doel: GoalGroup,
  'laat-zien': ShownGroup,
  gidsen: GuidesGroup,
};

// One group: back link, title and rows. A jump (search or link) scrolls to the row and highlights it, and opens its
// sheet if it has one. An unknown group goes to the overview.
export function SettingsGroupPage({ advanced = false, page }: { advanced?: boolean; page?: SettingsPageId }) {
  const { groep } = useParams();
  const group = page ?? groep;
  const location = useLocation();
  const jumpPlace = jumpPlaceOf(location.state);
  // "Wat je zelf veranderde" is on the overview.
  if (jumpPlace?.row === ADJUSTED_ROW) return <Navigate replace to={SETTINGS_ROOT} state={location.state} />;
  // A group that is gone forwards to the one that took over, or to where the row is now.
  const takenOver = group ? OLD_PAGE_IDS[group] : undefined;
  if (takenOver) return <Navigate replace to={(advanced ? settingsAdvancedRoute : settingsPageRoute)(jumpPlace?.page ?? takenOver)} state={location.state} />;
  if (!isSettingsPageId(group)) return <Navigate replace to={SETTINGS_ROOT} />;
  // The advanced page exists only where the group has rows for it.
  if (advanced && PAGE_ROWS[group].advanced.length === 0) return <Navigate replace to={settingsPageRoute(group)} />;
  // A jump to a row that moved to another page follows it, keeping the jump.
  if (jumpPlace && !jumpPlace.link && jumpPlace.page !== group) return <Navigate replace to={settingsPageRoute(jumpPlace.page)} state={location.state} />;
  // A jump to an advanced row goes to that page, keeping the jump.
  const jumpRow = jumpPlace?.row;
  if (!advanced && jumpRow && isAdvancedRow(group, jumpRow)) return <Navigate replace to={settingsAdvancedRoute(group)} state={location.state} />;
  return <GroupPageInner id={group} advanced={advanced} />;
}

function jumpPlaceOf(state: unknown): SettingPlacement | undefined {
  const raw = state && typeof state === 'object' ? (state as { jumpTo?: unknown }).jumpTo : undefined;
  if (typeof raw !== 'string') return undefined;
  const id = raw.replace(/^instelling-/, '');
  return placementOf(id);
}

function GroupPageInner({ id, advanced }: { id: SettingsPageId; advanced: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const jump = useJumpState();
  const { facts, reload } = useSettingsFacts();
  // The help behind the info button does not load at app start; preload it on a settings page.
  useEffect(() => { loadSettingsHelp().catch(() => {}); }, []);
  // A link to a choice now inside a row's sheet (old row ids) goes to that row and opens it; a jump to a normal row
  // highlights it.
  const place = jump.jumpTo ? placementOf(jump.jumpTo.replace(/^instelling-/, '')) : undefined;
  const target = place && place.page === id ? place.row : jump.jumpTo;
  const [sheet, setSheet] = useState<string | null>(target && (jump.openSheet || place?.sheet) ? target : null);
  const Content = GROUPS[id];

  useFlashOnMount(target);
  const adjusted = useMemo(() => adjustedRows(facts.settings, id), [facts.settings, id]);

  return (
    <SettingsJumpContext.Provider value={{ target }}>
      <div className="st-page animate-page-in">
        <SkyBand variant="low" gear={false}>
          <button type="button" className="st-back" onClick={() => (advanced ? (location.key !== 'default' ? navigate(-1) : navigate(settingsPageRoute(id), { replace: true })) : navigate(SETTINGS_ROOT))}>
            <Icon name="terug" size={20} />
            {advanced ? settingsPageTitle(id) : 'Instellingen'}
          </button>
          <h1 className="st-title">{advanced ? settingsText.groups.advanced : settingsPageTitle(id)}</h1>
        </SkyBand>
        {jump.reason && <p className="st-hint" style={{ marginLeft: 0, marginRight: 0 }} role="status">{jump.reason}</p>}
        <SettingsAdjustedContext.Provider value={adjusted}>
          <SettingsAdvancedContext.Provider value={{ page: id, onAdvanced: advanced }}>
            <Content facts={facts} reload={reload} sheet={sheet} setSheet={setSheet} />
          </SettingsAdvancedContext.Provider>
        </SettingsAdjustedContext.Provider>
        {!advanced && <GroupReset page={id} facts={facts} />}
      </div>
    </SettingsJumpContext.Provider>
  );
}
