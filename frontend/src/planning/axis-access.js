// Gestor do Eixo e Responsável Técnico não são papéis do usuário: são
// atribuições por eixo, guardadas no próprio eixo (managerIds/reviewerIds).
// Daqui sai, para cada usuário, em quais eixos ele aparece e com que papel,
// só para a tela de Usuários mostrar (a atribuição em si é feita na Estrutura
// do plano).
export const AXIS_ROLE_LABELS = Object.freeze({ manager: 'Gestor do Eixo', reviewer: 'Responsável Técnico' });

export function axisAccessByUser(plans) {
  const byUser = new Map();
  const add = (userId, entry) => byUser.set(userId, [...(byUser.get(userId) || []), entry]);
  for (const plan of plans || []) {
    for (const axis of plan.axes || []) {
      const base = { planId: plan.id, plan: `${plan.shortName} ${plan.start}–${plan.end}`, axis: axis.code ? `Eixo ${axis.code}` : axis.name };
      for (const id of axis.managerIds || []) add(id, { ...base, role: 'manager' });
      for (const id of axis.reviewerIds || []) add(id, { ...base, role: 'reviewer' });
    }
  }
  return byUser;
}
