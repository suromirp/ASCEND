// The bridge to the widget on the home screen: WidgetBridgePlugin.java keeps the summary of today in the app's own
// preferences and refreshes the widget. Nothing leaves the device.

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { WidgetSummary } from '../engine/today/widgetSummary';

interface WidgetBridgePlugin {
  set(summary: { date: string; title: string; minutes: number; kind: string; done: boolean; tomorrow: string; tomorrowRest: boolean }): Promise<void>;
}

let plugin: WidgetBridgePlugin | undefined;
let lastWritten = '';

/** Writes only when the summary changed, and only in the Android app. */
export function writeWidgetSummary(summary: WidgetSummary): void {
  if (!Capacitor.isNativePlatform()) return;
  const payload = { date: summary.date, title: summary.title, minutes: summary.minutes ?? 0, kind: summary.kind, done: !!summary.done, tomorrow: summary.tomorrow ?? '', tomorrowRest: !!summary.tomorrowRest };
  const key = JSON.stringify(payload);
  if (key === lastWritten) return;
  lastWritten = key;
  try {
    plugin ??= registerPlugin<WidgetBridgePlugin>('WidgetBridge');
    void plugin.set(payload).catch(() => {
      lastWritten = '';
    });
  } catch {
    lastWritten = '';
  }
}
