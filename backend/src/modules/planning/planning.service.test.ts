import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessaoUsuario } from "../auth/auth.types.js";
import type { SituacaoValidacao, Workspace } from "./planning.types.js";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), atualizar: vi.fn() }));
vi.mock("./planning.repository.js", () => ({
  tipoPlanoRepo: { listar: mocks.listar, atualizarMetadados: mocks.atualizar },
  noPlanoRepo: { buscarPorId: vi.fn().mockResolvedValue(null), listarTodos: vi.fn().mockResolvedValue([]), upsertLote: vi.fn().mockResolvedValue(undefined), removerLote: vi.fn().mockResolvedValue(undefined), criarRaiz: vi.fn().mockResolvedValue(undefined) },
  ...Object.fromEntries(["indicadorRepo", "resultadoRepo", "acaoRepo", "etapaRepo", "riscoRepo", "historicoRepo"].map((name) => [name, {
    listarTodos: vi.fn().mockResolvedValue([]),
    upsertLote: vi.fn().mockResolvedValue(undefined),
    inserirLote: vi.fn().mockResolvedValue(undefined),
    removerPorItens: vi.fn().mockResolvedValue(undefined),
  }])),
  anexoRepo: { listarTodos: vi.fn().mockResolvedValue([]), listarPorItem: vi.fn().mockResolvedValue([]), recriarLote: vi.fn().mockResolvedValue(undefined) },
}));
const authMocks = vi.hoisted(() => ({ listarPorIds: vi.fn().mockResolvedValue([]) }));
vi.mock("../auth/auth.repository.js", () => ({ usuarioRepository: { listarPorIds: authMocks.listarPorIds } }));
const mailerMocks = vi.hoisted(() => ({ enviar: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../../lib/mailer.js", () => ({ mailer: { enviar: mailerMocks.enviar } }));
const notificacaoMocks = vi.hoisted(() => ({ registrarCancelamentos: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../notificacoes/notificacoes.service.js", () => ({ notificacoesService: { registrarCancelamentos: notificacaoMocks.registrarCancelamentos } }));
import { montarWorkspace, removerPlano, salvarWorkspace } from "./planning.service.js";
import { acaoRepo, etapaRepo, indicadorRepo, noPlanoRepo } from "./planning.repository.js";

const session: SessaoUsuario = {
  authenticated: true,
  user: { id: "user", name: "Gestor", email: "gestor@example.test" }, roles: [],
  grants: [{ permission: "plan.read_published", scope: { type: "global" } }],
};
const workspace = (): Workspace => ({ version: 2, plans: [], templates: [{
  id: "pdi", type: "PDI", name: "PDI", version: 1, description: "",
  labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" },
  defaultPeriodicity: "annual", fields: [],
}] });

describe("montarWorkspace — visibilidade por escopo de eixo", () => {
  const planoId = "p1";
  const axisId = "a1";
  const now = new Date().toISOString();

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", tipo: "PDI", nome: "PDI", versao: 1, descricao: null, rotulos: {}, periodicidade_padrao: "annual", campos_extras: [] }]);
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "draft" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "1", name: "Eixo", managerIds: [], reviewerIds: [], customGrants: [] }, criado_em: now, atualizado_em: now },
    ]);
  });

  it("inclui rascunho quando o acesso interno está concedido no eixo", async () => {
    const gestor: SessaoUsuario = {
      authenticated: true,
      user: { id: "gestor", name: "Gestor", email: null },
      roles: [],
      grants: [{ permission: "plan.read_internal", scope: { type: "axis", planId: planoId, axisId } }],
    };

    const result = await montarWorkspace(gestor);

    expect(result.plans.map((plan) => plan.id)).toEqual([planoId]);
  });

  it("continua ocultando rascunho sem acesso ao plano ou a seus eixos", async () => {
    const result = await montarWorkspace({
      authenticated: true,
      user: { id: "outro", name: "Outro", email: null },
      roles: [],
      grants: [],
    });

    expect(result.plans).toHaveLength(0);
  });
});

