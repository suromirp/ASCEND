// Forge on a locked phone: decides when its own screen covers everything and keeps the live notification right. Both
// only exist in the Android app.

import { useEffect, useRef } from 'react';
import { exerciseArt } from '../../../../data/exerciseArt';
import { thumbFrame } from '../../../../engine/forge/exercises/exerciseArtThumb';
import { lockNotice, lockSet } from '../../../../engine/forge/session/lockScreen';
import { progress } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import type { LockShows } from '../../../../engine/settings/forgeLockSetting';
import { forgeLock, type AboveLock } from '../../../../integrations/forgeLock';
import { forgeLockText } from '../../../../text/forgeLock';
import { loadedDrawing } from '../../../../utils/exerciseArtLoader';
import { useRestOver } from '../useNow';
import { ForgeLockScreen, type ForgeLockScreenProps } from './ForgeLockScreen';

const PICTURE_PX = 192;

export function ForgeLock({ on: training, shows, locked, onLocked, ...props }: { on: boolean; shows: LockShows; locked: boolean; onLocked: (locked: boolean) => void } & Omit<ForgeLockScreenProps, 'unlock' | 'restOver' | 'aside'>) {
  const { workout, activeRef, rest, startedAt } = props;
  const on = training && shows === 'screen';
  const standing = useRef<AboveLock | undefined>(undefined);
  const restOver = useRestOver(rest?.endsAt, progress(workout).done);
  useEffect(() => {
    if (!on) return;
    const above = forgeLock()?.above(onLocked);
    standing.current = above;
    return () => {
      above?.stop();
      onLocked(false);
    };
  }, [on, onLocked]);

  // Only once you train, so that looking at a training puts nothing on your lock screen.
  const live = training && shows !== 'off' && startedAt !== null && workout.length > 0;
  const notice = live ? JSON.stringify(lockNotice(workout, activeRef, rest?.endsAt ?? restOver)) : undefined;
  const exerciseId = live ? lockSet(workout, activeRef)?.ex.exerciseId : undefined;
  useEffect(() => {
    if (notice !== undefined) forgeLock()?.show({ ...JSON.parse(notice), channel: forgeLockText.notice.channel, picture: exerciseId && drawn(exerciseId) });
  }, [notice, exerciseId]);
  useEffect(() => (live ? () => forgeLock()?.hide() : undefined), [live]);

  return on && locked ? <ForgeLockScreen {...props} unlock={async () => (await forgeLock()?.unlock()) ?? true} restOver={restOver} aside={() => standing.current?.aside()} /> : null;
}

/** The drawing of the exercise as a small png, as base64. Undefined while it has not been loaded. */
function drawn(exerciseId: string): string | undefined {
  const slug = exerciseArt(exerciseId)?.slug;
  const drawing = slug ? loadedDrawing(slug) : undefined;
  const frame = drawing && thumbFrame(drawing);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PICTURE_PX;
  const ctx = frame && canvas.getContext('2d');
  if (!ctx) return undefined;
  const [x, y, w, h] = frame.viewBox;
  const scale = (PICTURE_PX * 0.84) / Math.max(w, h);
  const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name);
  ctx.fillStyle = token('--color-surface');
  ctx.fillRect(0, 0, PICTURE_PX, PICTURE_PX);
  ctx.translate(PICTURE_PX / 2, PICTURE_PX / 2);
  ctx.scale(scale, scale);
  ctx.translate(-x - w / 2, -y - h / 2);
  ctx.fillStyle = token('--color-ink');
  ctx.fill(new Path2D(frame.d), 'evenodd');
  return canvas.toDataURL('image/png').split(',')[1];
}
