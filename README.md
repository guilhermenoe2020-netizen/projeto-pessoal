# DevStudy

Organizador pessoal de estudos: códigos, anotações, matérias, materiais,
metas e histórico, com universo de matérias no Início, busca global
(Ctrl+K) e assistente de IA. Mesma versão do espaço, em Vite + React,
pronta para hospedar no Vercel.

## Publicar no Vercel

1. Suba esta pasta no repositório privado do GitHub.
2. No Vercel: **Add New → Project**, escolha o repositório, **Deploy**
   (ele reconhece Vite sozinho).
3. Em **Settings → Environment Variables**, cadastre e faça **Redeploy**:

   ```
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   VITE_AI_API_URL=
   ```

   Valores que você já usa: URL e chave **anon public** do Supabase
   (Project Settings → API; nunca a `service_role`) e a URL do serviço
   de IA no Render, sem barra no final. Modelo em `.env.example`.

Sem as variáveis o site abre e salva no navegador; login, nuvem
(Supabase: Auth + RPC `sync_devstudy` + tabelas + Storage
`devstudy-images`) e IA (Render) ligam quando elas entram.

## Rodar local

```bash
npm install
npm run dev
```
