// What this public repository holds, one reason per entry: what is needed to build, test, understand or change the
// app and to steer the helpers. Read by conventions.mjs; see the decision 2026-12-22-what-lives-where.md.

/** The allowed entries per watched folder ('' is the root). */
export const LAYOUT = {
  '': {
    '.claude': 'roles, skills, hooks and settings of the helpers',
    '.github': 'CI, deploy, templates and the repository description',
    '.gitignore': 'what git leaves out',
    '.oxlintrc.json': 'lint rules',
    'CLAUDE.md': 'the rules that hold',
    LICENSE: 'the licence',
    'README.md': 'what the app is and how to run it',
    android: 'the Android app',
    'capacitor.config.ts': 'the Android build',
    docs: 'how the app works',
    'index.html': 'entry of the app',
    'knip.json': 'the dead code check',
    'package-lock.json': 'fixed versions of the packages',
    'package.json': 'packages and commands',
    public: 'files served as they are',
    scripts: 'tools the build, the checks and the tests use',
    src: 'the app and its tests',
    'tsconfig.app.json': 'types of the app',
    'tsconfig.json': 'types, the root',
    'tsconfig.node.json': 'types of the build files',
    'vite.config.ts': 'the build',
    'vitest.config.ts': 'the tests',
  },
  docs: {
    'android-app.md': 'how to install and build the Android app',
    'android-signing-key.md': 'how to make the signing key the Android build needs',
    'app-map': 'generated map of the app texts, compared after a change',
    architecture: 'how each part works',
    images: 'pictures of the README',
    'knowledge-index': 'where everything is, per topic',
    'work-briefs': 'the work brief per topic',
  },
  '.claude': {
    agents: 'the roles of the helpers',
    coordinator: 'what a hook reads',
    hooks: 'hooks of the helpers',
    'settings.json': 'which hooks run',
    skills: 'work instructions of the helpers',
  },
  '.claude/coordinator': {
    'main-chat.txt': 'the id a hook protects from archiving',
  },
};

/** The entries, sorted, that are not on the list. */
export function misplaced(paths) {
  const out = new Set();
  for (const path of paths) {
    const parts = path.split('/');
    for (const [folder, allowed] of Object.entries(LAYOUT)) {
      const depth = folder ? folder.split('/').length : 0;
      if (parts.length <= depth || parts.slice(0, depth).join('/') !== folder) continue;
      const entry = parts.slice(0, depth + 1).join('/');
      if (!Object.hasOwn(allowed, parts[depth])) out.add(entry);
    }
  }
  return [...out].sort();
}

export const placeMessage = (entry) =>
  `MISPLACED ${entry}: handovers, questions, decisions, backlog, costs, reports and history of the work belong in suromirp/ascend-admin. ` +
  'If the app needs it, add it with a reason in scripts/structure/layout.mjs.';
