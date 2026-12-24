// Camada de dados do DevStudy hospedado (Vercel).
// Mesma interface que a tela usa no espaço; por trás:
// - dados locais no navegador (chave devstudy_data, igual ao original)
// - login, tabelas, sync (RPC sync_devstudy) e imagens no Supabase
// - assistente de IA no backend do Render
// Configuração pelas variáveis de ambiente do Vercel (ver .env.example).
// Sem as variáveis, o site funciona salvando no navegador e login,
// nuvem e IA avisam que falta configurar — nada quebra.

import type { DevStudyData } from "./domain";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";
const AI_API_URL = (import.meta.env.VITE_AI_API_URL ?? "").replace(/\/+$/, "");
const STORAGE_BUCKET = import.meta.env.VITE_STORAGE_BUCKET || "devstudy-images";

const DATA_KEY = "devstudy_data";
const BACKUPS_KEY = "devstudy_backups";
const IMAGES_KEY = "devstudy_local_images";
const SESSION_KEY = "devstudy_session";
const CLOUD_META_KEY = "devstudy_cloud_meta";
const MAX_BACKUPS = 10;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface Counts { codes: number; notes: number; subjects: number; goals: number; materials: number }
export interface ServerState {
  data: DevStudyData;
  version: number;
  imageUrls: Record<string, string>;
  cloud: { updatedAt: string; counts: Counts } | null;
  backups: { id: number; label: string; createdAt: string; counts: Counts }[];
  ai: { restantes: number; total: number };
}
export type ApiResponse<T, K extends keyof T> =
  T[K] extends (...args: never[]) => Promise<infer R> ? R : never;

function emptyData(theme: DevStudyData["settings"]["theme"] = "dark"): DevStudyData {
  return { codes: [], notes: [], subjects: [], goals: [], commits: [], history: [], materials: [], settings: { theme } };
}
function counts(data: DevStudyData): Counts {
  return {
    codes: data.codes.length, notes: data.notes.length, subjects: data.subjects.length,
    goals: data.goals.length, materials: data.materials.length,
  };
}

/** Extrai o caminho no Storage de qualquer formato guardado:
 *  storagePath/blobKey puros, URL assinada antiga, pública ou autenticada. */
