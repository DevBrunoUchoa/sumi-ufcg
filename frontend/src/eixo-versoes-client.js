// Cliente HTTP para o histórico versionado de importações por eixo
// (arquivo original retido + retrato de cobertura/riscos por período).
const env = import.meta.env || {};
const API_BASE_URL = (env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request(path) {
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Falha na requisição (${response.status}).`);
  }
  return response.json();
}

export const listarVersoesEixo = (eixoId) => request(`/api/v1/planning/eixos/${eixoId}/versoes`);
export const obterUrlVersaoEixo = (versaoId) => request(`/api/v1/planning/eixo-versoes/${versaoId}/url`);

export async function baixarArquivoVersaoEixo(versao) {
  const response = await fetch(`${API_BASE_URL}/api/v1/planning/eixo-versoes/${versao.id}/arquivo`, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw new Error(`Falha ao baixar o arquivo (${response.status}).`);
  const blobUrl = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement('a'), { href: blobUrl, download: versao.arquivoNome });
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
