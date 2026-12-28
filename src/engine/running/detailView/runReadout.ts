import type { RunDetail } from '../../../models/runDetail';
import { runDetailText } from '../../../text/runDetail';
import { formatNumberNL } from '../../../utils/number';
import { isNum } from '../../../utils/guards';
import type { HeartRateSettings } from '../../body/heartRateZones';
import { formatPace } from '../aerobicTrend';
import { hrZoneOf, type RunTotals } from './detailLines';
import { clock } from './detailText';
import { runGainTotal } from './headline';
import { pieceBetween, type RunPiece, type RunSpot } from './runPieces';

// The numbers at the top: of the whole run, of the piece you chose, or of the spot under your finger.

export interface ReadCell {
  key: 'place' | 'pace' | 'heart' | 'height' | 'time';
  value: string;
  unit?: string;
  label: string;
}

/** What you look at. `name` replaces the distance, for a numbered kilometre or block. */
export type ReadSubject =
  | { kind: 'whole'; totals: RunTotals }
  | { kind: 'piece'; piece: RunPiece; label: string; name?: string; timed?: boolean }
  | { kind: 'spot'; spot: RunSpot; sec: number };

const t = runDetailText.read;

/** Four at most. The time stands there when it is the point, or when heart rate or height is missing. */
export function runReadout(rd: RunDetail, subject: ReadSubject, hr: HeartRateSettings | undefined): ReadCell[] {
  const whole = subject.kind === 'whole' ? pieceBetween(rd.kms, 0, rd.totalM) : undefined;
  const at = subject.kind === 'spot' ? subject.spot : subject.kind === 'piece' ? subject.piece : whole;
  const pace = subject.kind === 'whole' ? (subject.totals.km > 0 ? subject.totals.sec / subject.totals.km : undefined) : at?.paceSecKm;
  const km = subject.kind === 'whole' ? subject.totals.km : (subject.kind === 'spot' ? subject.spot.distM : subject.piece.distanceM) / 1000;
  const named = subject.kind === 'piece' ? subject.name : undefined;
  const out: ReadCell[] = [
    {
      key: 'place',
      value: named ?? formatNumberNL(km, subject.kind === 'spot' ? 1 : 2),
      ...(named ? {} : { unit: 'km' }),
      label: subject.kind === 'whole' ? t.total : subject.kind === 'spot' ? t.here : subject.label,
    },
  ];
  if (isNum(pace)) out.push({ key: 'pace', value: formatPace(pace), unit: '/km', label: t.pace });
  const bpm = at?.hr;
  if (isNum(bpm)) {
    const zone = hrZoneOf(bpm, hr);
    out.push({ key: 'heart', value: String(Math.round(bpm)), label: zone ? `${t.heart}, ${runDetailText.zone[zone]}` : t.heart });
  }
  const timed = subject.kind === 'piece' && !!subject.timed;
  if (subject.kind === 'spot') {
    if (isNum(subject.spot.altitudeM)) out.push({ key: 'height', value: String(Math.round(subject.spot.altitudeM)), unit: 'm', label: t.height });
  } else if (!timed) {
    const gain = subject.kind === 'whole' ? runGainTotal(rd) : subject.piece.gainM;
    if (gain !== undefined) out.push({ key: 'height', value: `${gain >= 0.5 ? '+' : ''}${Math.round(gain)}`, unit: 'm', label: t.up });
  }
  const sec = subject.kind === 'whole' ? subject.totals.sec : subject.kind === 'spot' ? subject.sec : subject.piece.sec;
  if (out.length < 4 && isNum(sec)) out.push({ key: 'time', value: clock(sec), label: t.time });
  return out;
}
