// Camada domain do DevStudy: tipos, constantes e regras puras.
// Sem globais, sem monkey-patch (correção 9).

export type Theme = "dark" | "light" | "graphite";
export type SubjectStatus = "nao_iniciada" | "em_andamento" | "concluida";
export type MaterialType = "link" | "video" | "book";

export interface CodeVersion {
  id: string;
  title: string;
  description: string;
  content: string;
  createdAt: string;
}
export interface CodeItem {
  id: string;
  title: string;
  language: string;
  subjectId?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  versions: CodeVersion[];
}
export interface NoteImage {
  id: string;
  name: string;
  src: string;
  blobKey: string | null;
  /** Caminho no Storage do sistema antigo, preservado na importação. */
  storagePath?: string | null;
}
export interface NotePage {
  id: string;
  title: string;
  content: string;
  images: NoteImage[];
}
export interface NoteItem {
  id: string;
  title: string;
  emoji: string;
  subjectId: string;
  createdAt: string;
  updatedAt: string;
  pages: NotePage[];
}
export interface Subject {
  id: string;
  name: string;
  status: SubjectStatus;
  emoji: string;
}
export interface Goal {
  id: string;
  title: string;
  description: string;
  deadline: string;
  status: "ativo" | "concluida";
  createdAt: string;
  completedAt: string | null;
}
export interface Commit {
  id: string;
  type: string;
  target: string;
  title: string;
  description: string;
  createdAt: string;
}
export interface HistoryItem {
  id: string;
  type: string;
  message: string;
  createdAt: string;
}
export interface Bookmark {
  id: string;
  page: number;
  createdAt: string;
}
export interface Material {
  id: string;
  type: MaterialType;
  title: string;
  url: string;
  author: string;
  category: string;
  coverUrl: string;
  coverBlobKey: string | null;
  coverPath?: string | null;
  currentPage: number;
  totalPages: number;
  completed: boolean;
  completedAt: string | null;
  bookmarks: Bookmark[];
  createdAt: string;
  updatedAt: string;
}
export interface DevStudyData {
  codes: CodeItem[];
  notes: NoteItem[];
  subjects: Subject[];
  goals: Goal[];
  commits: Commit[];
  history: HistoryItem[];
  materials: Material[];
  settings: { theme: Theme };
}

export const LANGUAGES = ["Java", "C", "C++", "JavaScript", "Python", "HTML", "CSS", "SQL", "Outra"];

export const SUBJECT_STATUSES: { value: SubjectStatus; label: string; progress: number }[] = [
  { value: "nao_iniciada", label: "Não iniciada", progress: 0 },
  { value: "em_andamento", label: "Em andamento", progress: 50 },
  { value: "concluida", label: "Concluída", progress: 100 },
];

export const THEMES: { value: Theme; label: string; desc: string; swatches: string[] }[] = [
  { value: "dark", label: "Dark Professional", desc: "Tema escuro para foco", swatches: ["#0e1116", "#161a21", "#3d82f6"] },
  { value: "light", label: "Light Professional", desc: "Tema claro e limpo", swatches: ["#f4f6f9", "#ffffff", "#2563eb"] },
  { value: "graphite", label: "Graphite", desc: "Cinza com verde discreto", swatches: ["#1b1e24", "#232730", "#4f9d69"] },
];

export const EMOJIS = ["📘","📗","📙","📕","📒","📓","💻","⚙️","🔧","🧮","🔢","🌐","🗄️","📊","📐","📝","🧠","💡","🔬","🚀","✅","⭐","🎯","🧩","📌","🗂️","📁","🔑","🐍","☕"];

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
export function nowISO(): string {
  return new Date().toISOString();
}
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function statusInfo(value: SubjectStatus) {
  return SUBJECT_STATUSES.find((s) => s.value === value) ?? SUBJECT_STATUSES[0]!;
}

