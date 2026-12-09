import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessaoUsuario } from "../auth/auth.types.js";
import type { ActionItem, Item, Plan, Stage } from "../planning/planning.types.js";

const repo = vi.hoisted(() => ({
  inserir: vi.fn(),
  listarRecentes: vi.fn(),
  idsLidos: vi.fn(),
  marcarLidas: vi.fn(),
}));
vi.mock("./notificacoes.repository.js", () => ({ notificacaoRepo: repo }));

import { notificacoesService, textoDeCancelamento } from "./notificacoes.service.js";

type Concessao = SessaoUsuario["grants"][number];
const sessao = (permissoes: Concessao["permission"][], id = "u-admin"): SessaoUsuario => ({
  authenticated: true,
  user: { id, name: "Pessoa", email: "p@ufcg.edu.br" },
  roles: [],
  grants: permissoes.map((permission) => ({ permission, scope: { type: "global" as const } })),
});
const admin = () => sessao(["model.manage"]);

const etapa = (id: string, title: string, justification = ""): Stage => ({ id, title, status: "cancelled", deadline: "", justification, partners: "", progress: 0, notes: "" });
const acao = (id: string, code: string, tasks: Stage[]): ActionItem => ({ id, code, title: "Ação", owner: "", responsibleIds: [], deadline: "", tasks });
const item = { id: "i1", code: "8.1.3", title: "Plano de riscos" } as Item;
const plano = { id: "p1" } as Plan;

beforeEach(() => vi.clearAllMocks());

describe("texto do cancelamento", () => {
  it("descreve uma etapa com a ação e a justificativa", () => {
    const a = acao("a1", "8.1.3.1", []);
    expect(textoDeCancelamento({ item, etapas: [{ action: a, task: etapa("e1", "Minuta", "Mudou a prioridade") }] }))
      .toBe("Etapa “Minuta” cancelada na ação 8.1.3.1 (iniciativa 8.1.3 · Plano de riscos). Justificativa: Mudou a prioridade");
  });

  it("resume várias etapas em uma frase só", () => {
    const a = acao("a1", "8.1.3.1", []);
    const etapas = ["A", "B", "C", "D", "E"].map((t) => ({ action: a, task: etapa(t, t, t === "A" ? "Cancelada em bloco" : "") }));
    expect(textoDeCancelamento({ item, etapas })).toBe("5 etapas canceladas na iniciativa 8.1.3 · Plano de riscos: “A”, “B”, “C” e mais 2. Justificativa: Cancelada em bloco");
  });
});

describe("registro de cancelamentos", () => {
  it("grava uma notificação por iniciativa, ligada à ação quando é uma só", async () => {
    const a1 = acao("a1", "8.1.3.1", []);
    await notificacoesService.registrarCancelamentos(sessao([], "u-gestor"), plano, [{ item, etapas: [{ action: a1, task: etapa("e1", "X") }, { action: a1, task: etapa("e2", "Y") }] }]);
    expect(repo.inserir).toHaveBeenCalledTimes(1);
    expect(repo.inserir.mock.calls[0]![0]).toMatchObject({ tipo: "etapa_cancelada", autor_id: "u-gestor", plano_id: "p1", no_plano_id: "i1", acao_id: "a1" });
  });

  it("não liga a uma ação quando as etapas são de ações diferentes", async () => {
    await notificacoesService.registrarCancelamentos(sessao([], "u-gestor"), plano, [{ item, etapas: [{ action: acao("a1", "1", []), task: etapa("e1", "X") }, { action: acao("a2", "2", []), task: etapa("e2", "Y") }] }]);
    expect(repo.inserir.mock.calls[0]![0].acao_id).toBeNull();
  });
});

describe("lista de notificações", () => {
  it("só o administrador vê", async () => {
    await expect(notificacoesService.listar(sessao(["plan.read_internal"]))).rejects.toMatchObject({ status: 403 });
    await expect(notificacoesService.listar({ authenticated: false, user: null, roles: [], grants: [] })).rejects.toMatchObject({ status: 401 });
  });

  it("marca as lidas por usuário e conta as não lidas", async () => {
    repo.listarRecentes.mockResolvedValue([
      { id: "n1", tipo: "etapa_cancelada", texto: "t1", criada_em: "2026-12-09T10:00:00Z", autor_id: "u1", autor_nome: "Ana", plano_id: "p1", no_plano_id: "i1", acao_id: "a1" },
      { id: "n2", tipo: "etapa_cancelada", texto: "t2", criada_em: "2026-12-09T11:00:00Z", autor_id: "u1", autor_nome: "Ana", plano_id: "p1", no_plano_id: "i1", acao_id: null },
    ]);
    repo.idsLidos.mockResolvedValue(new Set(["n1"]));
    const resposta = await notificacoesService.listar(admin());
    expect(resposta.naoLidas).toBe(1);
    expect(resposta.itens.map((n) => [n.id, n.lida])).toEqual([["n1", true], ["n2", false]]);
    expect(repo.listarRecentes).toHaveBeenCalledWith("u-admin", 50);
  });

  it("marcar sem ids leva todas as da lista; com ids, só as pedidas", async () => {
    repo.listarRecentes.mockResolvedValue([{ id: "n1" }, { id: "n2" }]);
    await notificacoesService.marcarLidas(admin());
    expect(repo.marcarLidas).toHaveBeenLastCalledWith("u-admin", ["n1", "n2"]);
    await notificacoesService.marcarLidas(admin(), ["n2"]);
    expect(repo.marcarLidas).toHaveBeenLastCalledWith("u-admin", ["n2"]);
    await expect(notificacoesService.marcarLidas(sessao([]), ["n2"])).rejects.toMatchObject({ status: 403 });
  });
});
