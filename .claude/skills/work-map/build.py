#!/usr/bin/env python3
"""Werkkaart of ASCEND: makes werkkaart.json for the dashboard (skill work-map).

Usage (from the repository, after git fetch origin):
  python3 -I .claude/skills/work-map/build.py --repo . --stand <stand.json> --uit <werkkaart.json> [--admin <dir>]

Reads:
- coordinator/owner.md in a checkout of suromirp/ascend-admin (--admin, default /home/user/ascend-admin):
  Question for you, Broken or stuck, Just live.
- the backlog in that checkout: the titles under ## Inbox.
- git (origin/main and the branches of the builders): the last five on main, which files a builder changes.
- docs/work-briefs/*.md and src/: the map of the app (topics, files, imports).
- stand.json, written by the hourly task from list_sessions and the last deploy:
  {"bouwers": [{"titel": "Sherpa StairMaster en wandelen in bpm",   # title of the session
                "bucket": "working|completed|blocked|review_ready|failed",  # status_bucket without its prefix
                "bijgewerkt": "2026-11-15T09:39:34Z",               # updated_at
                "samenvatting": "...",                              # post_turn_summary.recent_action, otherwise task_summary
                "vraag": "...",                                     # post_turn_summary.needs_action, or leave out
                "branch": "claude/stairmaster-bpm"}],               # optional: otherwise taken from the summary
   "deploy": {"status": "groen|rood|bezig", "commit": "dd2952a"}}
  Only sessions with tag ascend:builder that are not archived.
No personal data: the script is in the public repository.
"""
import argparse, datetime, json, os, re, subprocess, tempfile
from collections import Counter, defaultdict

def git(repo, *args, check=True, env=None):
    r = subprocess.run(['git', '-C', repo, *args], capture_output=True, text=True, env=env)
    if check and r.returncode != 0:
        raise RuntimeError(r.stderr.strip())
    return r.stdout

def block(text, heading, level='## '):
    m = re.search(r'^' + re.escape(level + heading) + r'[^\n]*\n(.*?)(?=^## |\Z)', text, re.S | re.M)
    return m.group(1) if m else ''

def plain(t):
    t = re.sub(r'`([^`]*)`', r'\1', t)
    t = re.sub(r'\*\*([^*]*)\*\*', r'\1', t)
    return t.replace('—', ',').replace('–', '-').strip()

# owner.md

def questions(text):
    out = []
    for m in re.finditer(r'^### (.+?)\n(.*?)(?=^### |\Z)', block(text, 'Question for you'), re.S | re.M):
        v = {'titel': plain(m.group(1)), 'keuzes': '', 'zonder': '', 'sinds': ''}
        for line in m.group(2).splitlines():
            r = re.match(r'- (Choices|Without an answer|Since):\s*(.*)', line.strip())
            if r:
                v[{'Choices': 'keuzes', 'Without an answer': 'zonder', 'Since': 'sinds'}[r.group(1)]] = plain(r.group(2))
        out.append(v)
    return out

def bullets(text):
    return [plain(l.strip()[2:]) for l in text.splitlines() if l.strip().startswith('- ')]

def net_live(text):
    out = []
    for m in re.finditer(r'^### (.+?)\n(.*?)(?=^### |\Z)', block(text, 'Just live'), re.S | re.M):
        for p in bullets(m.group(2)):
            out.append({'wanneer': plain(m.group(1)), 'tekst': p})
    return out

# Backlog

def inbox(backlog):
    out = []
    for line in block(backlog, 'Inbox').splitlines():
        if line.startswith('- '):
            t = re.sub(r'^\[I-\d+\]\s*', '', plain(line[2:]))
            title = re.split(r'\s[(]|:\s', t, maxsplit=1)[0].strip().rstrip('.')
            out.append({'titel': shorten(title, 80)})
    return out

# Builders

def step_of(b, live):
    if live:
        return 'live'
    return {'working': 'bouwen', 'blocked': 'vast', 'failed': 'vast'}.get(b.get('bucket', ''), 'controle')