describe("salvarWorkspace com metadados JSONB", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { item: "Iniciativa", axis: "Eixo", objective: "Objetivo" }, campos_extras: [] }]);
  });
  it("não exige permissão de modelo quando só a ordem das chaves mudou", async () => {
    await expect(salvarWorkspace(session, workspace())).resolves.toBeUndefined();
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it("continua negando uma alteração real do modelo sem a permissão", async () => {
    const changed = workspace(); changed.templates[0]!.labels.objective = "Diretriz";
    await expect(salvarWorkspace(session, changed)).rejects.toMatchObject({ status: 403 });
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it("preserva a exclusão de campos undefined usada nas comparações de autorização", async () => {
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { ...workspace().templates[0]!.labels, excluded: undefined }, campos_extras: [] }]);
    await expect(salvarWorkspace(session, workspace())).resolves.toBeUndefined();
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });
  it("persiste alteração real para quem tem permissão de administrar modelos", async () => {
    const changed = workspace(); changed.templates[0]!.labels.objective = "Diretriz";
    const admin = { ...session, grants: [...session.grants, { permission: "model.manage" as const, scope: { type: "global" as const } }] };
    await salvarWorkspace(admin, changed);
    expect(mocks.atualizar).toHaveBeenCalledWith("pdi", { rotulos: changed.templates[0]!.labels, camposExtras: [], versao: 1 });
  });
});

describe("salvarWorkspace — criação de objetivo durante a importação (item.edit no eixo)", () => {
  const planoId = "p1";
  const axisId = "a1";
  const now = new Date().toISOString();

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { item: "Iniciativa", axis: "Eixo", objective: "Objetivo" }, campos_extras: [] }]);
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: [], customGrants: [] }, criado_em: now, atualizado_em: now },
    ]);
  });

  function workspaceComNovoObjetivo(): Workspace {
    return {
      version: 2,
      templates: [{ id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] }],
      plans: [{
        id: planoId, type: "PDI", shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published",
        template: { id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] },
        axes: [{ id: axisId, code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: [], customGrants: [] }],
        objectives: [{ id: "o-novo", axisId, code: "8.9", title: "Objetivo novo trazido pela planilha" }],
        items: [],
      }],
    };
  }

  it("permite criar objetivo no eixo para quem só tem item.edit nesse eixo (sem plan.manage)", async () => {
    const gestor: SessaoUsuario = { ...session, grants: [...session.grants, { permission: "item.edit", scope: { type: "axis", planId: planoId, axisId } }] };
    await expect(salvarWorkspace(gestor, workspaceComNovoObjetivo())).resolves.toBeUndefined();
  });

  it("continua negando a criação de objetivo para quem não tem nenhuma permissão nesse eixo", async () => {
    await expect(salvarWorkspace(session, workspaceComNovoObjetivo())).rejects.toMatchObject({ status: 403 });
  });

  it("nega quando item.edit é de outro eixo", async () => {
    const outroEixo: SessaoUsuario = { ...session, grants: [...session.grants, { permission: "item.edit", scope: { type: "axis", planId: planoId, axisId: "outro-eixo" } }] };
    await expect(salvarWorkspace(outroEixo, workspaceComNovoObjetivo())).rejects.toMatchObject({ status: 403 });
  });
});

describe("salvarWorkspace — eixo sem customGrants gravado (dado antigo)", () => {
  const planoId = "p1";
  const axisId = "a1";
  const now = new Date().toISOString();

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { item: "Iniciativa", axis: "Eixo", objective: "Objetivo" }, campos_extras: [] }]);
    // Reproduz uma linha de eixo gravada antes de customGrants existir
    // (PR #17): a chave simplesmente não está em `dados`, como no banco real.
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: [] }, criado_em: now, atualizado_em: now },
    ]);
  });

  it("não trata customGrants ausente no banco como diferente de [] no workspace (eixo não deveria 'mudar')", async () => {
    const gestor: SessaoUsuario = { ...session, grants: [...session.grants, { permission: "item.edit", scope: { type: "axis", planId: planoId, axisId } }] };
    const ws: Workspace = {
      version: 2,
      templates: [{ id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] }],
      plans: [{
        id: planoId, type: "PDI", shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published",
        template: { id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] },
        // Mesmo eixo, nenhuma mudança de estrutura — só customGrants chega
        // como [] (como montarWorkspace sempre entrega), diferente da linha
        // no banco, que nunca teve essa chave gravada.
        axes: [{ id: axisId, code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: [], customGrants: [] }],
        objectives: [],
        items: [],
      }],
    };
    await expect(salvarWorkspace(gestor, ws)).resolves.toBeUndefined();
    expect(noPlanoRepo.upsertLote).not.toHaveBeenCalled();
  });
});

