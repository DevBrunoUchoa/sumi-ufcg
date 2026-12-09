import { Router } from "express";
import { eixoVersoesService } from "./eixoVersoes.service.js";

export const eixoVersoesRouter = Router();

eixoVersoesRouter.get("/api/v1/planning/eixos/:eixoId/versoes", async (req, res, next) => {
  try {
    res.json(await eixoVersoesService.listar(req.sumiSession, req.params.eixoId));
  } catch (err) {
    next(err);
  }
});

eixoVersoesRouter.get("/api/v1/planning/eixo-versoes/:versaoId/url", async (req, res, next) => {
  try {
    res.json(await eixoVersoesService.gerarUrlDownload(req.sumiSession, req.params.versaoId));
  } catch (err) {
    next(err);
  }
});

eixoVersoesRouter.get("/api/v1/planning/eixo-versoes/:versaoId/arquivo", async (req, res, next) => {
  try {
    const { buffer, nomeArquivo, tipoMime } = await eixoVersoesService.baixarArquivo(req.sumiSession, req.params.versaoId);
    res.setHeader("Content-Type", tipoMime || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(nomeArquivo)}`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});
