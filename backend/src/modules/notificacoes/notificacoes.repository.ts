import { supabase } from "../../lib/supabase.js";
import { HttpError } from "../../lib/http-error.js";

export interface NotificacaoRow {
  id: string;
  tipo: string;
  texto: string;
  criada_em: string;
  autor_id: string | null;
  autor_nome: string;
  plano_id: string | null;
  no_plano_id: string | null;
  acao_id: string | null;
}

export type NovaNotificacao = Omit<NotificacaoRow, "id" | "criada_em">;

function tratarErro(erro: { message: string } | null, contexto: string): void {
  if (erro) throw new HttpError(500, `${contexto}: ${erro.message}`);
}

export const notificacaoRepo = {
  async inserir(linha: NovaNotificacao): Promise<void> {
    const { error } = await supabase.from("sumi_notificacao").insert(linha);
    tratarErro(error, "Falha ao registrar notificação");
  },
  // Quem fez a ação não precisa ser avisado dela: sai da lista dele.
  async listarRecentes(usuarioId: string, limite: number): Promise<NotificacaoRow[]> {
    const { data, error } = await supabase
      .from("sumi_notificacao")
      .select("*")
      .or(`autor_id.is.null,autor_id.neq.${usuarioId}`)
      .order("criada_em", { ascending: false })
      .limit(limite);
    tratarErro(error, "Falha ao carregar notificações");
    return (data ?? []) as NotificacaoRow[];
  },
  async idsLidos(usuarioId: string, ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const { data, error } = await supabase.from("sumi_notificacao_lida").select("notificacao_id").eq("usuario_id", usuarioId).in("notificacao_id", ids);
    tratarErro(error, "Falha ao carregar leituras");
    return new Set((data ?? []).map((linha) => linha.notificacao_id as string));
  },
  async marcarLidas(usuarioId: string, ids: string[]): Promise<void> {
    if (!ids.length) return;
    const { error } = await supabase
      .from("sumi_notificacao_lida")
      .upsert(ids.map((id) => ({ usuario_id: usuarioId, notificacao_id: id })), { onConflict: "usuario_id,notificacao_id", ignoreDuplicates: true });
    tratarErro(error, "Falha ao marcar notificações como lidas");
  },
};