describe("salvarWorkspace — itens de um workspace grande são gravados em paralelo", () => {
  const planoId = "p1";
  const axisId = "a1";
  const objectiveId = "o1";
  const now = new Date().toISOString();
  const admin: SessaoUsuario = {
    authenticated: true,
    user: { id: "admin", name: "Admin", email: "admin@example.test" }, roles: [],
    grants: [{ permission: "plan.manage", scope: { type: "global" } }, { permission: "item.edit", scope: { type: "global" } }, { permission: "action.manage", scope: { type: "global" } }, { permission: "indicator.edit_target", scope: { type: "global" } }, { permission: "result.create", scope: { type: "global" } }, { permission: "risk.manage", scope: { type: "global" } }, { permission: "history.comment", scope: { type: "global" } }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { item: "Iniciativa", axis: "Eixo", objective: "Objetivo" }, campos_extras: [] }]);
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: [], customGrants: [] }, criado_em: now, atualizado_em: now },
      { id: objectiveId, tipo_plano_id: "pdi", no_pai_id: axisId, nivel: 1, ordem: 0, dados: { code: "8.1", title: "Objetivo" }, criado_em: now, atualizado_em: now },
    ]);
  });

  it("atribui ordem sequencial por objetivo mesmo gravando itens em paralelo", async () => {
    const ws: Workspace = {
      version: 2,
      templates: [{ id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] }],
      plans: [{
        id: planoId, type: "PDI", shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published",
        template: { id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] },
        axes: [{ id: axisId, code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: [], customGrants: [] }],
        objectives: [{ id: objectiveId, axisId, code: "8.1", title: "Objetivo" }],
        items: ["i1", "i2", "i3"].map((id, index) => ({
          id, code: `8.1.${index + 1}`, axisId, objectiveId, title: `Item ${index + 1}`, owner: "", partners: "", description: "", source: "",
          reviewStatus: "draft", reviewNote: "",
          metric: { name: "", measurementMode: "manual", valueType: "number", unit: "", periodicity: "annual", baseline: null, reference: "", direction: "up", targets: {}, formula: "" },
          measurements: [], extras: {}, actions: [], history: [], risks: [],
        })),
      }],
    };

    await salvarWorkspace(admin, ws);

    const chamadasDeItem = (noPlanoRepo.upsertLote as ReturnType<typeof vi.fn>).mock.calls
      .map(([linhas]) => linhas[0])
      .filter((linha) => linha.nivel === 2);
    const ordemPorId = Object.fromEntries(chamadasDeItem.map((linha) => [linha.id, linha.ordem]));
    expect(ordemPorId).toEqual({ i1: 0, i2: 1, i3: 2 });
  });
});