export function storagePathFrom(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  const marker = "/storage/v1/object/";
  const at = raw.indexOf(marker);
  if (at >= 0) {
    const rest = raw.slice(at + marker.length).split(/[?#]/)[0] ?? "";
    const parts = rest.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    if (parts.length >= 3 && ["sign", "public", "authenticated"].includes(parts[0] ?? "")) {
      return parts.slice(2).join("/") || null;
    }
    return null;
  }
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:") || raw.startsWith("blob:")) return null;
  return raw.replace(/^\/+/, "") || null;
}

/** Aceita o formato atual e o do sistema antigo (null onde hoje é ""). */
export function normalizeData(raw: unknown): DevStudyData | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  for (const key of ["codes", "notes", "subjects", "goals", "history"]) {
    if (!Array.isArray(d[key])) return null;
  }
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const data = emptyData();
  data.codes = (d.codes as Record<string, unknown>[]).map((c) => ({
    id: text(c.id), title: text(c.title), language: text(c.language), subjectId: text(c.subjectId),
    content: text(c.content), createdAt: text(c.createdAt), updatedAt: text(c.updatedAt),
    versions: Array.isArray(c.versions)
      ? (c.versions as Record<string, unknown>[]).map((v) => ({
          id: text(v.id), title: text(v.title), description: text(v.description),
          content: text(v.content), createdAt: text(v.createdAt),
        }))
      : [],
  }));
  data.notes = (d.notes as Record<string, unknown>[]).map((n) => ({
    id: text(n.id), title: text(n.title), emoji: text(n.emoji) || "📝", subjectId: text(n.subjectId),
    createdAt: text(n.createdAt), updatedAt: text(n.updatedAt),
    pages: (Array.isArray(n.pages) && n.pages.length ? n.pages : [{ id: "p1", title: "Página 1", content: "", images: [] }])
      .map((p: Record<string, unknown>) => ({
        id: text(p.id), title: text(p.title), content: text(p.content),
        images: Array.isArray(p.images)
          ? (p.images as Record<string, unknown>[]).map((im) => {
              const path = storagePathFrom(im.storagePath) ?? storagePathFrom(im.blobKey) ?? storagePathFrom(im.src);
              return {
                id: text(im.id), name: text(im.name) || "Imagem da anotação",
                src: path ? "" : text(im.src),
                blobKey: path ?? (typeof im.blobKey === "string" ? im.blobKey : null),
                storagePath: path,
              };
            })
          : [],
      })),
  }));
  data.subjects = (d.subjects as Record<string, unknown>[]).map((s) => ({
    id: text(s.id), name: text(s.name),
    status: (["nao_iniciada", "em_andamento", "concluida"].includes(text(s.status)) ? text(s.status) : "nao_iniciada") as DevStudyData["subjects"][number]["status"],
    emoji: text(s.emoji) || "📘",
  }));
  data.goals = (d.goals as Record<string, unknown>[]).map((g) => ({
    id: text(g.id), title: text(g.title), description: text(g.description), deadline: text(g.deadline),
    status: g.status === "concluida" ? "concluida" : "ativo",
    createdAt: text(g.createdAt), completedAt: typeof g.completedAt === "string" ? g.completedAt : null,
  }));
  data.commits = Array.isArray(d.commits)
    ? (d.commits as Record<string, unknown>[]).map((c) => ({
        id: text(c.id), type: text(c.type), target: text(c.target), title: text(c.title),
        description: text(c.description), createdAt: text(c.createdAt),
      }))
    : [];
  data.history = (d.history as Record<string, unknown>[]).slice(0, 200).map((h) => ({
    id: text(h.id), type: text(h.type), message: text(h.message), createdAt: text(h.createdAt),
  }));
  data.materials = Array.isArray(d.materials)
    ? (d.materials as Record<string, unknown>[]).map((m) => ({
        id: text(m.id),
        type: (["link", "video", "book"].includes(text(m.type)) ? text(m.type) : "link") as DevStudyData["materials"][number]["type"],
        title: text(m.title), url: text(m.url), author: text(m.author), category: text(m.category),
        coverUrl: text(m.coverUrl),
        coverBlobKey: typeof m.coverBlobKey === "string" ? m.coverBlobKey : null,
        coverPath: typeof m.coverPath === "string" ? m.coverPath : null,
        currentPage: Number(m.currentPage) || 1, totalPages: Number(m.totalPages) || 0,
        completed: m.completed === true,
        completedAt: typeof m.completedAt === "string" ? m.completedAt : null,
        bookmarks: Array.isArray(m.bookmarks)
          ? (m.bookmarks as Record<string, unknown>[]).map((b) => ({
              id: text(b.id), page: Number(b.page) || 1, createdAt: text(b.createdAt),
            }))
          : [],
        createdAt: text(m.createdAt), updatedAt: text(m.updatedAt),
      }))
    : [];
  const theme = (d.settings as Record<string, unknown> | undefined)?.theme;
  data.settings = { theme: theme === "light" || theme === "graphite" ? theme : "dark" };
  return data;
}

let version = 1;
function loadLocal(): DevStudyData {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (!raw) return emptyData();
    const parsed = normalizeData(JSON.parse(raw));
    if (!parsed) throw new Error("corrompido");
    return parsed;
  } catch {
    // Dado corrompido nunca é apagado em silêncio: guarda cópia e avisa.
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) localStorage.setItem(`${DATA_KEY}_corrompido_${Date.now()}`, raw);
    throw new Error("Os dados salvos neste navegador estão corrompidos e foram preservados. Importe um backup ou carregue da nuvem em Configurações.");
  }
}
function storeLocal(data: DevStudyData): number {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
  version += 1;
  return version;
}

interface Backup { id: number; label: string; createdAt: string; data: DevStudyData }
function loadBackups(): Backup[] {
  try {
    const raw = JSON.parse(localStorage.getItem(BACKUPS_KEY) ?? "[]") as Backup[];
    return Array.isArray(raw) ? raw.filter((b) => normalizeData(b.data)) : [];
  } catch { return []; }
}
function makeBackup(label: string, data: DevStudyData) {
  const backups = [{ id: Date.now(), label, createdAt: new Date().toISOString(), data }, ...loadBackups()]
    .slice(0, MAX_BACKUPS);
  try { localStorage.setItem(BACKUPS_KEY, JSON.stringify(backups)); } catch { /* quota: segue sem backup */ }
}

