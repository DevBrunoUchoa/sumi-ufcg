import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  buscarPorEmail: vi.fn(),
  buscarPorId: vi.fn(),
  atualizar: vi.fn(),
  criarToken: vi.fn(),
  buscarValido: vi.fn(),
  marcarUsado: vi.fn(),
  enviar: vi.fn(),
  removerSessoes: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./auth.repository.js", () => ({
  usuarioRepository: { buscarPorEmail: mocks.buscarPorEmail, buscarPorId: mocks.buscarPorId, atualizar: mocks.atualizar },
  sessaoRepository: { removerPorUsuario: mocks.removerSessoes },
  eixoRepository: {},
  redefinicaoSenhaRepository: { criar: mocks.criarToken, buscarValido: mocks.buscarValido, marcarUsado: mocks.marcarUsado },
}));

vi.mock("../../lib/mailer.js", () => ({
  mailer: { enviar: mocks.enviar },
}));

import { authService } from "./auth.service.js";
import { gerarHashSenha, verificarSenha } from "../../lib/password.js";

describe("alterarSenha (o próprio usuário, logado)", () => {
  beforeEach(() => vi.clearAllMocks());
  const usuario = () => ({ id: "u1", nome: "Maria", email: "maria@ufcg.edu.br", senhaHash: gerarHashSenha("senha-antiga"), papelAdmin: false, criadoEm: "", atualizadoEm: "" });

  it("recusa quando a senha atual não confere, sem gravar", async () => {
    mocks.buscarPorId.mockResolvedValue(usuario());
    await expect(authService.alterarSenha("u1", "errada", "senha-nova-123")).rejects.toMatchObject({ status: 400 });
    expect(mocks.atualizar).not.toHaveBeenCalled();
  });

  it("grava a nova senha quando a atual confere", async () => {
    mocks.buscarPorId.mockResolvedValue(usuario());
    await authService.alterarSenha("u1", "senha-antiga", "senha-nova-123");
    const [id, dados] = mocks.atualizar.mock.calls[0]!;
    expect(id).toBe("u1");
    expect(verificarSenha("senha-nova-123", dados.senhaHash)).toBe(true);
  });

  it("encerra as outras sessões, mantendo a atual", async () => {
    mocks.buscarPorId.mockResolvedValue(usuario());
    await authService.alterarSenha("u1", "senha-antiga", "senha-nova-123", "token-atual");
    expect(mocks.removerSessoes).toHaveBeenCalledWith("u1", "token-atual");
  });

  it("bloqueia depois de muitas senhas atuais erradas (429)", async () => {
    mocks.buscarPorId.mockResolvedValue(usuario());
    for (let i = 0; i < 10; i++) await expect(authService.alterarSenha("u-forca-bruta", "errada", "senha-nova-123")).rejects.toMatchObject({ status: 400 });
    await expect(authService.alterarSenha("u-forca-bruta", "senha-antiga", "senha-nova-123")).rejects.toMatchObject({ status: 429 });
  });
});

