// The keys of AppSettings with their declared type, read from the source: a new setting is found by itself.

import ts from 'typescript';

const SOURCES = import.meta.glob('../storage/settings/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SHAPES = ['AppSettings', 'PlanningSettings', 'BodySettings', 'RunningSettings', 'RouteSettings', 'DataSettings'];

export function settingTypes(): Map<string, string> {
  const found = new Map<string, string>();
  for (const [file, text] of Object.entries(SOURCES)) {
    ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true).forEachChild((node) => {
      if (!ts.isInterfaceDeclaration(node) || !SHAPES.includes(node.name.text)) return;
      for (const member of node.members) {
        if (ts.isPropertySignature(member)) found.set(member.name.getText(), member.type?.getText() ?? '');
      }
    });
  }
  return found;
}
