# Guardião API

API Node.js com PostgreSQL, organizada em camadas:

- `src/models`: modelos e validação de contratos e parcelas.
- `src/repositories`: consultas e persistência PostgreSQL.
- `src/services`: operações e regras de aplicação.
- `src/controllers`: adaptação das operações para as respostas HTTP.
- `src/config`: configuração da conexão PostgreSQL.
- `src/server.js`: inicialização, CORS e roteamento HTTP.

Fluxo de uma requisição: Controller → Service → Repository → PostgreSQL. Os dados ficam normalizados nas tabelas `contracts` e `contract_installments`, sem armazenar o contrato inteiro em uma coluna JSON. O Repository migra a tabela legada `guardiao_cases` na inicialização.

Rotas principais: `GET /api/contracts`, `PUT /api/contracts` e `GET /health`.

Para iniciar localmente, configure `.env` a partir de `.env.example` e execute `npm run dev`.

## Autenticação

Configure também `AUTH_TOKEN_SECRET` com `openssl rand -base64 48`, usando um segredo aleatório exclusivo. A API cria `users` e `password_reset_tokens`; `contracts.user_id` vincula cada contrato ao seu proprietário. As rotas `/api/contracts` e demais rotas privadas exigem `Authorization: Bearer <token>`.

Rotas públicas:

- `POST /api/auth/register` (`name`, `email`, `password`)
- `POST /api/auth/login` (`email`, `password`)
- `POST /api/auth/google` (`idToken`)
- `POST /api/auth/forgot-password` (`email`)
- `POST /api/auth/reset-password` (`token`, `password`)

Para o Google, configure no app os client IDs de Web, Android e iOS e liste os mesmos valores em `GOOGLE_CLIENT_IDS` na API. O fluxo OAuth retorna pelo esquema `guardiao://`; para testar no Android/iOS é necessária uma development build, pois o Expo Go não permite personalizar esse esquema.

Para recuperação de senha em produção, configure `RESEND_API_KEY`, `AUTH_EMAIL_FROM` e `APP_WEB_URL`. Em desenvolvimento, sem essas variáveis, o link de recuperação é impresso no log da API.