describe("solicitarRedefinicaoSenha", () => {
  beforeEach(() => vi.clearAllMocks());

  it("não cria token nem envia e-mail quando o e-mail não existe (não revela se existe)", async () => {
    mocks.buscarPorEmail.mockResolvedValue(null);
    await expect(authService.solicitarRedefinicaoSenha("ninguem@ufcg.edu.br")).resolves.toBeUndefined();
    expect(mocks.criarToken).not.toHaveBeenCalled();
    expect(mocks.enviar).not.toHaveBeenCalled();
  });

  it("cria token e envia e-mail com o link de redefinição quando o e-mail existe", async () => {
    mocks.buscarPorEmail.mockResolvedValue({ id: "u1", nome: "Maria", email: "maria@ufcg.edu.br", senhaHash: "x", papelAdmin: false, criadoEm: "", atualizadoEm: "" });
    mocks.criarToken.mockResolvedValue("11111111-1111-1111-1111-111111111111");
    mocks.enviar.mockResolvedValue(undefined);

    await authService.solicitarRedefinicaoSenha("maria@ufcg.edu.br");

    expect(mocks.criarToken).toHaveBeenCalledWith(expect.objectContaining({ usuarioId: "u1" }));
    expect(mocks.enviar).toHaveBeenCalledTimes(1);
    const email = mocks.enviar.mock.calls[0]![0];
    expect(email.to).toBe("maria@ufcg.edu.br");
    expect(email.html).toContain("11111111-1111-1111-1111-111111111111");
  });

  it("não lança mesmo se o envio de e-mail falhar (melhor esforço)", async () => {
    mocks.buscarPorEmail.mockResolvedValue({ id: "u1", nome: "Maria", email: "maria@ufcg.edu.br", senhaHash: "x", papelAdmin: false, criadoEm: "", atualizadoEm: "" });
    mocks.criarToken.mockResolvedValue("token-1");
    mocks.enviar.mockRejectedValue(new Error("SMTP indisponível"));

    await expect(authService.solicitarRedefinicaoSenha("maria@ufcg.edu.br")).resolves.toBeUndefined();
  });
});

describe("redefinirSenha", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejeita token inválido/expirado sem tocar no usuário", async () => {
    mocks.buscarValido.mockResolvedValue(null);
    await expect(authService.redefinirSenha("token-invalido", "novaSenha123")).rejects.toMatchObject({ status: 400 });
    expect(mocks.atualizar).not.toHaveBeenCalled();
    expect(mocks.marcarUsado).not.toHaveBeenCalled();
  });

  it("atualiza a senha e marca o token como usado quando válido", async () => {
    mocks.buscarValido.mockResolvedValue({ usuarioId: "u1" });
    mocks.atualizar.mockResolvedValue(undefined);
    mocks.marcarUsado.mockResolvedValue(undefined);

    await authService.redefinirSenha("token-valido", "novaSenha123");

    expect(mocks.atualizar).toHaveBeenCalledWith("u1", expect.objectContaining({ senhaHash: expect.any(String) }));
    expect(mocks.marcarUsado).toHaveBeenCalledWith("token-valido");
    expect(mocks.removerSessoes).toHaveBeenCalledWith("u1");
  });
});

describe("autenticar — freio de força bruta", () => {
  beforeEach(() => vi.clearAllMocks());

  it("responde 429 após 10 falhas para o mesmo e-mail, sem consultar o banco de novo", async () => {
    mocks.buscarPorEmail.mockResolvedValue(undefined);
    for (let i = 0; i < 10; i++) await expect(authService.autenticar("alvo@ufcg.edu.br", "errada")).rejects.toMatchObject({ status: 401 });
    mocks.buscarPorEmail.mockClear();
    await expect(authService.autenticar("ALVO@ufcg.edu.br", "errada")).rejects.toMatchObject({ status: 429 });
    expect(mocks.buscarPorEmail).not.toHaveBeenCalled();
  });
});

describe("solicitarRedefinicaoSenha — limite por e-mail", () => {
  it("depois de 5 pedidos na hora, ignora em silêncio (sem criar token nem enviar)", async () => {
    mocks.buscarPorEmail.mockResolvedValue({ id: "u9", nome: "Maria <b>", email: "m@ufcg.edu.br" });
    mocks.criarToken.mockResolvedValue("tok");
    mocks.enviar.mockResolvedValue(undefined);
    for (let i = 0; i < 7; i++) await authService.solicitarRedefinicaoSenha("m@ufcg.edu.br");
    expect(mocks.criarToken).toHaveBeenCalledTimes(5);
    // O nome vai escapado no HTML do e-mail.
    expect(mocks.enviar.mock.calls[0]![0].html).toContain("Maria &lt;b&gt;");
  });
});