describe("salvarWorkspace — notifica responsáveis quando um item é enviado para validação", () => {
  const planoId = "p1";
  const axisId = "a1";
  const objectiveId = "o1";
  const itemId = "i1";
  const now = new Date().toISOString();
  const gestor: SessaoUsuario = {
    authenticated: true,
    user: { id: "gestor-1", name: "Gestor", email: "gestor@example.test" }, roles: [],
    grants: [{ permission: "plan.read_published", scope: { type: "global" } }, { permission: "item.submit", scope: { type: "axis", planId: planoId, axisId } }, { permission: "item.edit", scope: { type: "axis", planId: planoId, axisId } }],
  };

  function itemRow(reviewStatus: SituacaoValidacao) {
    return { id: itemId, tipo_plano_id: "pdi", no_pai_id: objectiveId, nivel: 2, ordem: 0, dados: { code: "8.1.1", title: "Iniciativa", owner: "", partners: "", description: "", source: "", reviewStatus, reviewNote: "" }, criado_em: now, atualizado_em: now };
  }

  function workspaceComItem(reviewStatus: SituacaoValidacao): Workspace {
    return {
      version: 2,
      templates: [{ id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] }],
      plans: [{
        id: planoId, type: "PDI", shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published",
        template: { id: "pdi", type: "PDI", name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual", fields: [] },
        axes: [{ id: axisId, code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: ["responsavel-1"], customGrants: [] }],
        objectives: [{ id: objectiveId, axisId, code: "8.1", title: "Objetivo" }],
        items: [{
          id: itemId, code: "8.1.1", axisId, objectiveId, title: "Iniciativa", owner: "", partners: "", description: "", source: "",
          reviewStatus, reviewNote: "",
          metric: { name: "", measurementMode: "manual", valueType: "number", unit: "", periodicity: "annual", baseline: null, reference: "", direction: "up", targets: {}, formula: "" },
          measurements: [], extras: {}, actions: [], history: [], risks: [],
        }],
      }],
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { item: "Iniciativa", axis: "Eixo", objective: "Objetivo" }, campos_extras: [] }]);
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: ["responsavel-1"], customGrants: [] }, criado_em: now, atualizado_em: now },
      { id: objectiveId, tipo_plano_id: "pdi", no_pai_id: axisId, nivel: 1, ordem: 0, dados: { code: "8.1", title: "Objetivo" }, criado_em: now, atualizado_em: now },
      itemRow("draft"),
    ]);
    authMocks.listarPorIds.mockResolvedValue([{ id: "responsavel-1", nome: "Responsável", email: "responsavel@example.test", senhaHash: "x", papelAdmin: false, criadoEm: now, atualizadoEm: now }]);
  });

  it("envia e-mail ao(s) responsável(is) do eixo quando o item passa a 'submitted'", async () => {
    await salvarWorkspace(gestor, workspaceComItem("submitted"));

    await vi.waitFor(() => expect(mailerMocks.enviar).toHaveBeenCalledTimes(1));
    expect(authMocks.listarPorIds).toHaveBeenCalledWith(["responsavel-1"]);
    const email = mailerMocks.enviar.mock.calls[0]![0];
    expect(email.to).toBe("responsavel@example.test");
    expect(email.html).toContain("8.1.1");
  });

  it("não notifica quando o item não muda de reviewStatus", async () => {
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: [], reviewerIds: ["responsavel-1"], customGrants: [] }, criado_em: now, atualizado_em: now },
      { id: objectiveId, tipo_plano_id: "pdi", no_pai_id: axisId, nivel: 1, ordem: 0, dados: { code: "8.1", title: "Objetivo" }, criado_em: now, atualizado_em: now },
      itemRow("submitted"),
    ]);
    await salvarWorkspace(gestor, workspaceComItem("submitted"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(mailerMocks.enviar).not.toHaveBeenCalled();
  });
});

