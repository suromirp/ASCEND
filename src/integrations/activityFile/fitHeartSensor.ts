// Which sensor the heart rate of a .fit file came from, out of its list of devices (`device_info`). Numbers from the public
// profile of the format. Only the outcome leaves this file: no serial number, no name.

import type { HeartSensor } from '../../models/activityDetail';
import type { FitMessage } from './fitDecode';

export const DEVICE_INFO = 23;

const TIMESTAMP = 253;
const DEVICE_TYPE = 1;
const MANUFACTURER = 2;
const PRODUCT = 4;
const SOURCE_TYPE = 25;

// Where a device is: 0 and 1 over ANT, 2 and 3 over Bluetooth, 5 is the watch itself.
const ANT = new Set([0, 1]);
const BLUETOOTH = new Set([2, 3]);
const LOCAL = 5;
// The type means something else per source: 10 in the watch is the wrist sensor, 120 over ANT+ and 1 over Bluetooth is a heart rate sensor.
const WRIST_TYPE = 10;
const ANT_HEART = 120;
const BLUETOOTH_HEART = 1;

const GARMIN = 1;
// HRM-Tri, HRM-Run, HRM4-Run, HRM-Dual, HRM-Pro, HRM-Pro Plus, HRM-Fit, HRM 200, HRM 600.
const STRAPS = new Set([1743, 1752, 2327, 3299, 3300, 4130, 4446, 4606, 4607]);
// The running pod: it gives the balance, never a heart rate.
const POD = 2593;
// The short numbers the same straps give over ANT+; they only say so for a heart rate sensor.
const SHORT_STRAPS = new Set([1, 5, 7, 8, 12, 13, 22, 23, 24]);

// A strap that joins later than this did not measure the start, so the list proves nothing about the run. An estimate.
const JOIN_SEC = 300;

const num = (m: FitMessage, field: number): number | undefined => {
  const value = m.fields.get(field);
  return typeof value === 'number' ? value : undefined;
};

/**
 * 'strap' for a known strap that was there from the start, 'wrist' when the watch lists its own sensor and no other. Undefined
 * for a sensor of an unknown make (an arm band is one too) or without a type, a strap that joined late, or no list at all.
 */
export function heartSensorOf(messages: readonly FitMessage[], startSec: number): HeartSensor | undefined {
  let strapAt: number | undefined;
  let firstAt = Infinity;
  let external = false;
  let wrist = false;
  for (const m of messages) {
    if (m.num !== DEVICE_INFO) continue;
    const at = num(m, TIMESTAMP) ?? startSec;
    firstAt = Math.min(firstAt, at);
    const source = num(m, SOURCE_TYPE);
    const type = num(m, DEVICE_TYPE);
    if (source === LOCAL) {
      if (type === WRIST_TYPE) wrist = true;
      continue;
    }
    const heart = (type === ANT_HEART && (source === undefined || ANT.has(source))) || (type === BLUETOOTH_HEART && source !== undefined && BLUETOOTH.has(source));
    // Without a type it can be anything, a strap too, so the list does not prove the wrist.
    const product = num(m, PRODUCT);
    const pod = num(m, MANUFACTURER) === GARMIN && product === POD;
    if (heart || (type === undefined && source !== undefined && !pod)) external = true;
    if (num(m, MANUFACTURER) !== GARMIN || product === undefined) continue;
    if (STRAPS.has(product) || (heart && SHORT_STRAPS.has(product))) strapAt = Math.min(strapAt ?? Infinity, at);
  }
  // Some devices write the whole list at the end: then the time of the strap says nothing about joining late.
  if (strapAt !== undefined) return strapAt <= Math.max(startSec, firstAt) + JOIN_SEC ? 'strap' : undefined;
  return wrist && !external ? 'wrist' : undefined;
}