def clean(t):
    """Ordinary language: without commit hashes, branch names and loose brackets."""
    t = re.sub(r'\b(?:at|op|in|commit|commits)?\s*\b[0-9a-f]{7,40}\b', '', t or '', flags=re.I)
    t = re.sub(r'\s*(?:op|on|naar|to)?\s*claude/[A-Za-z0-9._-]+', '', t)
    t = re.sub(r'\(\s*[,;]?\s*\)', '', t)
    if t.count('(') != t.count(')'):
        t = t.replace('(', '').replace(')', '')
    t = re.sub(r'\s+([,.;])', r'\1', re.sub(r'\s{2,}', ' ', t))
    t = re.sub(r'([,;])\s*([,;.])', r'\2', t)
    return plain(t).strip(' ,;')

def shorten(t, n):
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0].rstrip(',;:') + '…'

def branch_files(repo, branch):
    """Files the branch changes and that still differ from main."""
    ref = 'origin/' + branch
    try:
        three_dot = set(git(repo, 'diff', '--name-only', 'origin/main...' + ref).split())
        two_dot = set(git(repo, 'diff', '--name-only', 'origin/main', ref).split())
    except RuntimeError:
        return None
    return sorted(three_dot & two_dot)

def already_on_main(repo, branch):
    """True when the changes of the branch are already on main (squash): the patch fits main in reverse."""
    ref = 'origin/' + branch
    try:
        patch = git(repo, 'diff', '--binary', 'origin/main...' + ref)
    except RuntimeError:
        return False
    if not patch.strip():
        return True
    with tempfile.TemporaryDirectory() as d:
        env = dict(os.environ, GIT_INDEX_FILE=os.path.join(d, 'index'))
        git(repo, 'read-tree', 'origin/main', env=env)
        p = os.path.join(d, 'p.diff')
        open(p, 'w').write(patch)
        r = subprocess.run(['git', '-C', repo, 'apply', '--cached', '--check', '-R', p], capture_output=True, env=env)
        return r.returncode == 0

# Map of the app

# The owner reads this page, so the sentence per topic is Dutch; the briefs themselves are English.
SENTENCES = {
    'controls-and-motion': 'Hoe de app bedient en beweegt: terugknop en bladen, scrollen, tabbalk en lucht, instellingen, trillen en overgangen.',
    'goals': 'De Ascend-tab als doelen en hoe ver je bent: volgorde, labels, klaar voor je doel, de GR5 en een race met doeltijd.',
    'forge': 'De krachttraining: de sessie met klok en concept, het voorschrift per oefening, bijsturen, de spotter en de plaatjes.',
    'history-and-logs': 'Wat echt gebeurde wordt nooit herschreven, met de acht uitzonderingen en hoe je ze terugzet.',
    'integrations-and-data': 'Wat van buiten komt (intervals.icu, Health Connect, weer, kaarten), de back-up en de Android-app.',
    'body-and-recovery': 'Het lichaamsfiguur, hoe voelt je lijf, een zware beendag op vermoeide benen, een korte nacht en wat speelde er.',
    'running-and-tests': 'Hartslag op het horloge, een run in detail en de testloop met je tempo\'s.',
    'planning': 'Hoe het plan ontstaat en wie een geplande training mag aanraken, met vrije dagen, tochten en plannen zonder doel.',
    'week': 'De Week-tab: waarschuwingen, slepen, ruilen, een gemiste training verplaatsen, vakanties en de terugblik.',
}

def resolve_path(path, every):
    path = path.split('#', 1)[0].strip()
    if not re.search(r'\.(tsx?|css)$', path):
        return None
    for candidate in (path, 'src/' + path):
        if candidate in every:
            return candidate
    # A brief cuts a path short from the left, as long as one file remains.
    hits = [f for f in every if f.endswith('/' + path)]
    return hits[0] if len(hits) == 1 else None

