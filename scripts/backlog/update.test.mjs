// The check of the backlog (a fixed code per item, no duplicates) and update.mjs, which moves an item after "Done: I-<n>"
// to "Recently live". Made-up text, no real git.
import { describe, it, expect } from 'vitest';
import { archive, checkBacklog, updateBacklog, codesFrom, dayMonth } from './update.mjs';

function block(text, heading) {
  const lines = text.split('\n');
  const from = lines.findIndex((r) => r.startsWith(`## ${heading}`));
  const until = lines.findIndex((r, i) => i > from && r.startsWith('## '));
  return lines.slice(from + 1, until < 0 ? undefined : until);
}

const rightBacklog = [
  '# Backlog',
  '',
  '## Inbox',
  'Highest code: I-6.',
  '- [I-1] First point: open',
  '- [I-3] Group:',
  '  - [I-4] Part of the group',
  '',
  '## Later (findings by helpers)',
  '- [I-5] (1 dec, Warden) A finding',
  '',
  '## Recently live',
  '- [I-6] Live (20 December, abc1234)',
  '',
].join('\n');
const rightArchive = '# Backlog archive\n\n## Recently live archive\n- [I-2] Old (1 November, abc1235)\n';
/** The notices after one replacement in the backlog that is right. */
const noticesAfter = (from, to) => {
  expect(rightBacklog).toContain(from);
  return checkBacklog(rightBacklog.replace(from, to), rightArchive);
};

