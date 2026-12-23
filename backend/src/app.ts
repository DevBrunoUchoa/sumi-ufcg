import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middlewares/error-handler.js";
import { healthRouter } from "./routes/health.route.js";
import { planosRouter } from "./modules/planos/planos.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { sessionMiddleware } from "./modules/auth/auth.middleware.js";
import { planningRouter } from "./modules/planning/planning.routes.js";
import { anexosRouter } from "./modules/planning/anexos.routes.js";
import { importacaoRouter } from "./modules/planning/importacao.routes.js";
import { eixoVersoesRouter } from "./modules/planning/eixoVersoes.routes.js";
import { usuariosAdminRouter } from "./modules/auth/usuarios-admin.routes.js";
import { notificacoesRouter } from "./modules/notificacoes/notificacoes.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(
  helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          "script-src": [
            "'self'",
            "'unsafe-inline'",
            "'unsafe-eval'",
            "'wasm-unsafe-eval'",
            "blob:",
            "https://vlibras.gov.br",
            "https://*.vlibras.gov.br",
            "https://cdn.jsdelivr.net",
          ],
          "script-src-attr": ["'unsafe-inline'"],
          "connect-src": [
            "'self'",
            "blob:",
            "data:",
            "https://vlibras.gov.br",
            "https://*.vlibras.gov.br",
            "https://cdn.jsdelivr.net",
          ],
          "img-src": [
            "'self'",
            "data:",
            "blob:",
            "https://vlibras.gov.br",
            "https://*.vlibras.gov.br",
            "https://cdn.jsdelivr.net",
          ],
          "media-src": [
            "'self'",
            "blob:",
            "https://vlibras.gov.br",
            "https://*.vlibras.gov.br",
            "https://cdn.jsdelivr.net",
          ],
          "worker-src": ["'self'", "blob:"],
          "child-src": ["'self'", "blob:", "https://vlibras.gov.br", "https://*.vlibras.gov.br"],
          "frame-src": ["'self'", "blob:", "https://vlibras.gov.br", "https://*.vlibras.gov.br"],
        },
      },
    }),
  );
  // CORS: sem CORS_ORIGINS reflete a origem (comportamento anterior; em produção
  // o frontend é servido pelo próprio backend, então não há chamada cross-origin).
  // Com CORS_ORIGINS (lista separada por vírgula) só essas origens passam.
  const origensPermitidas = env.CORS_ORIGINS?.split(",").map((origem) => origem.trim()).filter(Boolean);
  app.use(cors({ origin: origensPermitidas?.length ? origensPermitidas : true, credentials: true }));
  // O PUT do workspace envia todos os planos de uma vez (sem persistência
  // incremental por item) — o padrão de 100kb do express.json() já é
  // insuficiente com poucos planos preenchidos. O limite alto vale só para
  // essa rota; as demais (inclusive as públicas, como login) ficam em 1mb,
  // para ninguém sem sessão fazer o servidor processar corpos de 20mb.
  app.use("/api/v1/planning/workspace", express.json({ limit: "20mb" }));
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({ logger }));

  app.use(healthRouter);

  // sessionMiddleware resolve req.sumiSession (cookie -> usuário -> concessões,
  // ou "consulta pública" quando não há cookie válido) para todas as rotas.
  app.use(sessionMiddleware);

  // Toda resposta de /api/* varia por sessão (o mesmo GET devolve dados
  // diferentes dependendo do cookie), mas nenhuma rota aqui declarava isso —
  // sem Cache-Control, um cache intermediário (CDN/edge da hospedagem do
  // frontend, proxy corporativo) pode reter e reservir a resposta de uma
  // sessão para outra. Visto em produção: o workspace autenticado de um
  // usuário aparecia para outra sessão (ou a pública aparecia para quem
  // tinha acabado de logar) por causa de cache de borda que não varia por
  // cookie. private+no-store cobre isso para toda a API de uma vez, sem
  // depender de cada rota lembrar de declarar.
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });

  // Rotas de domínio entram aqui conforme forem implementadas em src/modules/*.
  app.use(authRouter);
  app.use(usuariosAdminRouter);
  app.use(planningRouter);
  app.use(anexosRouter);
  app.use(importacaoRouter);
  app.use(eixoVersoesRouter);
  app.use(notificacoesRouter);
  app.use(planosRouter);
  // app.use(indicadoresRouter); app.use(riscosRouter);

  // Em produção (imagem Docker), o build do frontend fica em <raiz>/dist/frontend
  // (ver Dockerfile e docs/architecture.md — unidade única de implantação).
  // Resolvido a partir da localização deste arquivo compilado
  // (<raiz>/backend/dist/app.js), não do cwd — funciona independente de como
  // o processo é iniciado (pnpm --filter backend start, node backend/dist/index.js, etc.).
  // Em desenvolvimento essa pasta não existe: o frontend roda no próprio
  // servidor do Vite, então o app segue só como API.
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distFrontend = path.resolve(__dirname, "../../dist/frontend");
  if (fs.existsSync(distFrontend)) {
    app.use(express.static(distFrontend));
    // Qualquer GET não tratado pelas rotas acima (nem por express.static) é
    // uma rota do client-side router do frontend: devolve o index.html e
    // deixa o React decidir. Middleware simples em vez de app.get("*", ...)
    // porque o Express 5 (path-to-regexp v8) não aceita mais "*" solto como
    // padrão de rota.
    app.use((req, res, next) => {
      if (req.method !== "GET") return next();
      res.sendFile(path.join(distFrontend, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