def imports(repo, every):
    out = []
    pat = re.compile(r'''(?:from|import)\s*\(?\s*['"](\.{1,2}/[^'"]+)['"]''')
    for f in every:
        try:
            text = open(os.path.join(repo, f), encoding='utf-8').read()
        except OSError:
            continue
        base = os.path.dirname(f)
        for spec in pat.findall(text):
            target = os.path.normpath(os.path.join(base, spec))
            target = re.sub(r'\.js$', '', target)
            for k in (target, target + '.ts', target + '.tsx', target + '/index.ts', target + '/index.tsx'):
                if k in every:
                    out.append((f, k))
                    break
    return out

def app_map(repo):
    every = set(l for l in git(repo, 'ls-files', 'src').split() if re.search(r'\.tsx?$', l) and not re.search(r'\.test\.tsx?$', l))
    topics, topics_of_file = [], defaultdict(set)
    folder = os.path.join(repo, 'docs/work-briefs')
    for name in sorted(os.listdir(folder)):
        if not name.endswith('.md') or name == 'README.md':
            continue
        topic_id = name[:-3]
        text = open(os.path.join(folder, name), encoding='utf-8').read()
        paths = set()
        for path in re.findall(r'`([^`\s]+)`', block(text, 'Files')):
            f = resolve_path(path, every)
            if f:
                paths.add(f)
        for f in paths:
            topics_of_file[f].add(topic_id)
        topics.append({'id': topic_id, 'label': topic_id.replace('-', ' ').capitalize(), 'zin': SENTENCES.get(topic_id, ''), 'bestanden': len(paths)})
    counts = Counter()
    for a, b in imports(repo, every):
        for x in topics_of_file.get(a, ()):
            for y in topics_of_file.get(b, ()):
                if x != y:
                    counts[tuple(sorted((x, y)))] += 1
    edges = [{'van': a, 'naar': b, 'imports': n} for (a, b), n in sorted(counts.items(), key=lambda kv: -kv[1])]
    paths = [{'pad': f, 'naam': f.rsplit('/', 1)[-1], 'onderwerp': sorted(o)[0], 'ook': sorted(o)[1:]} for f, o in sorted(topics_of_file.items())]
    return topics, edges, paths, topics_of_file

