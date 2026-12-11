import { PERMISSIONS } from '../auth/permissions.js';

// Trava de alterações por eixo (período de adequação): enquanto o eixo está
// bloqueado, só o Administrador Estratégico (model.manage) escreve nele. O
// servidor é quem garante; aqui o `can` é só adaptado para a interface não
// oferecer botões que a API vai recusar.
const WRITE_PERMISSIONS = new Set([
  PERMISSIONS.MANAGE_PLAN, PERMISSIONS.EDIT_ITEM, PERMISSIONS.MANAGE_ACTION, PERMISSIONS.UPDATE_STAGE,
  PERMISSIONS.EDIT_TARGET, PERMISSIONS.RECORD_RESULT, PERMISSIONS.MANAGE_RISK, PERMISSIONS.COMMENT_HISTORY,
  PERMISSIONS.SUBMIT_ITEM, PERMISSIONS.REVIEW_ITEM, PERMISSIONS.ATTACH_FILE, PERMISSIONS.CREATE_ITEM,
  PERMISSIONS.CREATE_ACTION, PERMISSIONS.ASSIGN_ACTION,
]);

export function isAxisLocked(plans, resource = {}) {
  if (!resource.planId || !resource.axisId) return false;
  const plan = (plans || []).find((candidate) => candidate.id === resource.planId);
  return Boolean(plan?.axes?.find((axis) => axis.id === resource.axisId)?.locked);
}

export function lockedAxes(plan) {
  return (plan?.axes || []).filter((axis) => axis.locked);
}

/** Devolve um `can` que nega escrita nos eixos travados a quem não é Administrador Estratégico. */
export function canWithAxisLock(can, plans) {
  return (permission, resource = {}) => {
    if (WRITE_PERMISSIONS.has(permission) && isAxisLocked(plans, resource) && !can(PERMISSIONS.MANAGE_MODEL)) return false;
    return can(permission, resource);
  };
}
