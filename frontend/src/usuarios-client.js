import { useEffect, useState } from 'react';

// Usuários cadastrados (só id e nome), para escolher e mostrar os
// responsáveis de uma ação — pedido da ata: o Gestor do Eixo atribui
// responsáveis entre as pessoas cadastradas pelo Administrador. Não é a lista
// administrativa (admin-client.js), que tem e-mail e papel e é só do admin.
const env = import.meta.env || {};
const API_BASE_URL = (env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Falha na requisição (${response.status}).`);
  }
  return response.status === 204 ? null : response.json();
}

export const listarUsuariosDoSistema = () => request('/api/v1/usuarios');

// Troca da própria senha por quem está logado (ata: o usuário não conseguia
// trocar a senha sem ser administrador).
export const alterarMinhaSenha = (senhaAtual, novaSenha) => request('/api/v1/auth/alterar-senha', { method: 'POST', body: JSON.stringify({ senhaAtual, novaSenha }) });

// Uma busca por carga da página basta: a lista só muda quando o admin
// cadastra alguém. Sem acesso (ou na prévia sem backend), fica vazia e os
// nomes simplesmente não aparecem.
let usuariosEmCache = null;

export function useUsuariosDoSistema() {
  const [usuarios, setUsuarios] = useState(() => usuariosEmCache?.lista || []);
  useEffect(() => {
    let ativo = true;
    if (!usuariosEmCache) {
      const entrada = { lista: [], promessa: null };
      // Falhou (sem sessão ainda, rede): não guarda, a próxima tela tenta de novo.
      entrada.promessa = listarUsuariosDoSistema()
        .then((lista) => { entrada.lista = lista; return lista; })
        .catch(() => { if (usuariosEmCache === entrada) usuariosEmCache = null; return []; });
      usuariosEmCache = entrada;
    }
    usuariosEmCache.promessa.then((lista) => { if (ativo) setUsuarios(lista); });
    return () => { ativo = false; };
  }, []);
  return usuarios;
}

export function nomesDosResponsaveis(usuarios, ids = []) {
  const porId = new Map(usuarios.map((usuario) => [usuario.id, usuario.nome]));
  return ids.map((id) => porId.get(id)).filter(Boolean);
}
