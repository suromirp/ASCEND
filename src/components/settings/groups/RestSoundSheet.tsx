import { Fragment, useState } from 'react';
import { CHOICES } from '../../../data/settingsChoices';
import { listenNotice, REST_SOUND_GROUPS, type RestSound, type RestVolume } from '../../../engine/settings/restSounds';
import { restAlertChannels, restVibrationFor } from '../../../engine/settings/restVibration';
import type { RestAlert } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import { haptics } from '../../../utils/haptics';
import { playRestBell } from '../../../utils/restBell';
import { Eyebrow } from '../../core/ui';
import { Icon } from '../../core/icons';
import { TextButton } from '../../core/TextButton';
import { Sheet } from '../Sheet';

// A choice is saved and leaves the sheet open, so you can go on listening. Luister plays the sound at your volume and,
// with vibration on, the rhythm. A new Luister stops the previous one; the bell of a rest that is under way just goes
// on.
export function RestSoundSheet({
  value,
  volume,
  alert,
  onPick,
  onClose,
}: {
  value: RestSound;
  volume: RestVolume;
  alert: RestAlert;
  onPick: (sound: RestSound) => void;
  onClose: () => void;
}) {
  const def = CHOICES.rustgeluid;
  // What Luister says when it did not sound as chosen, below the heading of that sound.
  const [notice, setNotice] = useState<{ sound: RestSound; text: string } | null>(null);
  const option = (v: RestSound) => def.options.find((o) => o.value === v);

  const listen = (sound: RestSound) => {
    setNotice(null);
    if (restAlertChannels(alert).vibrate) haptics.pattern(restVibrationFor(sound, 'set'));
    void playRestBell(sound, { volume, preview: true }).then((outcome) => {
      const text = listenNotice(outcome);
      setNotice(text ? { sound, text } : null);
    });
  };

  return (
    <Sheet eyebrow={def.group} title={def.title} line={def.line} onClose={onClose}>
      {REST_SOUND_GROUPS.map((group) => (
        <Fragment key={group.title}>
          <div className="st-eyebrow"><Eyebrow>{group.title}</Eyebrow></div>
          <div className="st-list" role="radiogroup" aria-label={`${def.title}: ${group.title}`}>
            {group.sounds.map((sound) => {
              const o = option(sound);
              if (!o) return null;
              const on = sound === value;
              return (
                <div key={sound} className="st-listen">
                  <button type="button" role="radio" aria-checked={on} className="st-opt" onClick={() => onPick(sound)}>
                    <span>
                      <span className="l">
                        {o.label}
                        {sound === def.advice && <span className="st-tag">Advies</span>}
                      </span>
                      <span className="n st-num">{o.note}</span>
                    </span>
                    <span className="ck">{on && <Icon name="gedaan" size={24} />}</span>
                  </button>
                  <TextButton tone="dim" className="st-listen-btn" aria-label={`Luister naar ${o.label}`} onClick={() => listen(sound)}>
                    Luister
                  </TextButton>
                </div>
              );
            })}
          </div>
          {notice && group.sounds.includes(notice.sound) && <p className="st-hint warn" role="status">{notice.text}</p>}
        </Fragment>
      ))}
    </Sheet>
  );
}
