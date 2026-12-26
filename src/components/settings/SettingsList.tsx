import { settingsText } from '../../text/settings';
import { Fragment, useContext, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { settingsAdvancedRoute } from '../../data/settingsLayout';
import { settingsAnchor } from '../../data/settingsAnchor';
import { haptics } from '../../utils/haptics';
import { Icon } from '../core/icons';
import { AdjustedTag, AutoTag, Eyebrow, InfoButton, ToggleVisual } from '../core/ui';
import { InfoSheet } from './Sheet';
import { SettingsAdjustedContext, SettingsAdvancedContext } from './jumpContext';
import './settings.css';

// The building blocks of the settings, without logic: the pages pass the values, which come from
// engine/settings/settingsSummary.ts.

// A word with a hyphen ("back-up") goes to the next line whole.
const unbroken = (title: string): ReactNode =>
  title.includes('-') ? title.split(' ').map((word, i) => <Fragment key={i}>{i > 0 && ' '}{word.includes('-') ? <span className="whitespace-nowrap">{word}</span> : word}</Fragment>) : title;

export function SettingsList({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`st-list ${className}`}>{children}</div>;
}

// Rows that are advanced go in `advanced`. `advancedIds` holds their ids, so a jump to one of them can go to the
// page "Fijn afstellen".
export function SettingsSection({
  title,
  children,
  advanced,
  advancedTitles,
}: {
  title?: string;
  children: ReactNode;
  advanced?: ReactNode;
  // The titles of what is on the page "Fijn afstellen", in one line below the row.
  advancedTitles?: string;
}) {
  const navigate = useNavigate();
  const { page, onAdvanced } = useContext(SettingsAdvancedContext);
  // On the page "Fijn afstellen" itself: only the advanced rows, without a heading.
  if (onAdvanced) return advanced ? <><div className="st-eyebrow-gap" /><SettingsList>{advanced}</SettingsList></> : null;
  return (
    <>
      {title ? <div className="st-eyebrow"><Eyebrow>{title}</Eyebrow></div> : <div className="st-eyebrow-gap" />}
      <SettingsList>
        {children}
        {advanced && page && (
          <>
            <button type="button" className="st-more" data-row="geavanceerd" onClick={() => navigate(settingsAdvancedRoute(page))}>
              <span>{settingsText.groups.advanced}</span>
              <Icon name="verder" size={16} />
            </button>
            {advancedTitles && <p className="st-more-titles">{advancedTitles}</p>}
          </>
        )}
      </SettingsList>
    </>
  );
}

export type RowKind = 'nav' | 'toggle' | 'static' | 'danger';

export interface SettingsRowProps {
  // The anchor is instelling-<id>, where possible with the same id as in data/settingsIndex.ts.
  id: string;
  title: string;
  kind?: RowKind;
  value?: ReactNode;
  // One line at most: a fact or a source, never an explanation.
  sub?: string;
  // ASCEND keeps this itself: the small label "auto".
  auto?: boolean;
  // Not set or off: the value is dimmed.
  dim?: boolean;
  dot?: 'ok' | 'no' | 'gold' | 'warn';
  // The key of an explanation in data/settingsHelp.ts.
  info?: string;
  onClick?: () => void;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  // The chevron stays as an empty column, so the values line up.
  noChevron?: boolean;
  // A group row on the overview: the name in the display font.
  group?: boolean;
  // For a row that is dimmed as a whole.
  off?: boolean;
  // Lights up for a moment: the gear on a tab points at the group of that tab.
  highlight?: boolean;
  // A search result: the title over the full width, below it the group (`sub`) on the left and the value on the right.
  result?: boolean;
}

// One setting. The whole row is the tap target: a button lies over the row, with the InfoButton next to it and not
// inside it. The height is 52 px, 68 px with a second line and 72 px for a group.
export function SettingsRow(props: SettingsRowProps) {
  const { id, title, kind = 'nav', value, sub, auto, dim, dot, info, onClick, checked, onChange, noChevron, group, off, highlight, result } = props;
  const [help, setHelp] = useState(false);
  const adjusted = useContext(SettingsAdjustedContext).has(id);
  const toggle = kind === 'toggle';
  const hasValue = value !== undefined && value !== null && value !== '';
  const classes = [
    'st-row',
    toggle ? 'toggle' : 'go',
    sub ? 'two' : '',
    group ? 'grp' : '',
    kind === 'danger' ? 'danger' : '',
    off ? 'off' : '',
    highlight ? 'flash' : '',
    result ? 'result' : '',
  ].filter(Boolean).join(' ');
  const label = (hasValue && typeof value === 'string' ? `${title}, ${value}` : title) + (adjusted ? ', aangepast' : '');
  return (
    <div className={classes} id={settingsAnchor(id)} data-row={id}>
      {toggle ? (
        <button
          type="button"
          role="switch"
          aria-checked={!!checked}
          aria-label={adjusted ? `${title}, aangepast` : title}
          className="st-hit"
          onClick={() => {
            haptics.tap();
            onChange?.(!checked);
          }}
        />
      ) : kind !== 'static' ? (
        <button type="button" className="st-hit" aria-label={label} onClick={onClick} />
      ) : null}
      <span className="t">
        <span className="st-title-text">{unbroken(title)}</span>
        {info && (
          <span className="info-slot">
            <InfoButton compact label={`Uitleg: ${title}`} onClick={() => setHelp(true)} />
          </span>
        )}
        {adjusted && toggle && <AdjustedTag hidden />}
      </span>
      {sub && <span className="s st-num">{sub}</span>}
      {toggle ? (
        <span className="sw"><ToggleVisual checked={!!checked} /></span>
      ) : (
        <>
          {(hasValue || auto || dot || adjusted) && (
            <span className={`v${dim ? ' dim' : ''}`}>
              {auto && <AutoTag />}
              {adjusted && <AdjustedTag hidden={kind !== 'static'} />}
              {dot && <span className={`st-dot ${dot}`} aria-hidden="true" />}
              {hasValue && <span className="st-num">{value}</span>}
            </span>
          )}
          <span className="chev">{kind !== 'static' && !noChevron && <Icon name="verder" size={16} />}</span>
        </>
      )}
      {help && info && <InfoSheet helpKey={info} onClose={() => setHelp(false)} />}
    </div>
  );
}

// A row with a number field on the right. The field is the tap target; the row is no button.
export function SettingsFieldRow({ id, title, info, children }: { id: string; title: string; info?: string; children: ReactNode }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="st-row field" id={settingsAnchor(id)} data-row={id}>
      <span className="t">
        <span className="st-title-text">{unbroken(title)}</span>
        {info && (
          <span className="info-slot">
            <InfoButton compact label={`Uitleg: ${title}`} onClick={() => setHelp(true)} />
          </span>
        )}
      </span>
      <span className="v">{children}</span>
      {help && info && <InfoSheet helpKey={info} onClose={() => setHelp(false)} />}
    </div>
  );
}

// An empty state in a list: one sentence and at most one button.
export function SettingsEmpty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="st-empty">
      <p>{text}</p>
      {action}
    </div>
  );
}