describe("salvarWorkspace — Gestor adiciona iniciativas e ações e atribui responsáveis (ata), sem alterar o que existe", () => {
  const planoId = "p1";
  const axisId = "a1";
  const outroEixo = "a2";
  const objectiveId = "o1";
  const objetivoOutroEixo = "o2";
  const itemId = "i1";
  const now = new Date().toISOString();
  const template = { id: "pdi", type: "PDI" as const, name: "PDI", version: 1, description: "", labels: { axis: "Eixo", objective: "Objetivo", item: "Iniciativa" }, defaultPeriodicity: "annual" as const, fields: [] };
  const metric = { name: "", measurementMode: "manual" as const, valueType: "number" as const, unit: "", periodicity: "annual" as const, baseline: null, reference: "", direction: "up" as const, targets: {}, formula: "" };
  const gestor = (extras: string[] = []): SessaoUsuario => ({
    authenticated: true,
    user: { id: "gestor-1", name: "Gestor", email: "gestor@example.test" }, roles: [],
    grants: [
      { permission: "plan.read_published", scope: { type: "global" } },
      ...["plan.read_internal", "stage.update", "history.comment", "history.read", ...extras].map((permission) => ({ permission, scope: { type: "axis" as const, planId: planoId, axisId } })),
    ],
  } as SessaoUsuario);
  type AcaoDoItem = Workspace["plans"][number]["items"][number]["actions"][number];
  const acao = (id: string, title: string, responsibleIds: string[] = []): AcaoDoItem => ({ id, code: "8.1.1." + id, title, owner: "", responsibleIds, deadline: "", tasks: [] });
  type ItemDoPlano = Workspace["plans"][number]["items"][number];
  const item = (actions: AcaoDoItem[], extras: Partial<ItemDoPlano> = {}): ItemDoPlano => ({
    id: itemId, code: "8.1.1", axisId, objectiveId, title: "Iniciativa", owner: "", partners: "", description: "", source: "",
    reviewStatus: "draft", reviewNote: "", metric, measurements: [], extras: {}, actions, history: [], risks: [], ...extras,
  });
  const workspaceCom = (items: ItemDoPlano[]): Workspace => ({
    version: 2, templates: [template],
    plans: [{
      id: planoId, type: "PDI", shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published", template,
      axes: [
        { id: axisId, code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: ["gestor-1"], reviewerIds: [], customGrants: [] },
        { id: outroEixo, code: "7", name: "Pessoas", color: "#000", ownerUnit: "PRGP", managerIds: [], reviewerIds: [], customGrants: [] },
      ],
      objectives: [{ id: objectiveId, axisId, code: "8.1", title: "Objetivo" }, { id: objetivoOutroEixo, axisId: outroEixo, code: "7.1", title: "Objetivo de outro eixo" }],
      items,
    }],
  });
  const rowAcao = (id: string, titulo: string) => ({ id, no_plano_id: itemId, codigo: "8.1.1." + id, titulo, responsavel: "", prazo: null, ordem: 0 });
  const itemRow = (responsaveisPorAcao?: Record<string, string[]>) => ({ id: itemId, tipo_plano_id: "pdi", no_pai_id: objectiveId, nivel: 2, ordem: 0, dados: { code: "8.1.1", title: "Iniciativa", owner: "", partners: "", description: "", source: "", reviewStatus: "draft", reviewNote: "", extras: {}, ...(responsaveisPorAcao ? { responsaveisPorAcao } : {}) }, criado_em: now, atualizado_em: now });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listar.mockResolvedValue([{ id: "pdi", versao: 1, rotulos: { item: "Iniciativa", axis: "Eixo", objective: "Objetivo" }, campos_extras: [] }]);
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: planoId, tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: { shortName: "PDI", name: "PDI", start: 2026, end: 2030, status: "published" }, criado_em: now, atualizado_em: now },
      { id: axisId, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 0, dados: { code: "8", name: "Governança", color: "#000", ownerUnit: "SEPLAN", managerIds: ["gestor-1"], reviewerIds: [], customGrants: [] }, criado_em: now, atualizado_em: now },
      { id: outroEixo, tipo_plano_id: "pdi", no_pai_id: planoId, nivel: 0, ordem: 1, dados: { code: "7", name: "Pessoas", color: "#000", ownerUnit: "PRGP", managerIds: [], reviewerIds: [], customGrants: [] }, criado_em: now, atualizado_em: now },
      { id: objectiveId, tipo_plano_id: "pdi", no_pai_id: axisId, nivel: 1, ordem: 0, dados: { code: "8.1", title: "Objetivo" }, criado_em: now, atualizado_em: now },
      { id: objetivoOutroEixo, tipo_plano_id: "pdi", no_pai_id: outroEixo, nivel: 1, ordem: 0, dados: { code: "7.1", title: "Objetivo de outro eixo" }, criado_em: now, atualizado_em: now },
      itemRow(),
    ]);
    (indicadorRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      { no_plano_id: itemId, nome: "", modo_medicao: "manual", tipo_valor: "number", unidade: "", periodicidade: "annual", linha_base: null, referencia: "", direcao: "up", metas: {}, formula: "", valor_concluido: null },
    ]);
    (acaoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([rowAcao("1", "Ação existente")]);
  });

  it("o Gestor cria uma iniciativa nova, com ação e metas, no seu eixo", async () => {
    const nova = item([acao("n1", "Ação nova")], { id: "i-novo", code: "8.1.2", metric: { ...metric, targets: { 2026: 10 } } });
    await expect(salvarWorkspace(gestor(["item.create", "action.create"]), workspaceCom([item([acao("1", "Ação existente")]), nova]))).resolves.toBeUndefined();
  });

  it("nega criar iniciativa sem item.create", async () => {
    const nova = item([], { id: "i-novo", code: "8.1.2" });
    await expect(salvarWorkspace(gestor(), workspaceCom([item([acao("1", "Ação existente")]), nova]))).rejects.toMatchObject({ status: 403 });
  });

  it("nega criar iniciativa com item.create quando o objetivo é de outro eixo", async () => {
    const nova = item([], { id: "i-novo", code: "7.1.1", objectiveId: objetivoOutroEixo });
    await expect(salvarWorkspace(gestor(["item.create"]), workspaceCom([item([acao("1", "Ação existente")]), nova]))).rejects.toMatchObject({ status: 403 });
  });

  it("nega ao Gestor alterar o título de uma iniciativa existente", async () => {
    await expect(salvarWorkspace(gestor(["item.create", "action.create"]), workspaceCom([item([acao("1", "Ação existente")], { title: "Outro título" })]))).rejects.toMatchObject({ status: 403 });
  });

  it("o Gestor adiciona uma ação nova a uma iniciativa existente", async () => {
    await expect(salvarWorkspace(gestor(["action.create"]), workspaceCom([item([acao("1", "Ação existente"), acao("2", "Ação nova")])]))).resolves.toBeUndefined();
  });

  it("nega adicionar ação sem action.create", async () => {
    await expect(salvarWorkspace(gestor(), workspaceCom([item([acao("1", "Ação existente"), acao("2", "Ação nova")])]))).rejects.toMatchObject({ status: 403 });
  });

  it("nega ao Gestor alterar ou remover uma ação existente", async () => {
    await expect(salvarWorkspace(gestor(["action.create"]), workspaceCom([item([acao("1", "Outro título")])]))).rejects.toMatchObject({ status: 403 });
    await expect(salvarWorkspace(gestor(["action.create"]), workspaceCom([item([])]))).rejects.toMatchObject({ status: 403 });
  });

  it("o Gestor renomeia uma etapa existente só com stage.update", async () => {
    (etapaRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([{ id: "e1", acao_id: "1", titulo: "Etapa", situacao: "not_started", prazo: null, justificativa: "", parceiros: "", ordem: 0 }]);
    const comEtapa = (titulo: string) => ({ ...acao("1", "Ação existente"), tasks: [{ id: "e1", title: titulo, status: "not_started" as const, deadline: "", justification: "", partners: "", progress: 0, notes: "" }] });
    await expect(salvarWorkspace(gestor(), workspaceCom([item([comEtapa("Etapa renomeada")])]))).resolves.toBeUndefined();
    (etapaRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([]);
  });

  it("cancelar uma etapa existente gera notificação para a SEPLAN; salvar sem cancelar não", async () => {
    notificacaoMocks.registrarCancelamentos.mockClear();
    (etapaRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([{ id: "e1", acao_id: "1", titulo: "Etapa", situacao: "in_progress", prazo: null, justificativa: "", parceiros: "", ordem: 0 }]);
    const comSituacao = (status: "in_progress" | "cancelled") => ({ ...acao("1", "Ação existente"), tasks: [{ id: "e1", title: "Etapa", status, deadline: "", justification: status === "cancelled" ? "Mudou a prioridade" : "", partners: "", progress: 0, notes: "" }] });
    await salvarWorkspace(gestor(), workspaceCom([item([comSituacao("in_progress")])]));
    expect(notificacaoMocks.registrarCancelamentos).not.toHaveBeenCalled();
    await salvarWorkspace(gestor(), workspaceCom([item([comSituacao("cancelled")])]));
    expect(notificacaoMocks.registrarCancelamentos).toHaveBeenCalledTimes(1);
    const [, , cancelamentos] = notificacaoMocks.registrarCancelamentos.mock.calls[0]!;
    expect(cancelamentos).toHaveLength(1);
    expect(cancelamentos[0].etapas.map((e: { task: { id: string } }) => e.task.id)).toEqual(["e1"]);
    (etapaRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([]);
  });

  it("nega adicionar uma ação e alterar outra no mesmo save", async () => {
    await expect(salvarWorkspace(gestor(["action.create"]), workspaceCom([item([acao("1", "Outro título"), acao("2", "Ação nova")])]))).rejects.toMatchObject({ status: 403 });
  });

  it("o Gestor atribui responsáveis a uma ação existente; ficam nos dados da iniciativa, não em sumi_acao", async () => {
    await expect(salvarWorkspace(gestor(["action.assign"]), workspaceCom([item([acao("1", "Ação existente", ["u-1", "u-2"])])]))).resolves.toBeUndefined();
    const gravacaoDoItem = (noPlanoRepo.upsertLote as ReturnType<typeof vi.fn>).mock.calls.map((call) => call[0][0]).find((row) => row.id === itemId);
    expect(gravacaoDoItem.dados.responsaveisPorAcao).toEqual({ 1: ["u-1", "u-2"] });
    expect((acaoRepo.inserirLote as ReturnType<typeof vi.fn>).mock.calls[0]![0][0]).not.toHaveProperty("responsaveis_ids");
  });

  it("nega atribuir responsáveis sem action.assign", async () => {
    await expect(salvarWorkspace(gestor(), workspaceCom([item([acao("1", "Ação existente", ["u-1"])])]))).rejects.toMatchObject({ status: 403 });
  });

  it("recusa criar iniciativa com o id de outro registro (aqui, um objetivo), sem gravar por cima dele", async () => {
    const nova = item([], { id: objetivoOutroEixo, code: "8.1.9" });
    await expect(salvarWorkspace(gestor(["item.create"]), workspaceCom([item([acao("1", "Ação existente")]), nova]))).rejects.toMatchObject({ status: 409 });
  });

  it("recusa adicionar ação com o id de uma ação de outra iniciativa, antes de apagar as ações", async () => {
    (acaoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([rowAcao("1", "Ação existente"), { ...rowAcao("9", "Ação de outra iniciativa"), no_plano_id: "outro-item" }]);
    await expect(salvarWorkspace(gestor(["action.create"]), workspaceCom([item([acao("1", "Ação existente"), acao("9", "Ação nova")])]))).rejects.toMatchObject({ status: 409 });
    expect(acaoRepo.removerPorItens).not.toHaveBeenCalled();
  });

  it("responsáveis já gravados e devolvidos iguais não exigem action.assign nem contam como alterar a iniciativa", async () => {
    (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([
      ...(await (noPlanoRepo.listarTodos as ReturnType<typeof vi.fn>)()).filter((row: { id: string }) => row.id !== itemId),
      itemRow({ 1: ["u-1"] }),
    ]);
    await expect(salvarWorkspace(gestor(), workspaceCom([item([acao("1", "Ação existente", ["u-1"])])]))).resolves.toBeUndefined();
    await expect(salvarWorkspace(gestor(), workspaceCom([item([acao("1", "Ação existente")])]))).rejects.toMatchObject({ status: 403 });
  });

  describe("eixo travado (período de adequação)", () => {
    const comEtapa = (titulo: string) => ({ ...acao("1", "Ação existente"), tasks: [{ id: "e1", title: titulo, status: "not_started" as const, deadline: "", justification: "", partners: "", progress: 0, notes: "" }] });
    const administrador: SessaoUsuario = {
      authenticated: true,
      user: { id: "admin", name: "Admin", email: null }, roles: [],
      grants: ["plan.read_internal", "plan.manage", "model.manage", "item.edit", "action.manage", "stage.update", "history.comment"].map((permission) => ({ permission, scope: { type: "global" as const } })),
    } as SessaoUsuario;
    const travar = async () => {
      const rows = (await noPlanoRepo.listarTodos()) as { id: string; dados: Record<string, unknown> }[];
      rows.find((row) => row.id === axisId)!.dados.locked = true;
      (etapaRepo.listarTodos as ReturnType<typeof vi.fn>).mockResolvedValue([{ id: "e1", acao_id: "1", titulo: "Etapa", situacao: "not_started", prazo: null, justificativa: "", parceiros: "", ordem: 0 }]);
    };
    const comEixoTravadoNoWorkspace = (locked: boolean | undefined, items: ItemDoPlano[]) => {
      const ws = workspaceCom(items);
      ws.plans[0]!.axes[0] = { ...ws.plans[0]!.axes[0]!, locked };
      return ws;
    };

    it("barra o Gestor de alterar uma etapa em eixo travado, com mensagem da trava", async () => {
      await travar();
      await expect(salvarWorkspace(gestor(["stage.update"]), workspaceCom([item([comEtapa("Etapa renomeada")])]))).rejects.toMatchObject({ status: 403, message: expect.stringContaining("bloqueado") });
    });

    it("barra criar iniciativa e adicionar ação em eixo travado", async () => {
      await travar();
      const nova = item([], { id: "i-novo", code: "8.1.2" });
      await expect(salvarWorkspace(gestor(["item.create", "action.create"]), workspaceCom([item([comEtapa("Etapa")]), nova]))).rejects.toMatchObject({ status: 403 });
      await expect(salvarWorkspace(gestor(["action.create"]), workspaceCom([item([comEtapa("Etapa"), acao("2", "Ação nova")])]))).rejects.toMatchObject({ status: 403 });
    });

    it("salvar sem alterar nada em eixo travado continua funcionando", async () => {
      await travar();
      await expect(salvarWorkspace(gestor(["stage.update"]), workspaceCom([item([comEtapa("Etapa")])]))).resolves.toBeUndefined();
    });

    it("o Administrador Estratégico altera normalmente um eixo travado", async () => {
      await travar();
      await expect(salvarWorkspace(administrador, workspaceCom([item([comEtapa("Etapa renomeada")])]))).resolves.toBeUndefined();
    });

    it("só o Administrador Estratégico trava e destrava: grava locked para ele e nega para quem só tem plan.manage", async () => {
      await expect(salvarWorkspace(administrador, comEixoTravadoNoWorkspace(true, [item([acao("1", "Ação existente")])]))).resolves.toBeUndefined();
      const lote = (noPlanoRepo.upsertLote as ReturnType<typeof vi.fn>).mock.calls.flatMap(([rows]) => rows as { id: string; dados: Record<string, unknown> }[]);
      expect(lote.find((row) => row.id === axisId)?.dados.locked).toBe(true);

      const soPlanManage: SessaoUsuario = { ...administrador, grants: administrador.grants.filter((g) => g.permission !== "model.manage") };
      await expect(salvarWorkspace(soPlanManage, comEixoTravadoNoWorkspace(true, [item([acao("1", "Ação existente")])]))).rejects.toMatchObject({ status: 403 });
    });

    it("quem não é Administrador Estratégico não consegue destravar enviando locked:false", async () => {
      await travar();
      const soPlanManage: SessaoUsuario = { ...administrador, grants: administrador.grants.filter((g) => g.permission !== "model.manage") };
      await expect(salvarWorkspace(soPlanManage, comEixoTravadoNoWorkspace(false, [item([comEtapa("Etapa")])]))).rejects.toMatchObject({ status: 403, message: expect.stringContaining("Administrador Estratégico") });
    });

    it("cliente que omite locked não destrava o eixo (o Administrador não vê mudança)", async () => {
      await travar();
      (noPlanoRepo.upsertLote as ReturnType<typeof vi.fn>).mockClear();
      await expect(salvarWorkspace(administrador, comEixoTravadoNoWorkspace(undefined, [item([comEtapa("Etapa")])]))).resolves.toBeUndefined();
      const lote = (noPlanoRepo.upsertLote as ReturnType<typeof vi.fn>).mock.calls.flatMap(([rows]) => rows as { id: string; dados: Record<string, unknown> }[]);
      expect(lote.filter((row) => row.id === axisId)).toEqual([]);
    });
  });
});

describe("removerPlano", () => {
  const admin: SessaoUsuario = { ...session, grants: [...session.grants, { permission: "model.manage", scope: { type: "global" } }] };
  const now = new Date().toISOString();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exige autenticação", async () => {
    const anonimo: SessaoUsuario = { authenticated: false, user: null, roles: [], grants: [] };
    await expect(removerPlano(anonimo, "p1")).rejects.toMatchObject({ status: 401 });
    expect(noPlanoRepo.removerLote).not.toHaveBeenCalled();
  });

  it("nega quem não administra modelos", async () => {
    await expect(removerPlano(session, "p1")).rejects.toMatchObject({ status: 403 });
    expect(noPlanoRepo.removerLote).not.toHaveBeenCalled();
  });

  it("retorna 404 quando o plano não existe", async () => {
    (noPlanoRepo.buscarPorId as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(removerPlano(admin, "p1")).rejects.toMatchObject({ status: 404 });
    expect(noPlanoRepo.removerLote).not.toHaveBeenCalled();
  });

  it("retorna 404 quando o id não é a raiz de um plano (ex.: um eixo)", async () => {
    (noPlanoRepo.buscarPorId as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "a1", tipo_plano_id: "pdi", no_pai_id: "p1", nivel: 0, ordem: 0, dados: {}, criado_em: now, atualizado_em: now });
    await expect(removerPlano(admin, "a1")).rejects.toMatchObject({ status: 404 });
    expect(noPlanoRepo.removerLote).not.toHaveBeenCalled();
  });

  it("remove a raiz do plano para quem administra modelos", async () => {
    (noPlanoRepo.buscarPorId as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "p1", tipo_plano_id: "pdi", no_pai_id: null, nivel: -1, ordem: 0, dados: {}, criado_em: now, atualizado_em: now });
    await removerPlano(admin, "p1");
    expect(noPlanoRepo.removerLote).toHaveBeenCalledWith(["p1"]);
  });
});
