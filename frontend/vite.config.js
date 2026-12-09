import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { developmentSessions } from './dev/session-fixtures.js';
import { handleDevelopmentLogin } from './dev/local-login.js';
import { localDevelopmentWorkspace } from './dev/local-workspace.js';

// Middleware exclusivo do servidor de desenvolvimento (apply: 'serve') —
// simula entrada/consulta/saída de sessão e GET /__dev/planning/workspace para que a
// interface funcione sem o backend real enquanto se desenvolve só o
// frontend. Nunca entra no build de produção (dist/frontend), que fala
// exclusivamente com a API HTTP real (ver src/auth/session-client.js e
// src/planning-client.js, e docs/architecture.md).
function developmentSession() {
  return {
    name: 'sumi-development-session',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method === 'POST' && request.url?.split('?')[0] === '/api/v1/auth/login') {
          handleDevelopmentLogin(request, response);
          return;
        }
        if (request.method === 'POST' && request.url?.split('?')[0] === '/api/v1/auth/logout') {
          // Mantém a consulta pública após encerrar a sessão local.
          response.statusCode = 204;
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader('Set-Cookie', 'sumi_dev_session=public; Path=/; HttpOnly; SameSite=Lax');
          response.end();
          return;
        }
        if (request.method === 'GET' && request.url?.split('?')[0] === '/__dev/planning/workspace') {
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          try {
            response.end(JSON.stringify(localDevelopmentWorkspace()));
          } catch (error) {
            response.statusCode = 500;
            response.end(JSON.stringify({ error: error.message }));
          }
          return;
        }
        if (request.method === 'GET' && request.url?.split('?')[0] === '/api/v1/admin/usuarios') {
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          response.end(JSON.stringify(['administrator', 'axis_contributor', 'axis_reviewer'].map((profile) => {
            const { id, name: nome, email } = developmentSessions[profile].user;
            return { id, nome, email, papelAdmin: profile === 'administrator' };
          })));
          return;
        }
        // Usuários cadastrados (id e nome) para os responsáveis das ações.
        if (request.method === 'GET' && request.url?.split('?')[0] === '/api/v1/usuarios') {
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          response.end(JSON.stringify(['administrator', 'axis_contributor', 'axis_reviewer'].map((profile) => ({ id: developmentSessions[profile].user.id, nome: developmentSessions[profile].user.name }))));
          return;
        }
        // Avisos da SEPLAN (prévia local): uma notificação de exemplo, para ver o sino sem backend.
        if (request.url?.split('?')[0] === '/api/v1/notificacoes' && request.method === 'GET') {
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Cache-Control', 'no-store');
          const itens = [{ id: 'dev-n1', tipo: 'etapa_cancelada', texto: 'Etapa “Elaborar a minuta da portaria” cancelada na ação 8.1.3.1 (iniciativa 8.1.3 · Elaborar o Plano de Gestão de Riscos da UFCG). Justificativa: Mudou a prioridade.', criadaEm: new Date().toISOString(), autor: 'Usuário do Eixo', planoId: 'pdi', itemId: 'riscos', acaoId: 'comissao', lida: devNotificationsRead }];
          response.end(JSON.stringify({ itens, naoLidas: devNotificationsRead ? 0 : 1 }));
          return;
        }
        if (request.url?.split('?')[0] === '/api/v1/notificacoes/lidas' && request.method === 'POST') {
          devNotificationsRead = true;
          response.statusCode = 204;
          response.end();
          return;
        }
        const profileMatch = request.url?.match(/^\/__dev\/session\/(administrator|public|axis_contributor|axis_reviewer)$/);
        if (request.method === 'GET' && profileMatch) {
          response.statusCode = 302;
          response.setHeader('Set-Cookie', `sumi_dev_session=${profileMatch[1]}; Path=/; HttpOnly; SameSite=Lax`);
          response.setHeader('Location', '/');
          response.end();
          return;
        }
        if (request.method !== 'GET' || request.url?.split('?')[0] !== '/api/v1/auth/session') return next();
        const cookie = request.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith('sumi_dev_session='));
        let selected = 'public';
        try { if (cookie) selected = decodeURIComponent(cookie.split('=').slice(1).join('=')); } catch { /* Cookie inválido permanece público. */ }
        response.statusCode = 200;
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.end(JSON.stringify(Object.hasOwn(developmentSessions, selected) ? developmentSessions[selected] : developmentSessions.public));
      });
    },
  };
}

let devNotificationsRead = false;

export default defineConfig(({ mode }) => ({
  // O middleware de sessão de desenvolvimento só entra quando ninguém pediu
  // explicitamente a API real (VITE_DATA_SOURCE=http) — permite rodar
  // `pnpm --filter frontend dev` contra o backend/Supabase de verdade.
  plugins: [tailwindcss(), ...(mode === 'development' && process.env.VITE_DATA_SOURCE !== 'http' ? [developmentSession()] : [])],
  build: {
    outDir: '../dist/frontend',
    emptyOutDir: true,
  },
}));
