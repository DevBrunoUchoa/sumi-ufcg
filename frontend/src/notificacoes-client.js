// Notificações dentro do sistema (ata de 27/11): hoje, aviso à SEPLAN quando
// uma etapa é cancelada. Só o administrador consegue ler (o backend recusa
// os demais com 403).
const env = import.meta.env || {};
const API_BASE_URL = (env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, ...options });
  if (!response.ok) throw new Error(`Falha na requisição (${response.status}).`);
  return response.status === 204 ? null : response.json();
}

export const listarNotificacoes = () => request('/api/v1/notificacoes');
export const marcarNotificacoesLidas = (ids) => request('/api/v1/notificacoes/lidas', { method: 'POST', body: JSON.stringify(ids?.length ? { ids } : {}) });
