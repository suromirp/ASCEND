import type { SessionTemplate, TemplateRole } from '../../models/training';
import { defaultRolesOf } from '../../data/templateRoles';
import { BODYWEIGHT_TEMPLATE_ID } from '../forge/exercises/noGymDetails';

// A rule asks for a role and never for a list of template ids. A template without `roles`, from an older backup,
// gets the roles of its id.
export type RoleCarrier = Pick<SessionTemplate, 'id'> & { roles?: readonly TemplateRole[] };

export function templateRoles(template: RoleCarrier): readonly TemplateRole[] {
  // A damaged backup may hold anything here.
  return Array.isArray(template.roles) ? template.roles : defaultRolesOf(template.id);
}

export function hasRole(template: RoleCarrier, role: TemplateRole): boolean {
  return templateRoles(template).includes(role);
}

/** For places that only have an id. Pass the templates when you have them, because what stands on the template wins. */
export function idHasRole(templateId: string, role: TemplateRole, templates?: Iterable<RoleCarrier> | ReadonlyMap<string, RoleCarrier>): boolean {
  if (templates instanceof Map) {
    const t = templates.get(templateId);
    if (t) return hasRole(t, role);
  } else if (templates) {
    for (const t of templates as Iterable<RoleCarrier>) if (t.id === templateId) return hasRole(t, role);
  }
  return defaultRolesOf(templateId).includes(role);
}

/**
 * Every strength template except the bodyweight one, which only appears in a period without a gym. Lists for the
 * strength program must use this, so bodyweight never counts as a normal strength training.
 */
export function isGymStrengthTemplate(template: Pick<SessionTemplate, 'id' | 'type'>): boolean {
  return template.type === 'strength' && template.id !== BODYWEIGHT_TEMPLATE_ID;
}

export function isTestOrRace(template: RoleCarrier): boolean {
  return hasRole(template, 'test') || hasRole(template, 'race');
}

export function idIsTestOrRace(templateId: string, templates?: Iterable<RoleCarrier> | ReadonlyMap<string, RoleCarrier>): boolean {
  return idHasRole(templateId, 'test', templates) || idHasRole(templateId, 'race', templates);
}
