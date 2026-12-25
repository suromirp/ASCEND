import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { kindChoices } from '../../engine/week/kindChoice';
import { KindGroups } from './KindGroups';

const { templates } = buildDefaultProgramData();

describe('Andere soort names its two groups on screen', () => {
  it('a visible heading Rustig and Stevig, not only a label for a screen reader', () => {
    const groups = kindChoices({ templateId: 'tpl_easy_run' }, templates);
    const html = renderToStaticMarkup(createElement(KindGroups, { groups, onPick: () => undefined }));
    expect(html).toContain('>Rustig</div>');
    expect(html).toContain('>Stevig</div>');
  });
});