function loadLocalImages(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(IMAGES_KEY) ?? "{}") as Record<string, string>; }
  catch { return {}; }
}

// ===== Supabase (REST, sem SDK) =====
interface Session { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string } }
function readSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null; }
  catch { return null; }
}
function supabaseConfigured() { return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY); }
function requireSupabase() {
  if (!supabaseConfigured()) {
    throw new Error("Supabase não configurado: cadastre VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas Environment Variables do Vercel e faça Redeploy.");
  }
}
async function supabaseFetch(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
  requireSupabase();
  const session = readSession();
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${auth && session ? session.access_token : SUPABASE_ANON_KEY}`,
    ...(init.headers as Record<string, string> | undefined),
  };
  return fetch(`${SUPABASE_URL}${path}`, { ...init, headers });
}
async function freshSession(): Promise<Session> {
  const session = readSession();
  if (!session) throw new Error("Faça login antes de usar a nuvem.");
  if (session.expires_at * 1000 > Date.now() + 60_000) return session;
  const res = await supabaseFetch("/auth/v1/token?grant_type=refresh_token", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  }, false);
  if (!res.ok) { localStorage.removeItem(SESSION_KEY); throw new Error("Sua sessão expirou. Entre de novo."); }
  const next = (await res.json()) as Session;
  localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  return next;
}
function authError(message: string): string {
  if (/Invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
  if (/already registered/i.test(message)) return "Este e-mail já possui uma conta.";
  if (/at least 6/i.test(message)) return "A senha precisa ter pelo menos 6 caracteres.";
  return message || "Não foi possível concluir. Tente novamente.";
}

async function signedUrl(path: string): Promise<string | null> {
  try {
    const res = await supabaseFetch(`/storage/v1/object/sign/${STORAGE_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 3600 }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { signedURL?: string };
    return json.signedURL ? `${SUPABASE_URL}/storage/v1${json.signedURL}` : null;
  } catch { return null; }
}

async function imageUrls(data: DevStudyData): Promise<Record<string, string>> {
  const keys = new Set<string>();
  for (const note of data.notes)
    for (const page of note.pages)
      for (const image of page.images) {
        if (image.blobKey) keys.add(image.blobKey);
        if (image.storagePath) keys.add(image.storagePath);
      }
  for (const material of data.materials) {
    if (material.coverBlobKey) keys.add(material.coverBlobKey);
    if (material.coverPath) keys.add(material.coverPath);
  }
  const local = loadLocalImages();
  const urls: Record<string, string> = {};
  // Sessão guardada pode ter o access_token vencido (comum no celular,
  // que fica dias sem abrir): renova antes de assinar, senão o Storage
  // recusa e a imagem aparece indisponível mesmo logado. Se a renovação
  // falhar, a sessão é limpa e a tela volta a pedir login.
  if (supabaseConfigured() && readSession()) {
    try { await freshSession(); } catch { /* sem sessão válida: assina como anon e falha honesto */ }
  }
  await Promise.all([...keys].map(async (key) => {
    if (local[key]) { urls[key] = local[key]; return; }
    if (supabaseConfigured() && key.includes("/")) {
      const url = await signedUrl(key);
      if (url) urls[key] = url;
    }
  }));
  return urls;
}

function cloudMeta(): ServerState["cloud"] {
  try { return JSON.parse(localStorage.getItem(CLOUD_META_KEY) ?? "null") as ServerState["cloud"]; }
  catch { return null; }
}

async function fullState(data: DevStudyData): Promise<ServerState> {
  return {
    data, version, imageUrls: await imageUrls(data), cloud: cloudMeta(),
    backups: loadBackups().map((b) => ({ id: b.id, label: b.label, createdAt: b.createdAt, counts: counts(b.data) })),
    ai: { restantes: 0, total: 0 },
  };
}

/** Para a RPC: imagem com caminho no Storage não grava URL expirável. */
function forCloud(data: DevStudyData): DevStudyData {
  const copy = JSON.parse(JSON.stringify(data)) as DevStudyData;
  for (const note of copy.notes)
    for (const page of note.pages)
      for (const image of page.images) {
        if (!image.storagePath && image.blobKey?.includes("/")) image.storagePath = image.blobKey;
        if (image.storagePath) image.src = "";
      }
  for (const material of copy.materials) {
    if (!material.coverPath && material.coverBlobKey?.includes("/")) material.coverPath = material.coverBlobKey;
    if (material.coverPath) material.coverUrl = "";
  }
  return copy;
}

