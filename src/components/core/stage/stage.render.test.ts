// @vitest-environment happy-dom
import { createElement as h, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChoicePills } from './ChoicePills';
import { HeroCard } from './HeroCard';
import { FactRow, OpenRow, RowValue, StepperRow, SwitchRow } from './rows';
import { Stage } from './Stage';
import { StageBar } from './StageBar';
import { useOverlayA11y } from '../useOverlayA11y';
import { useSheetClose } from '../../../utils/useSheetClose';
import { DataTile, HalfTiles, ListTile, NoteTile, ValueTile } from './tiles';

afterEach(cleanup);

const hero = h(HeroCard, { label: 'Het voorstel', value: { number: 3, unit: 'keer per week' }, caption: '60 minuten per keer.' });
function openStage(props: Partial<ComponentProps<typeof Stage>> = {}) {
  const onClose = vi.fn();
  const all = { eyebrow: 'Kracht', title: 'Nieuw krachtblok', hero, bar: h(StageBar, { main: { label: 'Akkoord', onClick: vi.fn() } }), closing: false, onClose, ...props };
  return { onClose, all, ...render(h(Stage, all, h(NoteTile, { children: 'Een regel.' }))) };
}

describe('the stage', () => {
  it('is one dialog named after its title, and close and Escape both ask the caller', () => {
    const { getByRole, onClose } = openStage();
    const dialog = getByRole('dialog', { name: 'Nieuw krachtblok' });
    fireEvent.click(getByRole('button', { name: 'Sluiten' }));
    // useOverlayA11y turns Escape into a click on the layer itself.
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('a tap on the content never closes it', () => {
    const { getByText, onClose } = openStage();
    fireEvent.click(getByText('Een regel.'));
    fireEvent.click(getByText('60 minuten per keer.'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('while an answer is being saved nothing closes it', () => {
    const { getByRole, onClose } = openStage({ busy: true, onBack: vi.fn() });
    expect((getByRole('button', { name: 'Sluiten' }) as HTMLButtonElement).disabled).toBe(true);
    expect((getByRole('button', { name: 'Terug' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows back and the strip only when the caller has them', () => {
    const plain = openStage();
    expect(plain.queryByRole('button', { name: 'Terug' })).toBeNull();
    expect(plain.queryByRole('img')).toBeNull();
    cleanup();
    const onBack = vi.fn();
    const { getByRole } = openStage({ onBack, step: { at: 2, of: 5 } });
    expect(getByRole('img', { name: 'Scherm 2 van 5' }).children).toHaveLength(5);
    fireEvent.click(getByRole('button', { name: 'Terug' }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('another screen starts at its top; a new render of the same screen stays where it is', () => {
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollTo').mockImplementation(() => undefined);
    const { all, rerender } = openStage({ screen: 'one' });
    scroll.mockClear();
    rerender(h(Stage, { ...all, screen: 'one' }));
    expect(scroll).not.toHaveBeenCalled();
    rerender(h(Stage, { ...all, screen: 'two' }));
    expect(scroll).toHaveBeenCalledOnce();
    scroll.mockRestore();
  });

  it('another screen takes the focus to its title, the first one does not', () => {
    const { all, rerender, getByRole } = openStage({ screen: 'two', title: 'Rug', onBack: vi.fn() });
    expect(document.activeElement).toBe(document.body);
    getByRole('button', { name: 'Terug' }).focus();
    rerender(h(Stage, { ...all, screen: 'one', title: 'Je blok is klaar', onBack: undefined }));
    expect(document.activeElement?.textContent).toBe('Je blok is klaar');
  });

  it('a real Escape closes it once, and not while it is busy', async () => {
    const onClose = vi.fn();
    const Host = ({ busy }: { busy: boolean }) => {
      useOverlayA11y();
      const { closing, requestClose } = useSheetClose(onClose, 0, () => !busy);
      return h(Stage, { eyebrow: 'Kracht', title: 'Rug', hero, bar: null, closing, onClose: requestClose, busy });
    };
    const { rerender, getByRole } = render(h(Host, { busy: true }));
    fireEvent.keyDown(getByRole('dialog'), { key: 'Escape' });
    await new Promise((r) => setTimeout(r, 20));
    expect(onClose).not.toHaveBeenCalled();
    rerender(h(Host, { busy: false }));
    fireEvent.keyDown(getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it('a digit in the title is never in the display face', () => {
    const { getByRole } = openStage({ title: 'Blok 2 staat' });
    expect(getByRole('heading', { name: 'Blok 2 staat' }).querySelector('.font-sans')?.textContent).toBe('2');
  });
});

describe('the hero card', () => {
  it('keeps a number and its unit on one line, in Inter', () => {
    const { getByText } = render(hero);
    const line = getByText('3').parentElement!;
    expect(line.textContent).toBe('3keer per week');
    expect(line.className).toContain('whitespace-nowrap');
    expect(line.className).not.toContain('font-display');
  });

  it('shows a word, a sentence, a state and counts', () => {
    const { getByText, rerender } = render(h(HeroCard, { value: { word: 'Gelijk' } }));
    expect(getByText('Gelijk').className).toContain('font-display');
    rerender(h(HeroCard, { label: 'Lat Pulldown', labelEnd: '3 januari', value: { sentence: 'Een kwart boven je start' } }));
    expect(getByText('3 januari')).toBeTruthy();
    expect(getByText('Een kwart boven je start')).toBeTruthy();
    rerender(h(HeroCard, { value: { state: 'Te weinig gemeten' } }));
    expect(getByText('Te weinig gemeten').className).not.toContain('font-display');
    rerender(h(HeroCard, { value: { counts: [{ label: 'Omhoog', value: 3 }, { label: 'Omlaag', value: 0 }] } }));
    expect(getByText('Omhoog').nextElementSibling?.textContent).toBe('3');
    expect(getByText('0').style.color).toBe('var(--color-ink-dim)');
  });
});

describe('the tiles and rows', () => {
  it('two halves, a state in place of a number, and a caption that warns', () => {
    const { getByText } = render(h(HalfTiles, { children: [
      h(ValueTile, { key: 1, label: 'Weken getraind', value: 6, unit: 'van 8', caption: '2 weken stil', warn: true }),
      h(ValueTile, { key: 2, label: 'Verwachte tijd', state: 'Komt na je testloop' })] }));
    expect(getByText('2 weken stil').style.color).toBe('var(--color-warning)');
    expect(getByText('Komt na je testloop')).toBeTruthy();
  });

  it('a list with a fact, a value that went down and a word', () => {
    const { getByText } = render(h(ListTile, { title: 'Per groep', children: [
      h(FactRow, { key: 1, title: 'Borst', sub: 'Chest Press', end: h(RowValue, { value: '−2,5', unit: 'kg', icon: 'gedaald', warn: true }) }),
      h(FactRow, { key: 2, title: 'Kuit', end: h(RowValue, { word: 'Gelijk', icon: 'min' }) }),
    ] }));
    expect(getByText('−2,5').closest('[style*="--color-ink"]')).toBeTruthy();
    expect(getByText('Gelijk')).toBeTruthy();
  });

  it('the whole switch row is the switch', () => {
    const onChange = vi.fn();
    const { getByRole } = render(h(SwitchRow, { title: 'Lichte week', sub: 'Minder sets', checked: true, onChange }));
    const row = getByRole('switch');
    expect(row.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(row);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('an open row shows its content only when open', () => {
    const onToggle = vi.fn();
    const { getByRole, queryByText, rerender } = render(h(OpenRow, { title: 'Nadruk', value: 'Rug', open: false, onToggle, children: 'De keuzes' }));
    expect(queryByText('De keuzes')).toBeNull();
    fireEvent.click(getByRole('button'));
    expect(onToggle).toHaveBeenCalledOnce();
    rerender(h(OpenRow, { title: 'Nadruk', value: 'Rug', open: true, onToggle, children: 'De keuzes' }));
    expect(getByRole('button').getAttribute('aria-expanded')).toBe('true');
    expect(queryByText('De keuzes')).toBeTruthy();
  });

  it('a stepper is off at the end of its range', () => {
    const onMore = vi.fn();
    const { getByRole } = render(h(DataTile, { title: 'Je week', rows: h(StepperRow, { title: 'Keer per week', value: 2, onMore, lessLabel: 'Minder trainingen', moreLabel: 'Meer trainingen' }) }));
    expect((getByRole('button', { name: 'Minder trainingen' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(getByRole('button', { name: 'Meer trainingen' }));
    expect(onMore).toHaveBeenCalledOnce();
  });
});

describe('the pills', () => {
  const options = [{ value: 'back', label: 'Rug', advised: true }, { value: 'none', label: 'Geen nadruk' }];

  it('nothing is chosen until someone chooses, and the advice says so in words', () => {
    const onChange = vi.fn();
    const { getAllByRole, getByRole } = render(h(ChoicePills<string>, { label: 'Nadruk', options, value: undefined, onChange }));
    expect(getAllByRole('button').map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
    expect(getByRole('button', { name: /Rug.*advies/ })).toBeTruthy();
    fireEvent.click(getByRole('button', { name: 'Geen nadruk' }));
    expect(onChange).toHaveBeenCalledWith('none');
  });

  it('the chosen pill has a check, so colour is not the only sign', () => {
    const { getByRole } = render(h(ChoicePills<string>, { label: 'Nadruk', options, value: 'none', onChange: vi.fn() }));
    expect(getByRole('button', { name: 'Geen nadruk' }).querySelector('svg')).toBeTruthy();
    expect(getByRole('button', { name: /Rug/ }).querySelector('svg')).toBeNull();
  });
});

describe('the button bar', () => {
  it('has one or two buttons, and what went wrong takes the place of the line', () => {
    const yes = vi.fn();
    const no = vi.fn();
    const bar = { main: { label: 'Akkoord', onClick: yes }, other: { label: 'Liever niet', onClick: no }, line: 'Vanaf maandag 3 keer kracht.' };
    const { getByText, getByRole, queryByText, rerender } = render(h(StageBar, bar));
    fireEvent.click(getByText('Akkoord'));
    fireEvent.click(getByText('Liever niet'));
    expect([yes.mock.calls.length, no.mock.calls.length]).toEqual([1, 1]);
    rerender(h(StageBar, { ...bar, alert: 'Er ging iets mis.' }));
    expect(getByRole('alert').textContent).toBe('Er ging iets mis.');
    expect(queryByText('Vanaf maandag 3 keer kracht.')).toBeNull();
  });
});