/** Correção 6: só http/https viram link/imagem; javascript:, data: etc. são recusados. */
export function isSafeUrl(value: string): boolean {
  return /^https?:\/\/[^\s<>"']+$/i.test(value.trim());
}
export function normalizeUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeUrl(withScheme) ? withScheme : null;
}

export function extractYoutubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  return m?.[1] ?? null;
}

export function extractDriveFileId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "drive.google.com" && host !== "docs.google.com") return null;
    const pathMatch = parsed.pathname.match(/\/(?:file\/d|document\/d|d)\/([a-zA-Z0-9_-]+)/i);
    const id = pathMatch?.[1] ?? parsed.searchParams.get("id");
    return id && /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
export function driveDirectUrl(url: string): string {
  const fileId = extractDriveFileId(url);
  return fileId ? `https://drive.google.com/uc?export=download&id=${fileId}` : url;
}
/** Preview embutido do Drive: lê dentro do app, sem baixar o arquivo
 *  (o download direto é bloqueado por CORS no PDF.js). */
export function drivePreviewUrl(url: string): string | null {
  const fileId = extractDriveFileId(url);
  return fileId ? `https://drive.google.com/file/d/${fileId}/preview` : null;
}
export function driveThumbnailUrl(url: string): string {
  const fileId = extractDriveFileId(url);
  return fileId ? `https://drive.google.com/thumbnail?id=${fileId}&sz=w400` : "";
}
export function guessTitleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const last = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() ?? "");
    const cleaned = last.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
    return cleaned ? cleaned.replace(/\b\w/g, (c) => c.toUpperCase()) : "Livro sem título";
  } catch {
    return "Livro sem título";
  }
}

export function addHistory(data: DevStudyData, type: string, message: string): DevStudyData {
  return {
    ...data,
    history: [{ id: uid(), type, message, createdAt: nowISO() }, ...data.history].slice(0, 200),
  };
}

const HISTORY_ICONS: Record<string, string> = {
  code_created: "code", code_updated: "code", code_deleted: "code",
  note_created: "note", note_updated: "note", note_deleted: "note",
  subject_created: "book", subject_updated: "book", subject_deleted: "book", subject_done: "book",
  book_done: "book", book_reopened: "book",
  goal_created: "target", goal_updated: "target", goal_deleted: "target", goal_done: "target",
  commit: "check", import: "upload", clear: "trash",
  material_created: "file", material_deleted: "file",
};
export function historyIconName(type: string): string {
  return HISTORY_ICONS[type] ?? "clock";
}

/* ===== Adição 14: busca global ===== */
export interface SearchHit {
  kind: "code" | "note" | "material";
  id: string;
  title: string;
  sub: string;
}
export function globalSearch(data: DevStudyData, query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const hits: SearchHit[] = [];
  for (const c of data.codes) {
    if (`${c.title} ${c.language} ${c.content}`.toLowerCase().includes(q)) {
      hits.push({ kind: "code", id: c.id, title: c.title, sub: `Código · ${c.language}` });
    }
  }
  for (const n of data.notes) {
    const body = n.pages.map((p) => `${p.title} ${p.content}`).join(" ");
    if (`${n.title} ${body}`.toLowerCase().includes(q)) {
      hits.push({ kind: "note", id: n.id, title: `${n.emoji || "📝"} ${n.title}`, sub: `Anotação · ${n.pages.length} ${n.pages.length === 1 ? "página" : "páginas"}` });
    }
  }
  for (const m of data.materials) {
    if (`${m.title} ${m.author} ${m.category} ${m.url}`.toLowerCase().includes(q)) {
      const label = m.type === "video" ? "Vídeo" : m.type === "book" ? "Livro" : "Link/Site";
      hits.push({ kind: "material", id: m.id, title: m.title, sub: `Material · ${label}` });
    }
  }
  return hits.slice(0, 30);
}

