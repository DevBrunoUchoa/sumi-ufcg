# Arquitetura do sistema

## Organização

O SUMI-UFCG adota um monólito modular organizado como workspace pnpm. A interface, o servidor e os módulos de domínio integram o mesmo repositório, compartilham o processo de validação e produzem uma única unidade de implantação da aplicação.

## Interface

A interface utiliza React, Vite e Tailwind CSS. O módulo `frontend` concentra componentes, páginas, navegação e comunicação com a API. O código entregue ao navegador recebe somente configurações públicas e não contém credenciais administrativas.

## Servidor

O servidor utiliza Node.js e Express (módulo `backend`) e concentra regras de negócio, autorização, validação de arquivos, importação de dados e acesso privilegiado aos serviços institucionais. A aplicação é iniciada por `pnpm start`, atende na porta `3000`, disponibiliza `GET /health` e, na imagem de produção, também serve os estáticos do frontend (`dist/frontend`) para manter uma única unidade de implantação.

## Persistência

A persistência utiliza PostgreSQL por meio do Supabase. O banco armazena dados dos planos institucionais, usuários, permissões, registros de acompanhamento e trilhas de auditoria. O esquema e suas alterações são mantidos por migrações versionadas no repositório (`supabase/migrations`).

O acesso administrativo ao Supabase permanece no servidor. A chave de serviço não é exposta no frontend. Backups, retenção e rotação dos registros seguem políticas explícitas para cada ambiente.

## Autenticação e sessão

A sessão é um cookie httpOnly opaco (não JWT), validado a cada requisição contra a tabela `sumi_sessao`. Não existe papel global de "Gestor do Eixo" ou "Responsável pelo Eixo" no banco — essas concessões são derivadas da presença do usuário em `managerIds`/`reviewerIds` de cada eixo do plano. Ver `backend/src/modules/auth` e `docs/adr/0005-integracao-workspace-real.md`.

### Proteções da autenticação

- Senhas com `scrypt` (sal por senha). O login e a troca de senha têm freio de força bruta em memória por e-mail (`backend/src/lib/rate-limit.ts`); o estado é por processo.
- Trocar a senha (própria, por e-mail ou pelo administrador) encerra as sessões antigas.
- A lista de eixos usada para calcular as concessões de cada requisição fica em cache por 5 s e é invalidada ao salvar o workspace.
- Textos de usuário colocados em e-mails HTML passam por `escaparHtml`.
- O limite de corpo JSON é 1 MB; só `PUT /api/v1/planning/workspace` aceita 20 MB.

## Trava de eixos (período de adequação)

Cada eixo tem `locked` no JSON `dados` (sem coluna própria). Só quem tem `model.manage` (Administrador Estratégico) muda a trava. Em eixo travado, `salvarPlano` roda os itens com uma sessão sem permissões de escrita, barra objetivos, remoções e anexos, e traduz o 403 na mensagem da trava; salvar sem alterar nada continua passando. No frontend, `canWithAxisLock` (`frontend/src/planning/axis-lock.js`) esconde os botões de escrita; o servidor é quem garante.

## Workspace do frontend

O frontend aprovado consome um único endpoint agregado (`GET/PUT /api/v1/planning/workspace`, módulo `backend/src/modules/planning`), que monta a árvore plano → eixo → objetivo → item a partir do motor genérico de `sumi_tipo_plano`/`sumi_no_plano` (módulo `planos`) somada a indicador, resultados, ações, etapas, riscos e histórico de cada item, guardados em tabelas próprias. A autorização de cada gravação é feita por item, comparando o estado antigo e o novo e exigindo a permissão correspondente à mudança (ver a ADR 0005 para os detalhes e as simplificações conhecidas).

## Build e implantação

O workspace utiliza Node.js 24 e pnpm 11, com um único lockfile. Os comandos da raiz coordenam desenvolvimento, lint e build dos módulos. O build da interface é reunido em `dist/frontend` (empacotado como estático). O build do servidor fica em `backend/dist`, ao lado do seu `node_modules`, já que o processo Node.js precisa resolver os pacotes do backend em tempo de execução — diferente do bundle da interface, que é autocontido.

A aplicação é empacotada em uma imagem Docker e executada com Docker Compose. O contêiner opera sem privilégios, utiliza filesystem somente leitura e limita a retenção dos logs. Configurações e credenciais são fornecidas por variáveis de ambiente.

## Decisões arquiteturais

As decisões e suas consequências são registradas no diretório `docs/adr`.
