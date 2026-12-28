// The ids of the trainings a strength block makes. On its own, so that low modules can ask without the whole draft.

export const GENERATED_PREFIX = 'tpl_kb_';
export const isGeneratedTemplateId = (id: string): boolean => id.startsWith(GENERATED_PREFIX);