def main():
    a = argparse.ArgumentParser()
    a.add_argument('--repo', default='.')
    a.add_argument('--stand', required=True)
    a.add_argument('--uit', required=True)
    a.add_argument('--admin', default='/home/user/ascend-admin')
    o = a.parse_args()
    repo = o.repo
    state = json.load(open(o.stand, encoding='utf-8'))
    owner_file = os.path.join(o.admin, 'coordinator/owner.md')
    if not os.path.isfile(owner_file):
        a.error(f'{owner_file} not found. Attach suromirp/ascend-admin with add_repo, clone it to '
                '/home/user/ascend-admin, or point --admin at the checkout.')
    owner = open(owner_file, encoding='utf-8').read()
    backlog = open(os.path.join(o.admin, 'docs', 'backlog.md'), encoding='utf-8').read()
    now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)

    topics, edges, paths, topics_of_file = app_map(repo)

    builders, broken = [], []
    for b in state.get('bouwers', []):
        title = b.get('titel', '')
        role, _, what = title.partition(' ')
        if role not in ('Sherpa', 'Scout', 'Warden', 'Lookout', 'Cartographer', 'Pathfinder'):
            role, what = '', title
        branch = b.get('branch') or ''
        if not branch:
            m = re.search(r'claude/[A-Za-z0-9._-]+', (b.get('samenvatting') or '') + ' ' + (b.get('vraag') or ''))
            branch = m.group(0).rstrip('.,;)') if m else ''
        files = branch_files(repo, branch) if branch else None
        live = bool(branch) and b.get('bucket') != 'working' and files is not None and already_on_main(repo, branch)
        step = step_of(b, live)
        try:
            t = datetime.datetime.fromisoformat(b.get('bijgewerkt', '').replace('Z', '+00:00'))
            silent_hours = (now - t).total_seconds() / 3600
        except ValueError:
            t, silent_hours = None, 0
        touches = sorted({topic_id for f in (files or []) for topic_id in topics_of_file.get(f, ())})
        row = {'id': re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-')[:60] or 'bouwer', 'wat': what[:1].upper() + what[1:], 'rol': role,
               'stap': step, 'stand': shorten(clean(b.get('samenvatting')), 280), 'vraag': shorten(clean(b.get('vraag')), 200),
               'bijgewerkt': t.isoformat() if t else '', 'branch': branch, 'raakt': touches,
               'bestanden': [f for f in (files or []) if f in topics_of_file]}
        builders.append(row)
        if b.get('bucket') == 'failed':
            broken.append({'tekst': f'{row["wat"]}: de bouwer faalde.', 'soort': 'rood', 'auto': True})
        elif b.get('bucket') == 'working' and silent_hours > 2:
            broken.append({'tekst': f'{row["wat"]}: al {int(silent_hours)} uur geen teken van leven.', 'soort': 'rood', 'auto': True})
        elif b.get('bucket') == 'blocked' or row['vraag']:
            broken.append({'tekst': f'{row["wat"]}: wacht. {row["vraag"]}'.strip(), 'soort': 'amber', 'auto': True})
    dep = state.get('deploy', {})
    if dep.get('status') == 'rood':
        broken.insert(0, {'tekst': 'De laatste deploy op main is rood: de app online is niet bijgewerkt.', 'soort': 'rood', 'auto': True})
    for p in bullets(block(owner, 'Broken or stuck')):
        broken.append({'tekst': p, 'soort': 'rood', 'auto': False})

    log = git(repo, 'log', 'origin/main', '-5', '--format=%h%x09%cI%x09%s').strip().splitlines()
    on_main = [{'id': r.split('\t')[0], 'wanneer': r.split('\t')[1], 'tekst': shorten(plain(r.split('\t', 2)[2]), 110)} for r in log]

    def card(title, column, extra=''):
        return {'id': re.sub(r'[^a-z0-9]+', '-', (column + '-' + title).lower())[:70], 'kolom': column, 'titel': title, 'extra': extra}
    flow = [card(i['titel'], 'inbox') for i in inbox(backlog)]
    flow += [card(b['wat'], 'bouwen', b['rol']) for b in builders if b['stap'] in ('bouwen', 'vast')]
    flow += [card(b['wat'], 'controle', b['rol']) for b in builders if b['stap'] == 'controle']
    flow += [card(c['tekst'], 'live', c['wanneer']) for c in on_main]

    active = defaultdict(list)
    for b in builders:
        if b['stap'] in ('bouwen', 'controle', 'vast'):
            for topic_id in b['raakt']:
                active[topic_id].append({'wat': b['wat'], 'stap': b['stap']})
    for topic in topics:
        topic['bouwers'] = active.get(topic['id'], [])

    asked = questions(owner)
    briefing = {'bijgewerkt': now.isoformat(), 'vragen': len(asked), 'stuk': len([s for s in broken if s['soort'] == 'rood']),
                'amber': len([s for s in broken if s['soort'] == 'amber']),
                'bouwen': len([b for b in builders if b['stap'] == 'bouwen']), 'controle': len([b for b in builders if b['stap'] == 'controle']),
                'inbox': len([s for s in flow if s['kolom'] == 'inbox']), 'deploy': dep.get('status', 'onbekend'), 'commit': dep.get('commit', ''),
                'onderwerpen': len(topics), 'lijnen': len(edges), 'bestanden': len(paths)}
    out = {'briefing': briefing, 'vragen': asked, 'stuk': broken, 'bouwers': builders, 'net_live': net_live(owner),
           'stroom': flow, 'onderwerpen': topics, 'lijnen': edges, 'bestanden': paths,
           'meta': [{'label': 'Gemaakt door', 'value': '.claude/skills/work-map/build.py'}, {'label': 'Bijgewerkt', 'value': now.isoformat()}]}
    json.dump(out, open(o.uit, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main()