/* ===== Adição 15: exportar em Markdown ===== */
const MD_LANG: Record<string, string> = {
  Java: "java", C: "c", "C++": "cpp", JavaScript: "javascript", Python: "python",
  HTML: "html", CSS: "css", SQL: "sql", Outra: "",
};
export function codeToMarkdown(code: CodeItem): string {
  const lang = MD_LANG[code.language] ?? "";
  return `# ${code.title}\n\n- Linguagem: ${code.language}\n- Criado em: ${formatDateTime(code.createdAt)}\n- Atualizado em: ${formatDateTime(code.updatedAt)}\n\n\`\`\`${lang}\n${code.content}\n\`\`\`\n`;
}
export function noteToMarkdown(note: NoteItem, subjectName: string): string {
  const head = `# ${note.emoji || "📝"} ${note.title}\n\n${subjectName ? `- Matéria: ${subjectName}\n` : ""}- Atualizado em: ${formatDateTime(note.updatedAt)}\n`;
  const pages = note.pages
    .map((p) => `\n## ${p.title}\n\n${p.content}\n${p.images.map((i) => `\n![${i.name}](${i.src || ""})`).join("")}`)
    .join("\n");
  return `${head}${pages}\n`;
}
export function downloadTextFile(fileName: string, text: string, mime = "text/markdown") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function slugFileName(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "devstudy"
  );
}

/* ===== Highlight simples de código dentro de anotação (como o original) ===== */
const NOTE_KEYWORDS = new Set(
  "abstract as async await boolean break byte case catch char class const continue def del do double elif else enum except export extends False false finally final float for from function global if implements import in instanceof int interface is let lambda long None new nonlocal not null package pass private protected public raise return self short static super switch synchronized this throw True true try var void volatile while with yield String".split(" "),
);
export function isNoteCode(source: string): boolean {
  const trimmed = source.trim();
  if (!trimmed) return false;
  const signals = [
    /\b(?:public|private|protected)\s+(?:static\s+)?(?:class|void|\w+)\b/,
    /\b(?:class|interface|enum|function|def)\s+[$\w]+/,
    /\b(?:const|let|var)\s+[$\w]+\s*(?:=|:)/,
    /\b(?:String|boolean|byte|char|double|float|int|long|short)\s+[$\w]+\s*(?:=|;|,|\[)/,
    /=>|->/,
    /#include\s*[<"]/,
    /<\/?[A-Za-z][\w-]*(?:\s[^<>]*)?\s*\/?\s*>/,
    /\b(?:if|else|for|while|switch|try|catch)\s*\([^\n]*\)\s*\{/,
    /\b(?:SELECT|INSERT|UPDATE|DELETE|CREATE|FROM|WHERE)\b/i,
    /\b(?:console|System\.out|printf|scanf|print|println|alert|document\.)[\w.]*\s*\(/,
    /[{};]/,
  ];
  return signals.some((pattern) => pattern.test(trimmed));
}
export interface CodeToken {
  text: string;
  className: string;
}
export function tokenizeNoteCode(source: string): CodeToken[] {
  const pattern =
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?:^|\n)[ \t]*#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[A-Za-z][\w-]*(?:\s[^<>]*?)?\s*\/?\s*>|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b/g;
  const tokens: CodeToken[] = [];
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    const part = match[0];
    const index = match.index;
    if (index > last) tokens.push({ text: source.slice(last, index), className: "" });
    let className = "";
    if (/^(?:\/\/|\/\*|<!--)/.test(part) || (/^(?:\n)?[ \t]*#/.test(part) && !/^\s*#include\b/i.test(part))) {
      className = "note-code-comment";
    } else if (/^["'`]/.test(part)) className = "note-code-string";
    else if (/^</.test(part)) className = "note-code-tag";
    else if (/^\d/.test(part)) className = "note-code-number";
    else if (NOTE_KEYWORDS.has(part)) className = "note-code-keyword";
    else if (/^\s*\(/.test(source.slice(index + part.length))) className = "note-code-function";
    tokens.push({ text: part, className });
    last = index + part.length;
  }
  if (last < source.length) tokens.push({ text: source.slice(last), className: "" });
  return tokens;
}
