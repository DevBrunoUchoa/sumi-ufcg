import { PERMISSION_CODES } from "./auth.contract.js";

/**
 * Composição de concessões por perfil — mesma que dev/session-fixtures.js do
 * frontend aprovado (sumi-prototipo) demonstrava. O vocabulário de códigos
 * em si (o que cada string significa e quais existem) é o contrato definido
 * em auth.contract.ts (PR #6), não redefinido aqui.
 */

export const PERMISSOES = Object.freeze({
  VIEW_PUBLISHED_PLAN: "plan.read_published",
  VIEW_INTERNAL_PLAN: "plan.read_internal",
  MANAGE_PLAN: "plan.manage",
  MANAGE_MODEL: "model.manage",
  EDIT_ITEM: "item.edit",
  MANAGE_ACTION: "action.manage",
  UPDATE_STAGE: "stage.update",
  EDIT_TARGET: "indicator.edit_target",
  RECORD_RESULT: "result.create",
  VIEW_RISK: "risk.read",
  MANAGE_RISK: "risk.manage",
  VIEW_HISTORY: "history.read",
  COMMENT_HISTORY: "history.comment",
  SUBMIT_ITEM: "item.submit",
  REVIEW_ITEM: "item.review",
  VIEW_WORK_QUEUE: "work_queue.read",
  VIEW_REVIEW_QUEUE: "review_queue.read",
  ATTACH_FILE: "item.attach",
  CREATE_ITEM: "item.create",
  CREATE_ACTION: "action.create",
  ASSIGN_ACTION: "action.assign",
} as const);

/** O administrador recebe, em escopo global, todo o vocabulário do contrato. */
export const TODAS_PERMISSOES_ADMIN = PERMISSION_CODES;

/**
 * Concedidas por eixo a quem está em `managerIds` (Gestor do Eixo).
 *
 * O Plano de Negócio limita o Gestor ao nível da etapa: cadastrar e alterar
 * etapas, informar resultados, justificar e anexar — e os riscos, que nascem
 * das etapas. Objetivos, iniciativas, metas e ações (EDIT_ITEM, EDIT_TARGET,
 * MANAGE_ACTION) ficam com o Administrador Estratégico, e com eles a
 * importação de planilha, que exige EDIT_ITEM no eixo (importarPlanilha).
 *
 * A ata da reunião sobre os níveis de acesso acrescentou ao Gestor adicionar
 * iniciativas e ações no seu eixo e atribuir responsáveis às ações
 * (CREATE_ITEM, CREATE_ACTION, ASSIGN_ACTION). Alterar ou remover o que já
 * existe continua fora: a mesma ata confirma que gestores não alteram
 * objetivos, iniciativas e ações depois da aprovação.
 */
export const PERMISSOES_GESTOR_EIXO = Object.freeze([
  PERMISSOES.VIEW_INTERNAL_PLAN,
  PERMISSOES.UPDATE_STAGE,
  PERMISSOES.RECORD_RESULT,
  PERMISSOES.VIEW_RISK,
  PERMISSOES.MANAGE_RISK,
  PERMISSOES.VIEW_HISTORY,
  PERMISSOES.COMMENT_HISTORY,
  PERMISSOES.SUBMIT_ITEM,
  PERMISSOES.ATTACH_FILE,
  PERMISSOES.CREATE_ITEM,
  PERMISSOES.CREATE_ACTION,
  PERMISSOES.ASSIGN_ACTION,
]);

/** Concedidas por eixo a quem está em `reviewerIds` (Responsável Técnico do Eixo). */
export const PERMISSOES_RESPONSAVEL_EIXO = Object.freeze([
  PERMISSOES.VIEW_INTERNAL_PLAN,
  PERMISSOES.VIEW_RISK,
  PERMISSOES.VIEW_HISTORY,
  PERMISSOES.COMMENT_HISTORY,
  PERMISSOES.REVIEW_ITEM,
  PERMISSOES.ATTACH_FILE,
]);

/**
 * Vocabulário concedível avulsamente por eixo via `axis.customGrants` (tela
 * de Estrutura → "Permissões específicas de usuários") — complemento
 * granular aos pacotes fixos de Gestor/Responsável acima: em vez de um
 * pacote todo-ou-nada, cada usuário marca só as permissões que precisa
 * naquele eixo, sem virar Gestor/Responsável inteiro. Escolhido a dedo:
 * exclui plan.manage/model.manage (concessões globais, não fazem sentido
 * por eixo) e as .read (implícitas a quem já vê o plano internamente).
 */
export const PERMISSOES_CONCEDIVEIS_POR_EIXO = Object.freeze([
  PERMISSOES.EDIT_ITEM,
  PERMISSOES.MANAGE_ACTION,
  PERMISSOES.UPDATE_STAGE,
  PERMISSOES.EDIT_TARGET,
  PERMISSOES.RECORD_RESULT,
  PERMISSOES.MANAGE_RISK,
  PERMISSOES.COMMENT_HISTORY,
  PERMISSOES.SUBMIT_ITEM,
  PERMISSOES.REVIEW_ITEM,
  PERMISSOES.ATTACH_FILE,
]);
