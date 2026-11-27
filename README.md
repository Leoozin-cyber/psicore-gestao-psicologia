# PsiCore — Sistema de Gestão de Profissionais de Psicologia e Pacientes

Aplicação web full-stack desenvolvida em **Node.js + TypeScript + Express + MySQL** com front-end em **HTML, CSS e JavaScript puro**, oferecendo autenticação JWT com revogação de sessão, controle de acesso baseado em perfis (**RBAC**), auditoria imutável e **Agenda Multiárea com Confirmação de Atendimento**.

## Arquitetura e Tecnologias
- **Back-end:** Node.js, TypeScript, Express, `mysql2`, `bcryptjs`, `jsonwebtoken`, `dotenv`, `cors`
- **Banco de Dados:** MySQL (`psicore_db` com 8 tabelas relacionais)
- **Front-end:** HTML5, CSS3 e JavaScript (SPA leve servida em `public/`)

## Estrutura de Pastas
```text
psicore/
├── database/schema.sql        # Criação do banco, tabelas e carga inicial
├── public/                    # Front-end (index.html, styles.css, app.js)
├── src/
│   ├── config/                # Variáveis de ambiente e pool MySQL
│   ├── controllers/           # Camada HTTP da API
│   ├── database/seed.ts       # Geração de hashes bcrypt dos usuários demo
│   ├── middlewares/           # Autenticação JWT, RBAC e tratamento de erros
│   ├── repositories/          # Consultas SQL parametrizadas
│   ├── routes/                # Definição de rotas (/api/*)
│   ├── services/              # Regras de negócio
│   ├── types/                 # Tipagens TypeScript
│   ├── utils/                 # Criptografia e validações
│   ├── app.ts                 # Configuração do Express
│   └── server.ts              # Inicialização do servidor
├── tests/                     # Testes automatizados
├── .env.example               # Exemplo de variáveis de ambiente
└── package.json