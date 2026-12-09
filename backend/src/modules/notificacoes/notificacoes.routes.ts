import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../../lib/http-error.js";
import { notificacoesService } from "./notificacoes.service.js";

export const notificacoesRouter = Router();

const corpoLidas = z.object({ ids: z.array(z.string().uuid()).max(100).optional() });

notificacoesRouter.get("/api/v1/notificacoes", async (req, res, next) => {
  try {
    res.json(await notificacoesService.listar(req.sumiSession));
  } catch (err) {
    next(err);
  }
});

notificacoesRouter.post("/api/v1/notificacoes/lidas", async (req, res, next) => {
  try {
    const corpo = corpoLidas.safeParse(req.body ?? {});
    if (!corpo.success) throw new HttpError(400, "Lista de notificações inválida");
    await notificacoesService.marcarLidas(req.sumiSession, corpo.data.ids);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