// The real backlog is in suromirp/ascend-admin; its workflow runs this check there on every change.
describe('backlog: the check of the real file', () => {
  it('is silent on a backlog that is right', () => {
    expect(checkBacklog(rightBacklog, rightArchive)).toEqual([]);
  });

  it('asks a code of every line in the Inbox and Later, also of a part of a group', () => {
    expect(noticesAfter('- [I-1] First', '- First')).toEqual(['Inbox: no code [I-n]: - First point: open']);
    expect(noticesAfter('  - [I-4] Part', '  - Part')).toEqual(['Inbox: no code [I-n]: - Part of the group']);
    expect(noticesAfter('- [I-5] (1', '- (1').join('\n')).toContain('Later: no code [I-n]');
  });

  it('reports a code that is used twice, also when the other one is live or in the archive', () => {
    expect(noticesAfter('[I-4]', '[I-1]')).toEqual(['Code used twice: I-1']);
    expect(noticesAfter('[I-4]', '[I-6]')).toEqual(['Code used twice: I-6']);
    expect(noticesAfter('[I-4]', '[I-2]')).toEqual(['Code used twice: I-2']);
  });

  it('checks the highest code at the top of the Inbox, and that it is there', () => {
    expect(noticesAfter('Highest code: I-6.', 'Highest code: I-5.')).toEqual(['"Highest code" at the top of the Inbox should be I-6.']);
    expect(noticesAfter('Highest code: I-6.\n', '')).toHaveLength(1);
  });

  it('asks a date of every item in Later, for the three week expiry date', () => {
    expect(noticesAfter('(1 dec, Warden) ', '')).toEqual(['Later: no date: - [I-5] A finding']);
  });

  it('reports an empty list, a renamed heading and a wrong order', () => {
    expect(noticesAfter('- [I-5] (1 dec, Warden) A finding\n', '')).toContain('Later has no items.');
    for (const heading of ['## Inbox', '## Later (findings', '## Recently live']) {
      expect(noticesAfter(heading, '## Something')).toEqual([`No heading "${heading}" in the backlog.`]);
    }
    const [top, inbox, later, live] = rightBacklog.split(/(?=^## )/m);
    expect(checkBacklog([top, later, inbox, live].join(''), rightArchive)).toEqual(['Later comes before the Inbox.']);
  });

  it('reports an archive without its headings and a Recently live with nothing to archive', () => {
    expect(checkBacklog(rightBacklog, rightArchive.replace('## Recently live archive', '## Old'))).toEqual(['The archive has lost a heading.']);
    expect(noticesAfter('- [I-6] Live (20 December, abc1234)\n', '').join('\n')).toContain('Nothing under Recently live can be archived.');
  });
});

describe('backlog:update', () => {
  const madeUp = [
    '# Backlog',
    '',
    '## Inbox',
    'Highest code: I-5.',
    '- [I-1] First point (owner, 1 January): with an explanation that goes along.',
    '- [I-2] Second point: still open',
    '- [I-3] Group (reports):',
    '  - [I-4] A. First part: done',
    '  - [I-5] B. Second part: open',
    '  May: a loose line under the group.',
    '',
    '## Recently live',
    '- Old point without a code.',
    '',
    '## Later',
    '- [I-9] Is not in the Inbox.',
  ].join('\n');

  const commits = [
    { hash: 'aaaaaaa1111111', date: '2026-11-14T22:30:00Z', message: 'Something else\n\nDone: I-1' },
    { hash: 'bbbbbbb2222222', date: '2026-11-15T09:00:00Z', message: 'Together\n\nDone: I-4, I-3 and I-9\nI-2 does not belong here' },
  ];

  it('reads codes from a Done line, also several on one line, and from the older Klaar', () => {
    expect(codesFrom('x\n\nDone: I-4, I-3 and I-9')).toEqual([4, 3, 9]);
    expect(codesFrom('x\nklaar: I-2')).toEqual([2]);
    expect(codesFrom('A point I-7 in the text without Done')).toEqual([]);
  });

  it('moves an item with date and short commit, in Amsterdam time', () => {
    expect(dayMonth('2026-11-14T23:30:00Z')).toBe('15 November');
    const r = updateBacklog(madeUp, commits);
    expect(r.moved.map((v) => v.code)).toEqual([1, 4, 3]);
    const live = block(r.text, 'Recently live');
    expect(live).toContain('- [I-1] First point (14 November, aaaaaaa)');
    expect(live).toContain('- [I-4] A. First part (15 November, bbbbbbb)');
    expect(block(r.text, 'Inbox').join('\n')).toContain('- [I-2] Second point: still open');
    expect(block(r.text, 'Inbox').join('\n')).not.toContain('[I-1]');
  });

  it('takes the sub-items and the loose line along with a group, and lets a sub-item go only alone', () => {
    const r = updateBacklog(madeUp, commits);
    const inbox = block(r.text, 'Inbox').join('\n');
    expect(inbox).not.toContain('[I-5]');
    expect(inbox).not.toContain('May: a loose line');
    const alone = updateBacklog(madeUp, [{ hash: 'ccccccc3333333', date: '2026-11-15T09:00:00Z', message: 'Done: I-4' }]);
    const rest = block(alone.text, 'Inbox').join('\n');
    expect(rest).toContain('May: a loose line');
    expect(rest).toContain('[I-5]');
    expect(rest).not.toContain('[I-4]');
  });

  it('skips a code that is not in the Inbox and leaves other headings alone', () => {
    const r = updateBacklog(madeUp, commits);
    expect(r.skipped.map((o) => o.code)).toEqual([9]);
    expect(block(r.text, 'Later')).toEqual(['- [I-9] Is not in the Inbox.']);
  });

  it('is idempotent: a second run changes nothing', () => {
    const first = updateBacklog(madeUp, commits);
    const second = updateBacklog(first.text, commits);
    expect(second.text).toBe(first.text);
    expect(second.moved).toEqual([]);
  });
});

describe('backlog:update with two lists (Inbox and Later)', () => {
  const twoLists = [
    '# Backlog',
    '',
    '## Inbox',
    'Highest code: I-7.',
    '- [I-1] From the owner',
    '- [I-2] Also from the owner',
    '',
    '## Later (findings by helpers)',
    'Explanation.',
    '- [I-5] Finding by Warden (1 december, Warden, Mag)',
    '- [I-6] Group of a helper:',
    '  - [I-7] Part of the group',
    '',
    '## Recently live',
    '- [I-233] The weather of the whole day at a glance (01 december, e85b135)',
    '- [I-240] Forge without a fixed programme (01 december, 76a9a6c)',
    '',
    '## For later (owner, future)',
    '- [I-9] Is not in an open list.',
  ].join('\n');

  const commits = [
    { hash: 'aaaaaaa1111111', date: '2026-12-02T09:00:00Z', message: 'Owner\n\nDone: I-1' },
    { hash: 'bbbbbbb2222222', date: '2026-12-03T09:00:00Z', message: 'Finding\n\nDone: I-5, I-7' },
  ];

  it('moves an item from Later to Recently live and leaves the Inbox in place', () => {
    const r = updateBacklog(twoLists, commits);
    expect(r.moved.map((v) => v.code)).toEqual([1, 5, 7]);
    const live = block(r.text, 'Recently live').join('\n');
    expect(live).toContain('- [I-5] Finding by Warden (03 December, bbbbbbb)');
    expect(block(r.text, 'Inbox').join('\n')).toContain('[I-2]');
    const later = block(r.text, 'Later (findings').join('\n');
    expect(later).not.toContain('[I-5]');
    expect(later).toContain('[I-6]');
    expect(later).not.toContain('[I-7]');
  });

  it('does not touch step items already under Recently live, not even with a new step commit', () => {
    const step = [{ hash: 'ddddddd4444444', date: '2026-12-04T09:00:00Z', message: 'Step\n\nDone: I-233, I-240' }];
    const r = updateBacklog(twoLists, step);
    expect(r.moved).toEqual([]);
    expect(r.skipped.map((o) => o.code)).toEqual([233, 240]);
    expect(r.text).toBe(twoLists);
  });

  it('is idempotent and leaves a list outside Inbox and Later alone', () => {
    const first = updateBacklog(twoLists, [...commits, { hash: 'eeeeeee5555555', date: '2026-12-05T09:00:00Z', message: 'Done: I-9' }]);
    expect(first.skipped.map((o) => o.code)).toEqual([9]);
    expect(block(first.text, 'For later')).toEqual(['- [I-9] Is not in an open list.']);
    expect(updateBacklog(first.text, commits).text).toBe(first.text);
  });
});

describe('backlog:update archives Recently live after two weeks', () => {
  const text = [
    '## Recently live',
    '- [I-3] New (20 december, abc1234)',
    '- [I-2] On the edge (7 december, abc1235)',
    '  - line added later',
    '- [I-1] Old (6 december, abc1236)',
    '  - one more line with the old point',
    '- Old note without a date',
    '',
    '## Later',
    '- [I-9] Stays.',
  ].join('\n');
  const now = new Date('2026-12-21T10:00:00Z');

  it('leaves recent items in place and moves the rest, with the lines below them', () => {
    const r = archive(text, '', now);
    expect(r.moved).toBe(3);
    expect(block(r.text, 'Recently live').filter(Boolean)).toEqual(['- [I-3] New (20 december, abc1234)', '- [I-2] On the edge (7 december, abc1235)', '  - line added later']);
    expect(r.archive).toContain('## Recently live archive\n- [I-1] Old (6 december, abc1236)\n  - one more line with the old point\n- Old note without a date\n');
    expect(block(r.text, 'Later')).toEqual(['- [I-9] Stays.']);
  });

  it('is idempotent and puts new lines at the top of the archive', () => {
    const first = archive(text, '', now);
    const second = archive(first.text, first.archive, now);
    expect(second.text).toBe(first.text);
    expect(second.archive).toBe(first.archive);
    const later = archive(first.text, first.archive, new Date('2027-01-10T10:00:00Z'));
    expect(later.archive.indexOf('[I-3]')).toBeLessThan(later.archive.indexOf('[I-1]'));
  });

  it('reads a date that lies ahead as one from the year before', () => {
    const r = archive('## Recently live\n- [I-1] Last year (28 december, abc1234)\n', '', new Date('2027-01-05T10:00:00Z'));
    expect(r.moved).toBe(0);
    const english = archive('## Recently live\n- [I-1] Last year (28 November, abc1234)\n', '', new Date('2027-01-05T10:00:00Z'));
    expect(english.moved).toBe(1);
    const far = archive('## Recently live\n- [I-1] Last year (28 november, abc1234)\n', '', new Date('2027-01-05T10:00:00Z'));
    expect(far.moved).toBe(1);
  });
});