async function loadFromCloudTables(userId: string): Promise<DevStudyData> {
  const tables = ["settings", "subjects", "goals", "codes", "code_versions", "notes",
    "note_pages", "note_images", "materials", "material_bookmarks", "commits", "history"] as const;
  const rows: Record<string, Record<string, unknown>[]> = {};
  await Promise.all(tables.map(async (table) => {
    const res = await supabaseFetch(`/rest/v1/${table}?select=*&user_id=eq.${encodeURIComponent(userId)}`);
    if (!res.ok) throw new Error(`Erro ao carregar da nuvem (${table}): ${(await res.text()).slice(0, 200)}`);
    rows[table] = (await res.json()) as Record<string, unknown>[];
  }));
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  const data = emptyData();
  data.settings = { theme: (s(rows.settings?.[0]?.theme) || "dark") as DevStudyData["settings"]["theme"] };
  data.subjects = (rows.subjects ?? []).map((r) => ({
    id: s(r.id), name: s(r.name), status: s(r.status) as DevStudyData["subjects"][number]["status"], emoji: s(r.emoji),
  }));
  data.goals = (rows.goals ?? []).map((r) => ({
    id: s(r.id), title: s(r.title), description: s(r.description), deadline: s(r.deadline),
    status: r.status === "concluida" ? "concluida" : "ativo",
    createdAt: s(r.created_at), completedAt: typeof r.completed_at === "string" ? r.completed_at : null,
  }));
  data.codes = (rows.codes ?? []).map((r) => ({
    id: s(r.id), title: s(r.title), language: s(r.language), subjectId: s(r.subject_id),
    content: s(r.content), createdAt: s(r.created_at), updatedAt: s(r.updated_at),
    versions: (rows.code_versions ?? []).filter((v) => v.code_id === r.id)
      .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
      .map((v) => ({ id: s(v.id), title: s(v.title), description: s(v.description), content: s(v.content), createdAt: s(v.created_at) })),
  }));
  data.notes = (rows.notes ?? []).map((r) => ({
    id: s(r.id), title: s(r.title), emoji: s(r.emoji), subjectId: s(r.subject_id),
    createdAt: s(r.created_at), updatedAt: s(r.updated_at),
    pages: (rows.note_pages ?? []).filter((p) => p.note_id === r.id)
      .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
      .map((p) => ({
        id: s(p.id), title: s(p.title), content: s(p.content),
        images: (rows.note_images ?? []).filter((im) => im.page_id === p.id)
          .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
          .map((im) => ({
            id: s(im.id), name: s(im.name),
            src: storagePathFrom(im.storage_path) ?? storagePathFrom(im.source_url) ? "" : s(im.source_url),
            blobKey: storagePathFrom(im.storage_path) ?? storagePathFrom(im.source_url),
            storagePath: storagePathFrom(im.storage_path) ?? storagePathFrom(im.source_url),
          })),
      })),
  }));
  data.materials = (rows.materials ?? []).map((r) => ({
    id: s(r.id), type: s(r.type) as DevStudyData["materials"][number]["type"], title: s(r.title),
    url: s(r.url), author: s(r.author), category: s(r.category), coverUrl: s(r.cover_url),
    coverBlobKey: typeof r.cover_path === "string" ? r.cover_path : null,
    coverPath: typeof r.cover_path === "string" ? r.cover_path : null,
    currentPage: Number(r.current_page) || 1, totalPages: Number(r.total_pages) || 0,
    completed: r.completed === true,
    completedAt: typeof r.completed_at === "string" ? r.completed_at : null,
    bookmarks: (rows.material_bookmarks ?? []).filter((b) => b.material_id === r.id)
      .map((b) => ({ id: s(b.id), page: Number(b.page) || 1, createdAt: s(b.created_at) })),
    createdAt: s(r.created_at), updatedAt: s(r.updated_at),
  }));
  data.commits = (rows.commits ?? []).map((r) => ({
    id: s(r.id), type: s(r.type), target: s(r.target), title: s(r.title),
    description: s(r.description), createdAt: s(r.created_at),
  }));
  data.history = (rows.history ?? []).map((r) => ({
    id: s(r.id), type: s(r.type), message: s(r.message), createdAt: s(r.created_at),
  }));
  return normalizeData(data) ?? data;
}

