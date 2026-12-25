import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { SPORT_LABEL, SPORT_LIST, type Sport } from '../../../engine/history/sports';
import { applyClothingFeedback, hasClothingAdjust, MAX_ADJUST_C, readClothingAdjust } from '../../../engine/weather/clothingFeedback';
import { resolveOverviews } from '../../../engine/settings/overviewSettings';
import { isMyLocation } from '../../../engine/weather/weatherLocation';
import { Icon } from '../../core/icons';
import { useEffect, useState } from 'react';
import { noticeProblemText, type NoticeSupport } from '../../../engine/body/morningNotice';
import { readNoticeSupport } from '../../../utils/morningNotice';
import { ChoiceSheet, Sheet, SheetButtons } from '../Sheet';
import { SettingsList } from '../SettingsList';

type PlaceChoice = 'follow' | 'fixed';

// The place for the weather: your location (a place named "Mijn locatie", updated when you open the app) or a fixed
// place. What goes to the weather service is always a place rounded to about a kilometre. Choosing a place happens on
// the Weer page.
export function PlaceSheet({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { settings, updateSettings } = useAppData();
  const o = resolveOverviews(settings.overviews);
  const place = settings.homeLocation;
  const follows = isMyLocation(place) && o.weatherFollowsLocation;

  function pick(v: PlaceChoice) {
    if (v === 'follow') {
      if (isMyLocation(place)) void updateSettings({ overviews: { ...settings.overviews, weatherFollowsLocation: true } });
      else navigate('/weer');
      return;
    }
    void updateSettings({ overviews: { ...settings.overviews, weatherFollowsLocation: false } });
    if (!place) navigate('/weer');
  }

  return (
    <>
      <ChoiceSheet<PlaceChoice>
        eyebrow="De app"
        title="Plaats voor het weer"
        options={[
          { value: 'follow', label: 'Volgt je locatie', note: 'Afgerond op een kilometer' },
          { value: 'fixed', label: 'Vaste plaats', note: place && !isMyLocation(place) ? place.name : 'Blijft zoals je koos' },
        ]}
        value={follows ? 'follow' : 'fixed'}
        advice="follow"
        helpKey="plaats"
        keepOpen
        onPick={pick}
        onClose={onClose}
        footer={
          <>
            <p className="st-hint" style={{ marginLeft: 0 }}>
              {follows ? 'Zonder toestemming van je telefoon blijft de laatste plek staan.' : place ? `Het weer is voor ${place.name}.` : 'Er is nog geen plaats gekozen.'}
            </p>
            <div className="st-btns">
              <button type="button" className="st-btn" onClick={() => navigate('/weer')}>{follows ? 'Plaats opnieuw bepalen' : 'Andere plaats kiezen'}</button>
            </div>
          </>
        }
      />
    </>
  );
}

const SPORTS: Sport[] = SPORT_LIST;

// What ASCEND learned from your taps after an outdoor training, per sport.
export function ClothingSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const adjust = readClothingAdjust(settings.clothingAdjust);
  // Adjusting it yourself works like a tap after an outdoor training: the first tap is one degree, the next ones half
  // a degree.
  const nudge = (sport: Sport, feel: 'too_warm' | 'too_cold') => {
    const next = applyClothingFeedback(settings.clothingAdjust, sport, feel);
    void updateSettings({ clothingAdjust: Object.keys(next).length ? next : undefined });
  };
  return (
    <Sheet eyebrow="De app" title="Kleding bijstellen" line="Geleerd van je tikken na een buitentraining. Je kunt het hier ook zelf bijstellen." onClose={onClose}>
      <SettingsList>
        {SPORTS.map((s) => {
          const v = adjust[s] ?? 0;
          const atMax = v >= MAX_ADJUST_C;
          const atMin = v <= -MAX_ADJUST_C;
          return (
            <div key={s} className="st-row step">
              <span className="t"><span className="st-title-text">{SPORT_LABEL[s]}</span></span>
              <span className="v" style={{ pointerEvents: 'auto' }}>
                <button type="button" className="st-step" aria-label={`${SPORT_LABEL[s]}: warmer kleden`} disabled={atMin} onClick={() => nudge(s, 'too_cold')}>
                  <Icon name="min" size={18} />
                </button>
                <span className="st-num" style={{ minWidth: 84, textAlign: 'center', color: v ? 'var(--color-ink)' : undefined }}>
                  {v ? `${String(Math.abs(v)).replace('.', ',')}° ${v > 0 ? 'lichter' : 'warmer'}` : 'Standaard'}
                </span>
                <button type="button" className="st-step" aria-label={`${SPORT_LABEL[s]}: lichter kleden`} disabled={atMax} onClick={() => nudge(s, 'too_warm')}>
                  <Icon name="plus" size={18} />
                </button>
              </span>
            </div>
          );
        })}
      </SettingsList>
      <p className="st-hint">Min is warmer kleden, plus is lichter kleden. De eerste tik is een graad, daarna een halve.</p>
      <div className="st-btns">
        <button type="button" className="st-btn" disabled={!hasClothingAdjust(settings.clothingAdjust)} onClick={() => void updateSettings({ clothingAdjust: undefined })}>
          Terug naar de standaard
        </button>
      </div>
    </Sheet>
  );
}

// Why the morning notice does not work. The row itself only has room for one short line. Without background work you
// get the question when you open the app.
export function NoticeInfoSheet({ support, failure, onClose }: { support: NoticeSupport | undefined; failure?: 'denied' | 'no_background' | 'sync_refused'; onClose: () => void }) {
  // The permission may just have changed: the phone itself is the source.
  const [live, setLive] = useState(support);
  useEffect(() => {
    let alive = true;
    void readNoticeSupport().then((v) => alive && setLive(v)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const text = noticeProblemText(live, failure);
  return (
    <Sheet eyebrow="De app" title="Ochtendvraag" onClose={onClose}>
      {(close) => (
        <>
          <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-ink)' }} role="status">{text}</p>
          <SheetButtons>
            <button type="button" className="st-btn" onClick={close}>Begrepen</button>
          </SheetButtons>
        </>
      )}
    </Sheet>
  );
}
