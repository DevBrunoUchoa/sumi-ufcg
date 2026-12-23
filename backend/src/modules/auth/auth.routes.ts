import { Router } from "express";
import { definirCookieSessao, lerCookie, limparCookieSessao } from "../../lib/cookies.js";
import { AUTH_SESSION_PATH, type UnauthenticatedSessionError } from "./auth.contract.js";
import { authService, DURACAO_SESSAO_MS, NOME_COOKIE_SESSAO } from "./auth.service.js";
import { HttpError } from "../../lib/http-error.js";
import { usuarioRepository } from "./auth.repository.js";
import { alterarSenhaSchema, esqueciSenhaSchema, loginSchema, parseOrLancar, redefinirSenhaSchema } from "./auth.schema.js";

export const authRouter = Router();

const SESSAO_AUSENTE: UnauthenticatedSessionError = {
  error: { code: "UNAUTHENTICATED", message: "Sessão institucional ausente ou expirada." },
};

authRouter.post("/api/v1/auth/login", async (req, res, next) => {
  try {
    const input = parseOrLancar(loginSchema, req.body);
    const { sessao, token } = await authService.autenticar(input.email, input.senha);
    definirCookieSessao(res, NOME_COOKIE_SESSAO, token, Math.floor(DURACAO_SESSAO_MS / 1000));
    res.json(sessao);
  } catch (err) {
    next(err);
  }
});

authRouter.post("/api/v1/auth/logout", async (req, res, next) => {
  try {
    const token = lerCookie(req, NOME_COOKIE_SESSAO);
    await authService.encerrar(token);
    limparCookieSessao(res, NOME_COOKIE_SESSAO);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.post("/api/v1/auth/esqueci-senha", async (req, res, next) => {
  try {
    const input = parseOrLancar(esqueciSenhaSchema, req.body);
    await authService.solicitarRedefinicaoSenha(input.email);
    // 204 sempre, exista ou não o e-mail — não dá pra confirmar/negar
    // cadastro por essa rota (ver authService.solicitarRedefinicaoSenha).
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.post("/api/v1/auth/redefinir-senha", async (req, res, next) => {
  try {
    const input = parseOrLancar(redefinirSenhaSchema, req.body);
    await authService.redefinirSenha(input.token, input.novaSenha);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.post("/api/v1/auth/alterar-senha", async (req, res, next) => {
  try {
    const usuarioId = req.sumiSession.authenticated ? req.sumiSession.user?.id : undefined;
    if (!usuarioId) throw new HttpError(401, "Entre no SUMI para trocar a senha.");
    const input = parseOrLancar(alterarSenhaSchema, req.body);
    await authService.alterarSenha(usuarioId, input.senhaAtual, input.novaSenha, lerCookie(req, NOME_COOKIE_SESSAO));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

/**
 * Usuários cadastrados (só id e nome) para escolher e mostrar os responsáveis
 * de uma ação — pedido da ata: o Gestor do Eixo atribui responsáveis entre as
 * pessoas cadastradas pelo Administrador. Não é a lista administrativa
 * (/api/v1/admin/usuarios), que tem e-mail e papel: basta ter acesso interno
 * a algum plano.
 */
authRouter.get("/api/v1/usuarios", async (req, res, next) => {
  try {
    const temAcessoInterno = req.sumiSession.authenticated && req.sumiSession.grants.some((grant) => grant.permission === "plan.read_internal");
    if (!temAcessoInterno) throw new HttpError(403, "Sem acesso à lista de usuários.");
    const usuarios = await usuarioRepository.listar();
    res.json(usuarios.map((usuario) => ({ id: usuario.id, nome: usuario.nome })));
  } catch (err) {
    next(err);
  }
});

authRouter.get(AUTH_SESSION_PATH, async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const token = lerCookie(req, NOME_COOKIE_SESSAO);
    const sessao = await authService.carregarSessaoPorToken(token);
    if (!sessao) {
      res.status(401).json(SESSAO_AUSENTE);
      return;
    }
    res.json(sessao);
  } catch (err) {
    next(err);
  }
});
