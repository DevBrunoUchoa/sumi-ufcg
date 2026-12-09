import { HttpError } from "../../lib/http-error.js";
import { pode } from "../auth/auth.can.js";
import type { SessaoUsuario } from "../auth/auth.types.js";
import type { ActionItem, Item, Plan, Stage } from "../planning/planning.types.js";
import { notificacaoRepo } from "./notificacoes.repository.js";

const LIMITE_LISTA = 50;
const TITULOS_NO_TEXTO = 3;

export interface Notificacao {
  id: string;
  tipo: string;
  texto: string;
  criadaEm: string;
  autor: string;
  planoId: string | null;
  itemId: string | null;
  acaoId: string | null;
  lida: boolean;
}

export interface CancelamentoDeEtapas {
  item: Item;
  etapas: { action: ActionItem; task: Stage }[];
}

function exigirAdministrador(sessao: SessaoUsuario): asserts sessao is SessaoUsuario & { user: NonNullable<SessaoUsuario["user"]> } {
  if (!sessao.authenticated || !sessao.user) throw new HttpError(401, "Autenticação necessária");
  if (!pode(sessao, "model.manage")) throw new HttpError(403, "Sem permissão para ver as notificações");
}

export function textoDeCancelamento({ item, etapas }: CancelamentoDeEtapas): string {
  if (etapas.length === 1) {
    const { action, task } = etapas[0]!;
    const justificativa = task.justification.trim();
    return `Etapa “${task.title}” cancelada na ação ${action.code} (iniciativa ${item.code} · ${item.title}).${justificativa ? ` Justificativa: ${justificativa}` : ""}`;
  }
  const titulos = etapas.slice(0, TITULOS_NO_TEXTO).map(({ task }) => `“${task.title}”`).join(", ");
  const resto = etapas.length - TITULOS_NO_TEXTO;
  const justificativa = etapas.map(({ task }) => task.justification.trim()).find(Boolean);
  return `${etapas.length} etapas canceladas na iniciativa ${item.code} · ${item.title}: ${titulos}${resto > 0 ? ` e mais ${resto}` : ""}.${justificativa ? ` Justificativa: ${justificativa}` : ""}`;
}

export const notificacoesService = {
  // Melhor esforço: chamado depois do salvamento do plano, e quem chama
  // captura o erro — uma notificação que falha nunca desfaz nem atrasa o
  // que o usuário acabou de salvar.
  async registrarCancelamentos(autor: SessaoUsuario, plano: Plan, cancelamentos: CancelamentoDeEtapas[]): Promise<void> {
    for (const cancelamento of cancelamentos) {
      const acoes = new Set(cancelamento.etapas.map(({ action }) => action.id));
      await notificacaoRepo.inserir({
        tipo: "etapa_cancelada",
        texto: textoDeCancelamento(cancelamento),
        autor_id: autor.user?.id ?? null,
        autor_nome: autor.user?.name ?? "",
        plano_id: plano.id,
        no_plano_id: cancelamento.item.id,
        acao_id: acoes.size === 1 ? [...acoes][0]! : null,
      });
    }
  },

  async listar(sessao: SessaoUsuario): Promise<{ itens: Notificacao[]; naoLidas: number }> {
    exigirAdministrador(sessao);
    const linhas = await notificacaoRepo.listarRecentes(sessao.user.id, LIMITE_LISTA);
    const lidas = await notificacaoRepo.idsLidos(sessao.user.id, linhas.map((linha) => linha.id));
    const itens = linhas.map((linha) => ({
      id: linha.id,
      tipo: linha.tipo,
      texto: linha.texto,
      criadaEm: linha.criada_em,
      autor: linha.autor_nome,
      planoId: linha.plano_id,
      itemId: linha.no_plano_id,
      acaoId: linha.acao_id,
      lida: lidas.has(linha.id),
    }));
    return { itens, naoLidas: itens.filter((item) => !item.lida).length };
  },

  // Sem ids, marca como lidas todas as que a pessoa está vendo na lista.
  async marcarLidas(sessao: SessaoUsuario, ids?: string[]): Promise<void> {
    exigirAdministrador(sessao);
    const alvo = ids?.length ? ids : (await notificacaoRepo.listarRecentes(sessao.user.id, LIMITE_LISTA)).map((linha) => linha.id);
    await notificacaoRepo.marcarLidas(sessao.user.id, alvo);
  },
};