// ===== IA (Render) =====
function aiChatUrl() { return AI_API_URL.endsWith("/chat") ? AI_API_URL : `${AI_API_URL}/chat`; }
function aiBaseUrl() { return AI_API_URL.endsWith("/chat") ? AI_API_URL.slice(0, -5) : AI_API_URL; }
function requireAi() {
  if (!AI_API_URL) throw new Error("IA não configurada: cadastre VITE_AI_API_URL nas Environment Variables do Vercel e faça Redeploy.");
}
function parseLimit(json: Record<string, unknown>): { restantes: number; total: number } | null {
  const limite = (json.limite ?? json) as Record<string, unknown>;
  const restantes = Number(limite.restantes ?? limite.remaining);
  const total = Number(limite.total ?? limite.limit);
  return Number.isFinite(restantes) && Number.isFinite(total) && total > 0 ? { restantes, total } : null;
}

export const api = {
  sessionEmail(): string | null { return readSession()?.user.email ?? null; },

  async signIn(email: string, password: string): Promise<string> {
    requireSupabase();
    const res = await supabaseFetch("/auth/v1/token?grant_type=password", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }, false);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(authError(String(json.error_description ?? json.msg ?? "")));
    localStorage.setItem(SESSION_KEY, JSON.stringify(json));
    return (json.user as { email: string }).email;
  },

  async signUp(email: string, password: string): Promise<string | null> {
    requireSupabase();
    const res = await supabaseFetch("/auth/v1/signup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }, false);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(authError(String(json.error_description ?? json.msg ?? "")));
    if (json.access_token) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(json));
      return (json.user as { email: string }).email;
    }
    return null; // confirmação de e-mail ativada no Supabase
  },

  async resetPassword(email: string): Promise<void> {
    requireSupabase();
    const res = await supabaseFetch("/auth/v1/recover", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }, false);
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      throw new Error(authError(String(json.error_description ?? json.msg ?? "")));
    }
  },

  async signOut(): Promise<void> {
    try { await supabaseFetch("/auth/v1/logout", { method: "POST" }); } catch { /* sai local mesmo assim */ }
    localStorage.removeItem(SESSION_KEY);
  },

  async getState(_args: Record<string, never>): Promise<ServerState> {
    return fullState(loadLocal());
  },

  async saveState(args: { data: DevStudyData; baseVersion: number }) {
    const nextVersion = storeLocal(args.data);
    return { version: nextVersion, imageUrls: await imageUrls(args.data) };
  },

  async uploadImage(args: { name: string; mimeType: string; dataBase64: string }) {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(args.mimeType)) {
      throw new Error("Formato de imagem não suportado. Use PNG, JPG, GIF ou WEBP.");
    }
    const bytes = Uint8Array.from(atob(args.dataBase64), (c) => c.charCodeAt(0));
    if (bytes.length === 0) throw new Error("Arquivo de imagem vazio.");
    if (bytes.length > MAX_IMAGE_BYTES) {
      throw new Error(`Imagem muito grande (${(bytes.length / 1024 / 1024).toFixed(1)} MB). O limite é 5 MB.`);
    }
    const session = readSession();
    if (supabaseConfigured() && session) {
      await freshSession();
      const ext = args.mimeType.split("/")[1] ?? "png";
      const path = `${session.user.id}/notes/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
      const res = await supabaseFetch(`/storage/v1/object/${STORAGE_BUCKET}/${path}`, {
        method: "POST",
        headers: { "Content-Type": args.mimeType, "x-upsert": "true" },
        body: bytes,
      });
      if (!res.ok) throw new Error(`Erro ao enviar imagem para o Supabase: ${(await res.text()).slice(0, 200)}`);
      return { blobKey: path, url: (await signedUrl(path)) ?? "", sizeBytes: bytes.length };
    }
    // Sem login: guarda fora do documento JSON, neste navegador.
    const key = `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const images = loadLocalImages();
    images[key] = `data:${args.mimeType};base64,${args.dataBase64}`;
    try { localStorage.setItem(IMAGES_KEY, JSON.stringify(images)); }
    catch { throw new Error("Sem espaço neste navegador para a imagem. Faça login para guardar no Supabase."); }
    return { blobKey: key, url: images[key], sizeBytes: bytes.length };
  },

  async importData(args: { raw: string }) {
    let json: unknown;
    try { json = JSON.parse(args.raw); }
    catch {
      return { ok: false, error: "Arquivo inválido: não foi possível ler o JSON. Seus dados atuais não foram alterados.", state: null };
    }
    const parsed = normalizeData(json);
    if (!parsed) {
      return { ok: false, error: "Arquivo inválido: estrutura de dados incorreta. Seus dados atuais não foram alterados.", state: null };
    }
    makeBackup("Antes de importar backup", loadLocal());
    parsed.history = [{
      id: `h${Date.now().toString(36)}`, type: "import",
      message: "Dados importados de backup", createdAt: new Date().toISOString(),
    }, ...parsed.history].slice(0, 200);
    storeLocal(parsed);
    return { ok: true, error: null, state: await fullState(parsed) };
  },

  async clearAllData(_args: Record<string, never>) {
    const current = loadLocal();
    makeBackup("Antes de apagar todos os dados", current);
    const empty = emptyData(current.settings.theme);
    storeLocal(empty);
    return { state: await fullState(empty) };
  },

  async clearHistory(_args: Record<string, never>) {
    const current = loadLocal();
    makeBackup("Antes de limpar o histórico", current);
    const next = { ...current, history: [] };
    storeLocal(next);
    return { state: await fullState(next) };
  },

  async cloudSave(_args: Record<string, never>) {
    await freshSession();
    const current = loadLocal();
    const res = await supabaseFetch("/rest/v1/rpc/sync_devstudy", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_data: forCloud(current) }),
    });
    if (!res.ok) throw new Error(`Erro ao salvar na nuvem: ${(await res.text()).slice(0, 300)}`);
    localStorage.setItem(CLOUD_META_KEY, JSON.stringify({ updatedAt: new Date().toISOString(), counts: counts(current) }));
    return { state: await fullState(current) };
  },

  async cloudLoad(_args: Record<string, never>) {
    const session = await freshSession();
    const incoming = await loadFromCloudTables(session.user.id);
    makeBackup("Antes de carregar da nuvem", loadLocal());
    storeLocal(incoming);
    localStorage.setItem(CLOUD_META_KEY, JSON.stringify({ updatedAt: new Date().toISOString(), counts: counts(incoming) }));
    return { state: await fullState(incoming) };
  },

  async restoreBackup(args: { id: number }) {
    const backup = loadBackups().find((b) => b.id === args.id);
    if (!backup) throw new Error("Backup não encontrado.");
    makeBackup("Antes de restaurar backup", loadLocal());
    storeLocal(backup.data);
    return { state: await fullState(backup.data) };
  },

  async deleteBackup(args: { id: number }) {
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(loadBackups().filter((b) => b.id !== args.id)));
    return { state: await fullState(loadLocal()) };
  },

  async aiLimit(_args: Record<string, never>): Promise<{ restantes: number; total: number }> {
    requireAi();
    for (const path of ["/limit", "/health"]) {
      try {
        const res = await fetch(`${aiBaseUrl()}${path}`, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) continue;
        const parsed = parseLimit((await res.json()) as Record<string, unknown>);
        if (parsed) return parsed;
      } catch { /* tenta o próximo */ }
    }
    throw new Error("Limite indisponível no momento.");
  },

  async aiAsk(args: { pergunta: string; contexto: string }) {
    requireAi();
    let res: Response;
    try {
      res = await fetch(aiChatUrl(), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pergunta: args.pergunta, contexto: args.contexto }),
        signal: AbortSignal.timeout(50_000),
      });
    } catch {
      throw new Error("Não foi possível consultar a IA agora (tempo esgotado ou serviço indisponível). Verifique sua conexão e tente novamente.");
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(String(json.erro ?? "Não foi possível consultar a IA."));
    const limit = parseLimit(json) ?? { restantes: 0, total: 0 };
    return { resposta: String(json.resposta ?? ""), restantes: limit.restantes, total: limit.total };
  },
};
