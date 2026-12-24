# DevStudy

[![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat&logo=supabase&logoColor=white)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat&logo=vercel&logoColor=white)](https://vercel.com/)
[![Render](https://img.shields.io/badge/Render-46E3B7?style=flat&logo=render&logoColor=black)](https://render.com/)


**Organizador pessoal de estudos de programação.**

Aplicação web desenvolvida em React e TypeScript com o objetivo de organizar meus estudos de programação, utilizando o Supabase para salvar os dados e um assistente de IA para tirar dúvidas durante os estudos.

## Demonstração

### Início — Universo de matérias

<img src="img/inicio.png" alt="DevStudy - Início com universo de matérias, atividade da semana e metas" width="650">

### Anotações

<img src="img/anotacoes.png" alt="DevStudy - Anotações organizadas por matéria" width="650">

### Editor de código

<img src="img/codigos.png" alt="DevStudy - Editor de código em tela grande, com linhas numeradas" width="650">

### Assistente de IA

<img src="img/assistente.png" alt="DevStudy - Assistente de IA para dúvidas de estudo" width="650">

## Funcionalidades

- **Universo de matérias** — visualização orbital das matérias em Canvas 2D, com tamanho conforme códigos e anotações ligados a cada uma. Hover mostra status, progresso e última atividade; clique abre as anotações já filtradas.
- **Códigos** — editor em tela grande com linhas numeradas, linguagem, matéria, tags e descrição, com busca e filtros.
- **Anotações** — bloco de notas com páginas, imagens, filtro por matéria e exportação em Markdown.
- **Matérias e metas** — acompanhamento de progresso, prazos e conclusão.
- **Materiais** — links, vídeos e livros em PDF organizados por matéria, com leitor de PDF embutido.
- **Busca global** com `Ctrl+K` entre códigos, anotações e materiais, com ações rápidas de criação.
- **Assistente de IA** para tirar dúvidas de estudo, com limite de perguntas visível, timeout e tratamento de erro.
- **Nuvem** — conta e sincronização com o Supabase, com confirmação e backup automático antes de substituir dados, além de exportação e importação de backup em JSON.
- **Temas** — Dark, Light e Graphite.
- **Indicador de estado** — salvo, salvando, erro ou offline, sempre visível.

## Tecnologias utilizadas

- **React** e **TypeScript**
- **Vite** (build e servidor de desenvolvimento)
- **TanStack Query** (estado e cache dos dados)
- **Canvas 2D** (universo de matérias)
- **PDF.js** (leitor de PDF dos materiais)
- **Supabase** (autenticação, banco de dados e Storage de imagens)
- **Render** (API do assistente de IA)
- **Vercel** (hospedagem)

## Conceitos praticados

- Componentização e tipagem forte com React e TypeScript.
- Separação de responsabilidades: tela (`App.tsx`), regras e modelo (`domain.ts`), camada de dados e integrações (`api.ts`) e tema (`theme.css`).
- Segurança no front-end: escape contra XSS, validação de URLs e sanitização de importação de backup.
- Tratamento de erros com timeout, feedback visual e preservação de dados em caso de falha.
- Sincronização segura, com confirmação e backup automático antes de operações destrutivas.
- URLs assinadas do Storage renovadas ao abrir, sem gravar links expirados.
- Sessão renovada automaticamente antes de buscar imagens, sem fingir conta conectada quando ela expira.
- Roteamento por hash, mantendo a seção ao recarregar a página.
- Acessibilidade: foco visível, rótulos acessíveis e respeito a `prefers-reduced-motion`.
- Configuração por variáveis de ambiente, sem chaves no código nem no repositório.

## Estrutura do projeto

```
devstudy/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── vercel.json         # framework, build e rewrite de SPA no Vercel
├── .env.example        # modelo das variáveis de ambiente (sem valores)
├── public/
│   └── favicon.svg
├── src/
│   ├── main.tsx        # entrada do React e do TanStack Query
│   ├── App.tsx         # telas, universo de matérias e assistente de IA
│   ├── PdfViewer.tsx   # leitor de PDF dos materiais
│   ├── domain.ts       # modelo e regras dos dados
│   ├── api.ts          # dados locais, Supabase, sincronização e IA
│   ├── platform.ts     # adaptação da plataforma
│   └── theme.css       # temas Dark, Light e Graphite
├── img/                # imagens deste README
└── README.md
```

## Implantação

**Front-end:** Vercel
**Back-end:** Supabase (autenticação, banco e Storage) e Render (IA)

As variáveis de ambiente ficam cadastradas em **Settings → Environment Variables** do projeto no Vercel; nenhum valor vai para o repositório.

## Como executar o projeto

Pré-requisitos: [Node.js](https://nodejs.org/) e um projeto no Supabase.

1. Clone o repositório:

   ```bash
   git clone https://github.com/guilhermenoe2020-netizen/projeto-pessoal.git
   ```

2. Acesse a pasta do projeto e instale as dependências:

   ```bash
   cd projeto-pessoal
   npm install
   ```

3. Crie o arquivo `.env` a partir do modelo:

   ```bash
   cp .env.example .env
   ```

4. Preencha o `.env` com suas credenciais:

   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
   VITE_AI_API_URL=https://seu-servico.onrender.com
   ```

   > Nunca coloque a chave `service_role` do Supabase nem a chave da IA no front-end. A chave da IA fica somente no servidor (Render). Sem as variáveis, o site abre e salva no navegador; login, nuvem e IA ligam quando elas entram.
   >
   > O assistente de IA depende de um serviço próprio que desenvolvi e hospedei no Render. Para usar a IA ao clonar o projeto, é preciso criar um serviço equivalente e configurar a variável `VITE_AI_API_URL`.

5. Rode em desenvolvimento:

   ```bash
   npm run dev
   ```

6. Para gerar a versão de produção:

   ```bash
   npm run build
   ```

## Licença

Projeto pessoal, feito para estudo e uso próprio.
