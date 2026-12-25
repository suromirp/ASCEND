// Fixed rules on the source of the sheet "Je week tot nu". In the motion levels "Rustig" and "Uit" it stands at its end
// state: the only motion is the slide of `useSheetClose`, and switching to a view does not move.
import { describe, expect, it } from 'vitest';
import sheet from './WeekReview.tsx?raw';
import glance from '../../engine/week/weekGlance.ts?raw';
import hook from '../forge/muscles/useMountainMuscleProposal.ts?raw';
import forgeIntro from '../forge/session/ForgeIntro.tsx?raw';
import notice from '../forge/muscles/MountainMuscleNotice.tsx?raw';

describe('Je week tot nu, the source', () => {
  it('no own movement: only the sheet and the background in and out', () => {
    const anims = new Set(sheet.match(/animate-[a-z-]+/g));
    expect([...anims].sort()).toEqual(['animate-backdrop-in', 'animate-backdrop-out', 'animate-sheet-in', 'animate-sheet-out']);
    expect(sheet).not.toMatch(/transition|@keyframes|requestAnimationFrame/);
  });

  it('the sheet goes through useSheetClose, with ref={sheetRef} and SheetGrip', () => {
    expect(sheet).toContain('useSheetClose(onClose)');
    expect(sheet).toContain('ref={sheetRef}');
    expect(sheet).toContain('<SheetGrip />');
  });

  it('one mint button: Akkoord in the view Voorstel, with Liever niet left of it', () => {
    expect(sheet.match(/<PrimaryButton/g)).toHaveLength(1);
    const rather = sheet.indexOf('>Liever niet</SecondaryButton>');
    const accept = sheet.indexOf('>Akkoord</PrimaryButton>');
    expect(rather).toBeGreaterThan(0);
    expect(accept).toBeGreaterThan(rather);
  });

  it('tokens only, nothing smaller than 12 px, no capitals as formatting', () => {
    expect(sheet + glance).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(sheet).not.toMatch(/uppercase|text-\[(?:[0-9]|1[01])px\]|text-\[0?\.\d+rem\]/);
  });

  it('the line "hard" and the old headers are no longer in the sheet', () => {
    expect(sheet).not.toMatch(/effortLine|Wat telt|weeklyCheckLine|weekSummaryLine/);
    expect(sheet).not.toMatch(/<Eyebrow>Kracht voor de berg/);
  });

  it('no proposal, no row: the row Voorstel is only there with a proposal, as first row', () => {
    expect(sheet).toContain("{muscle.proposal && muscle.text && <SheetRow title={muscle.state === 'done' ? 'Toegevoegd' : 'Voorstel'}");
    expect(sheet.indexOf("'Voorstel'}")).toBeLessThan(sheet.indexOf('title="Je trainingen"'));
  });

  it('no "een paar minuten": the app does not know the duration of the exercise', () => {
    expect(sheet + glance + hook).not.toMatch(/paar minuten/);
  });

  it('no dashes', () => {
    expect(sheet + glance).not.toMatch(/[–—]/);
  });

  it('Forge and the sheet: the same hook and the same week, without own weekStart', () => {
    expect(hook).toContain('const weekStart = muscleProposalWeek(todayISO());');
    expect(forgeIntro).not.toMatch(/weekStart/);
    expect(notice).toContain('useMountainMuscleProposal({ onlyFor })');
    expect(sheet).toContain('useMountainMuscleProposal({ active: reviewShowsMuscleProposal(review.weekStart, today) })');
  });

  it('one version of the words: Forge and the sheet show the same layers from muscleNoticeText', () => {
    for (const field of ['name', 'where', 'how', 'why', 'after', 'done']) {
      expect(sheet).toContain(`muscle.text.${field}}`);
      expect(notice).toContain(`text.${field}}`);
    }
    expect(sheet).toContain('sub={muscle.text.name}');
    // What makes the count less certain is on the screen, in the sheet and in Forge.
    for (const field of ['unknown', 'forgeName']) {
      expect(sheet).toContain(`{muscle.text.${field} &&`);
      expect(notice).toContain(`{text.${field} &&`);
    }
    // After Akkoord the sheet is named like the row.
    expect(sheet).toContain("title={view === 'proposal' && muscle.state === 'done' ? 'Toegevoegd' : VIEW_TITLE[view]}");
    expect(sheet + notice).not.toMatch(/staat erin|Weghalen kan later|Eerst een voorstel/);
  });
});
