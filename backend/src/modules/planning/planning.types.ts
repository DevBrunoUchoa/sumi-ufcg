// Espelha o modelo consumido pelo frontend aprovado (sumi-prototipo/src/domain.js,
// WORKSPACE_VERSION 2). Ver docs/adr/0005-integracao-workspace-real.md.

export type ModoMedicao = "manual" | "delivery" | "stages";
export type TipoValor = "number" | "percentage" | "status";
export type Periodicidade = "annual" | "final";
export type Direcao = "up" | "down";
export type SituacaoEtapa = "not_started" | "in_progress" | "completed" | "cancelled";
export type SituacaoValidacao = "draft" | "submitted" | "validated" | "changes_requested";

export interface CampoExtraDef {
  id: string;
  label: string;
  type: "text" | "number" | "date" | "select";
  options: string;
}

export interface Template {
  id: string;
  type: string;
  name: string;
  version: number;
  description: string;
  labels: { axis: string; objective: string; item: string };
  defaultPeriodicity: Periodicidade;
  fields: CampoExtraDef[];
}

export interface AxisCustomGrant {
  userId: string;
  permissions: string[];
}

export interface Axis {
  id: string;
  code: string;
  name: string;
  color: string;
  ownerUnit: string;
  managerIds: string[];
  reviewerIds: string[];
  /** Permissões avulsas por usuário neste eixo — ver PERMISSOES_CONCEDIVEIS_POR_EIXO. */
  customGrants: AxisCustomGrant[];
  /** Eixo travado para alterações (período de adequação); só o Administrador Estratégico muda. */
  locked?: boolean;
}

export interface Objective {
  id: string;
  axisId: string;
  code: string;
  title: string;
  /** Ausente mantém referência documental/valor existente; [] remove os vínculos. */
  ods?: number[];
}

export interface Metric {
  name: string;
  measurementMode: ModoMedicao;
  valueType: TipoValor;
  unit: string;
  periodicity: Periodicidade;
  baseline: number | string | null;
  reference: string;
  direction: Direcao;
  targets: Record<string, number | string | null>;
  formula: string;
  completedValue?: string;
}

export interface Measurement {
  id: string;
  year: number;
  value: number | string | null;
  note: string;
  at: string;
  evidence: string;
}

export interface Stage {
  id: string;
  title: string;
  status: SituacaoEtapa;
  deadline: string;
  justification: string;
  partners: string;
  /** Evolução da etapa, de 0 a 100. Etapa concluída conta como 100, qualquer que seja o valor guardado. */
  progress: number;
  notes: string;
}

export interface ActionItem {
  id: string;
  code: string;
  title: string;
  owner: string;
  /**
   * Usuários cadastrados atribuídos como responsáveis pela ação (só registro,
   * não dá acesso). Gravados nos dados da iniciativa (responsaveisPorAcao),
   * não em sumi_acao.
   */
  responsibleIds: string[];
  deadline: string;
  tasks: Stage[];
}

export interface Risk {
  id: string;
  eixo?: string;
  objetivo?: string;
  refIniciativa?: string;
  iniciativa?: string;
  refAcao?: string;
  acao?: string;
  idRisco?: string;
  actionId: string;
  stage: string;
  title: string;
  probability: number;
  impact: number;
  owner: string;
  strategicRisk: string;
  cause: string;
  consequence: string;
  category: string;
  controls: string;
  controlType: string;
  maturity: string;
  response: string;
  treatment: string;
  treatmentOwner: string;
  prazoInicio?: string;
  deadline: string;
  custoPrevisto?: number | null;
  execution: number;
  etapaConcluida?: string;
  dataInicioReal?: string;
  dataConclusaoReal?: string;
  situation: string;
  justificativa?: string;
  review: string;
  dataProximaRevisao?: string;
  mudancaProcesso?: string;
  novosRiscos?: string;
  acoesCorretivas?: string;
  licoesAprendidas?: string;
  status: string;
}

export interface HistoryEntry {
  id: string;
  at: string;
  text: string;
  actor: string;
  /** Ação a que o registro se refere; sem ela o registro é geral da iniciativa. */
  actionId?: string;
}

export interface Item {
  id: string;
  code: string;
  axisId: string;
  objectiveId: string;
  title: string;
  owner: string;
  partners: string;
  estimatedBudget?: number;
  description: string;
  source: string;
  reviewStatus: SituacaoValidacao;
  reviewNote: string;
  linkedPlan?: string;
  metric: Metric;
  measurements: Measurement[];
  extras: Record<string, string>;
  actions: ActionItem[];
  history: HistoryEntry[];
  risks: Risk[];
}

export interface Plan {
  id: string;
  type: string;
  shortName: string;
  name: string;
  start: number;
  end: number;
  status: "draft" | "published";
  template: Template;
  axes: Axis[];
  objectives: Objective[];
  items: Item[];
}

export interface Workspace {
  version: 2;
  templates: Template[];
  plans: Plan[];
}
