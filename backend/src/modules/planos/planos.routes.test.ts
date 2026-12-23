import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import type { SessaoUsuario } from "../auth/auth.types.js";

vi.mock("./planos.service.js", () => ({ planosService: {} }));
import { exigirAdministradorEstrategico } from "./planos.routes.js";

const publica: SessaoUsuario = { authenticated: false, user: null, roles: [], grants: [{ permission: "plan.read_published", scope: { type: "global" } }] };
const gestor: SessaoUsuario = { authenticated: true, user: { id: "g", name: "G", email: null }, roles: [], grants: [{ permission: "item.edit", scope: { type: "axis", planId: "p", axisId: "a" } }] };
const admin: SessaoUsuario = { authenticated: true, user: { id: "a", name: "A", email: null }, roles: [], grants: [{ permission: "model.manage", scope: { type: "global" } }] };

function executar(sessao: SessaoUsuario | undefined) {
  const next = vi.fn() as unknown as NextFunction & ReturnType<typeof vi.fn>;
  exigirAdministradorEstrategico({ sumiSession: sessao } as Request, {} as Response, next);
  return (next as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { status?: number } | undefined;
}

describe("rotas cruas de planos (/tipos-plano, /nos-plano)", () => {
  it("negam acesso anônimo (401)", () => expect(executar(publica)?.status).toBe(401));
  it("negam usuário sem model.manage (403)", () => expect(executar(gestor)?.status).toBe(403));
  it("liberam o Administrador Estratégico", () => expect(executar(admin)).toBeUndefined());
});
