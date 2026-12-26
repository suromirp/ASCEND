// One line under the weather for a hill, stair or mountain training: a nearby slope with a link
// to openstreetmap.org. Nothing without a place, network or answer. The first time a short card
// asks whether ASCEND may search and says what goes to OpenStreetMap and Open-Meteo. The line never changes the
// plan.

import { useEffect, useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { showHillsNearby } from '../../engine/settings/overviewSettings';
import { terrainLine, terrainWishOn, type TerrainLine } from '../../engine/route/nearbyTerrain';
import { getNearbyTerrain, grantTerrainConsent, hasTerrainConsent, refreshNearbyTerrain } from '../../storage/route/nearbyTerrain';
import { TextButton } from '../core/TextButton';
import { Icon } from '../core/icons';
import { OfferTile } from '../today/briefing/PanelParts';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { briefingText } from '../../text/briefing';

const ASK = 'Zoeken naar een helling of trap in de buurt? Daarvoor gaat je plek, afgerond op ongeveer een kilometer, naar OpenStreetMap en naar Open-Meteo (hoogte van heuvels). ASCEND zoekt ook water en bos, voor een route. Er gaat geen naam of adres mee.';

// `tile`: as a block of the panel of the Briefing, with the full list of what goes where behind the i.
export function HillsNearbyLine({ template, date, className = '', tile = false }: { template: SessionTemplate; date: string; className?: string; tile?: boolean }) {
  const { settings, updateSettings } = useAppData();
  const place = settings.homeLocation;
  const lat = place?.lat;
  const lon = place?.lon;
  const wish = terrainWishOn(template, date, settings.leavePeriods);
  const wanted = showHillsNearby(settings.overviews) && lat !== undefined && lon !== undefined && wish !== undefined;
  const [consent, setConsent] = useState<boolean | undefined>();
  const [line, setLine] = useState<TerrainLine | undefined>();
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    void hasTerrainConsent().then((ok) => {
      if (alive) setConsent(ok);
    });
    return () => {
      alive = false;
    };
  }, [wanted]);

  useEffect(() => {
    if (!wanted || !consent || lat === undefined || lon === undefined) return;
    let alive = true;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    // Offline, an earlier saved result for this place stays usable.
    const found = offline ? getNearbyTerrain({ name: '', lat, lon }) : refreshNearbyTerrain({ name: '', lat, lon });
    void found.then((t) => {
      if (alive) setLine(terrainLine(template, t, wish));
    });
    return () => {
      alive = false;
    };
  }, [wanted, consent, lat, lon, template, wish]);

  if (!wanted || consent === undefined) return null;

  const grant = () => { void grantTerrainConsent().then(() => setConsent(true)); };
  const refuse = () => void updateSettings({ overviews: { ...settings.overviews, hillsNearby: false } });
  if (!consent && tile) {
    const { hills } = briefingText;
    return (
      <>
        <OfferTile name="helling" icon="locatie" title={hills.title} decline={hills.decline} accept={hills.accept} onDecline={refuse} onAccept={grant} onInfo={() => setMore(true)}><p>{hills.line}</p></OfferTile>
        {more && <TodaySheet eyebrow={template.name} title={hills.title} onClose={() => setMore(false)}><p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{ASK}</p></TodaySheet>}
      </>
    );
  }
  if (!consent) {
    return (
      <div className={`flex flex-col ${className}`}>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          {ASK}
        </p>
        <div className="flex flex-wrap gap-x-4">
          <TextButton size="xs" onClick={grant}>Ja, zoek</TextButton>
          <TextButton size="xs" tone="dim" onClick={refuse}>Liever niet</TextButton>
        </div>
      </div>
    );
  }

  if (!line) return null;
  return (
    <p className={`${tile ? 'text-sm' : 'text-xs'} leading-snug ${className}`} style={{ color: 'var(--color-ink-dim)' }}>
      {line.text}{' '}
      <a href={line.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center underline underline-offset-2" style={{ color: 'var(--color-ink-dim)' }}>
        {line.linkLabel}<Icon name="buiten" size={14} className="ml-1 inline align-[-2px]" />
      </a>
    </p>
  );
}
