# API do SUMI

Todas as rotas respondem JSON, exceto os downloads. A autenticação é um cookie
`httpOnly` de sessão (ver [arquitetura](architecture.md#autenticação-e-sessão));
toda resposta de `/api/*` sai com `Cache-Control: private, no-store`. Erros têm o
formato `{ "error": "mensagem", "details"?: … }`. Códigos usados: `400` dados
inválidos, `401` sem sessão, `403` sem permissão (ou eixo travado), `404`,
`409` conflito, `429` excesso de tentativas.

A permissão exigida em cada gravação do workspace é decidida **por mudança**
(o servidor compara o estado salvo com o enviado), não por rota.

## Saúde
| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | `{status, uptime}` |

## Autenticação (`/api/v1/auth`)
| Método | Rota | Descrição |
|---|---|---|
| POST | `/login` | `{email, senha}` → sessão; define o cookie. 10 falhas/15 min por e-mail → `429` |
| POST | `/logout` | Encerra a sessão |
| GET | `/session` | Sessão atual (`401` se ausente/expirada) |
| POST | `/esqueci-senha` | Sempre `204` (não revela se o e-mail existe); 5 pedidos/hora por e-mail |
| POST | `/redefinir-senha` | `{token, novaSenha}`; derruba as sessões abertas do usuário |
| POST | `/alterar-senha` | Logado: `{senhaAtual, novaSenha}`; mantém só a sessão atual |

`GET /api/v1/usuarios` — `{id, nome}` dos usuários, para quem tem acesso interno
(escolha de responsáveis por ação).

## Usuários (`/api/v1/admin/usuarios`) — Administrador Estratégico
`GET` lista · `POST` cria · `PATCH /:id` altera nome, papel ou senha (troca de
senha derruba as sessões da pessoa) · `DELETE /:id` remove.

## Planejamento (`/api/v1/planning`)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/workspace` | Planos, eixos, objetivos e itens visíveis para a sessão |
| PUT | `/workspace` | Grava o workspace inteiro (corpo até 20 MB). Inclui a **trava de eixo** (`axes[].locked`): só o Administrador Estratégico bloqueia/desbloqueia; em eixo travado os demais perfis só leem |
| DELETE | `/planos/:id` | Remove um plano (Administrador Estratégico) |
| GET | `/importacao/modelo` | Planilha modelo em branco |
| GET | `/planos/:planId/exportacao` | Exporta o plano em planilha |
| POST | `/planos/:planId/importacao` | Importa planilha (`multipart`, campo `arquivo`) |
| GET | `/eixos/:eixoId/versoes` | Histórico de versões importadas do eixo |
| GET | `/eixo-versoes/:versaoId/url` · `/arquivo` | URL assinada / download do arquivo da versão |
| GET/POST | `/itens/:itemId/anexos` | Lista / envia anexo (`multipart`, campo `arquivo`) |
| GET | `/anexos/:anexoId/url` | URL assinada do anexo |
| DELETE | `/anexos/:anexoId` | Remove anexo |

## Avisos (`/api/v1/notificacoes`) — Administrador Estratégico
`GET` lista avisos (ex.: etapa cancelada) e a contagem de não lidos ·
`POST /lidas` marca como lidos.

## Rotas cruas de plano (`/tipos-plano`, `/nos-plano`)
CRUD direto do motor de planos. **Não são usadas pelo frontend** e exigem o
Administrador Estratégico (antes de dez/2026 estavam abertas, sem login).
