// DevStudy — cópia do espaço (mesmo design, botões e funções),
// pronta para hospedar no Vercel. Só a camada de dados muda:
// api.ts fala com Supabase (login, tabelas, sync, Storage) e com
// o backend de IA no Render; sem variáveis de ambiente, salva no
// navegador. Sem globais nem monkey-patch.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { PdfViewer } from "./PdfViewer";
import { fileToBase64 as sdkFileToBase64 } from "./platform";
import { api, type ApiResponse } from "./api";
import {
  EMOJIS, LANGUAGES, SUBJECT_STATUSES, THEMES, addHistory, codeToMarkdown,
  downloadTextFile, drivePreviewUrl, driveThumbnailUrl, extractYoutubeId,
  formatDateTime, globalSearch, guessTitleFromUrl, historyIconName, isNoteCode,
  isSafeUrl, normalizeUrl, noteToMarkdown, nowISO, slugFileName, statusInfo,
  tokenizeNoteCode, uid,
  type CodeItem, type DevStudyData, type Goal, type Material, type MaterialType,
  type NoteItem, type Subject, type SubjectStatus, type Theme,
} from "./domain";

type ServerState = ApiResponse<typeof api, "getState">;
type View =
  | "home" | "codes" | "code-detail" | "code-editor" | "notes" | "note-editor"
  | "subjects" | "materials" | "book-reader" | "goals" | "history" | "settings";
type SaveState = "saved" | "saving" | "error" | "offline";

const NAV: { view: View; label: string; icon: string }[] = [
  { view: "home", label: "Início", icon: "home" },
  { view: "codes", label: "Códigos", icon: "code" },
  { view: "notes", label: "Anotações", icon: "note" },
  { view: "subjects", label: "Matérias", icon: "book" },
  { view: "materials", label: "Materiais", icon: "file" },
  { view: "goals", label: "Metas", icon: "target" },
  { view: "history", label: "Histórico", icon: "clock" },
  { view: "settings", label: "Configurações", icon: "settings" },
];

const ICON_PATHS: Record<string, ReactNode> = {
  home: (<><path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9 21v-6h6v6" /></>),
  code: (<><path d="M16 18l6-6-6-6" /><path d="M8 6l-6 6 6 6" /></>),
  note: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M16 13H8" /><path d="M16 17H8" /><path d="M10 9H8" /></>),
  book: (<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>),
  target: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  settings: (<><path d="M4 21v-7" /><path d="M4 10V3" /><path d="M12 21v-9" /><path d="M12 8V3" /><path d="M20 21v-5" /><path d="M20 12V3" /><path d="M1 14h6" /><path d="M9 8h6" /><path d="M17 16h6" /></>),
  plus: (<><path d="M12 5v14" /><path d="M5 12h14" /></>),
  edit: <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />,
  copy: (<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>),
  trash: (<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" /></>),
  back: (<><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></>),
  check: <path d="M20 6L9 17l-5-5" />,
  restore: (<><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" /><path d="M3 3v5h5" /></>),
  download: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>),
  upload: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></>),
  chevron: <path d="M9 6l6 6-6 6" />,
  x: (<><path d="M18 6L6 18" /><path d="M6 6l12 12" /></>),
  file: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>),
  "file-plus": (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M12 12v6" /><path d="M9 15h6" /></>),
  calendar: (<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" /></>),
  image: (<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></>),
};

function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name] ?? ICON_PATHS.file}
    </svg>
  );
}

function EmptyState({ icon, title, sub }: { icon: string; title: string; sub: string }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} /></span>
      <span className="empty-title">{title}</span>
      <span className="empty-sub">{sub}</span>
    </div>
  );
}

/* Correção 7: roteamento por hash com fallback — refresh mantém a seção. */
interface Route { view: View; id: string | null }
function parseRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [section, id, sub] = parts;
  switch (section) {
    case "codes":
      if (id === "new") return { view: "code-editor", id: null };
      if (id && sub === "edit") return { view: "code-editor", id };
      if (id) return { view: "code-detail", id };
      return { view: "codes", id: null };
    case "notes":
      if (id === "new") return { view: "note-editor", id: null };
      if (id) return { view: "note-editor", id };
      return { view: "notes", id: null };
    case "materials":
      if (id === "book" && sub) return { view: "book-reader", id: sub };
      return { view: "materials", id: null };
    case "subjects": return { view: "subjects", id: null };
    case "goals": return { view: "goals", id: null };
    case "history": return { view: "history", id: null };
    case "settings": return { view: "settings", id: null };
    default: return { view: "home", id: null };
  }
}
function routeHash(view: View, id?: string | null): string {
  switch (view) {
    case "code-detail": return `#/codes/${id}`;
    case "code-editor": return id ? `#/codes/${id}/edit` : "#/codes/new";
    case "note-editor": return id ? `#/notes/${id}` : "#/notes/new";
    case "book-reader": return `#/materials/book/${id}`;
    default: return `#/${view}`;
  }
}

interface ModalState {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: (() => void | Promise<void>) | null;
  danger?: boolean;
}

export function App() {
  const stateQuery = useQuery({ queryKey: ["devstudy-state"], queryFn: () => api.getState({}) });
  const [data, setData] = useState<DevStudyData | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [cloud, setCloud] = useState<ServerState["cloud"]>(null);
  const [backups, setBackups] = useState<ServerState["backups"]>([]);
  const [aiLimit, setAiLimit] = useState<{ restantes: number; total: number } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [route, setRoute] = useState<Route>(() => parseRoute());
  const [modal, setModal] = useState<ModalState | null>(null);
  const [toastState, setToastState] = useState<{ id: number; message: string; type: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 620px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 620px)");
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const [account, setAccount] = useState<string | null>(() => api.sessionEmail());
  const [materialTab, setMaterialTab] = useState<MaterialType>("link");
  const [videoMaterial, setVideoMaterial] = useState<Material | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [noteSubjectFilter, setNoteSubjectFilter] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("devstudy_sidebar_collapsed") === "1",
  );
  useEffect(() => {
    localStorage.setItem("devstudy_sidebar_collapsed", sidebarCollapsed ? "1" : "0");
  }, [sidebarCollapsed]);
  // Ctrl+K / Cmd+K: busca global e ações rápidas.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const versionRef = useRef(1);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const toastTimerRef = useRef<number | undefined>(undefined);
  const dirtyGuardRef = useRef<(() => boolean) | null>(null);
  const saveEditorRef = useRef<(() => void) | null>(null);

  const toast = useCallback((message: string) => {
    const lower = message.toLowerCase();
    const type = /erro|não foi possível|falha|inválid|corrompid/.test(lower)
      ? "error"
      : /login|atenção|limite|grande|offline|mudaram/.test(lower)
        ? "warning"
        : /sucesso|salvo|salva|carregado|importado|concluíd|criad|excluído|limpo|apagados|restaurad|copiad|adicionad|atualizad|renomeada|marcado|reaberto/.test(lower)
          ? "success"
          : "info";
    window.clearTimeout(toastTimerRef.current);
    setToastState({ id: Date.now(), message, type });
    // Correção 8: o toast sai do DOM depois de sumir (não atravessa seções).
    toastTimerRef.current = window.setTimeout(() => setToastState(null), 3200);
  }, []);

  const applyServerState = useCallback((state: ServerState) => {
    setData(state.data as DevStudyData);
    versionRef.current = state.version;
    setImageUrls(state.imageUrls);
    setCloud(state.cloud);
    setBackups(state.backups);
    setAiLimit(state.ai);
    setSaveState(navigator.onLine ? "saved" : "offline");
  }, []);

  useEffect(() => {
    if (stateQuery.data && data === null) {
      applyServerState(stateQuery.data);
      // A sessão pode ter sido limpa na renovação (token vencido sem
      // refresh válido): o rótulo da conta acompanha a sessão real.
      setAccount(api.sessionEmail());
    }
  }, [stateQuery.data, data, applyServerState]);

  useEffect(() => {
    const onHash = () => { setRoute(parseRoute()); setMenuOpen(false); };
    window.addEventListener("hashchange", onHash);
    const onOnline = () => setSaveState((s) => (s === "offline" ? "saved" : s));
    const onOffline = () => setSaveState("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  /** Salva com fila serializada + controle de versão (sem sobrescrita silenciosa). */
  const persist = useCallback((next: DevStudyData) => {
    setData(next);
    setSaveState(navigator.onLine ? "saving" : "offline");
    saveChainRef.current = saveChainRef.current.then(async () => {
      try {
        const result = await api.saveState({ data: next, baseVersion: versionRef.current });
        versionRef.current = result.version;
        setImageUrls((prev) => ({ ...prev, ...result.imageUrls }));
        setSaveState(navigator.onLine ? "saved" : "offline");
      } catch (error) {
        setSaveState("error");
        toast(error instanceof Error ? error.message : "Não foi possível salvar os dados.");
      }
    });
  }, [toast]);

  const navigate = useCallback((view: View, id?: string | null) => {
    const target = routeHash(view, id);
    const go = () => {
      if (window.location.hash === target) setRoute(parseRoute());
      else window.location.hash = target;
    };
    // Alterações não salvas: mesmo aviso do original, sem monkey-patch.
    if (dirtyGuardRef.current?.() && view !== route.view) {
      setModal({
        title: "Alterações não salvas",
        body: <p style={{ fontSize: 14, lineHeight: 1.6 }}>Você fez mudanças. Deseja salvar antes de sair?</p>,
        confirmLabel: "Salvar",
        onConfirm: () => { setModal(null); saveEditorRef.current?.(); },
      });
      pendingNavRef.current = go;
      return;
    }
    go();
  }, [route.view]);
  const pendingNavRef = useRef<(() => void) | null>(null);

  const confirmModal = useCallback((title: string, body: ReactNode, onConfirm: () => void | Promise<void>, danger = false) => {
    setModal({ title, body, confirmLabel: "Confirmar", onConfirm, danger });
  }, []);

  if (stateQuery.isPending || data === null) {
    return (
      <div className="devstudy" data-theme="dark">
        <div className="empty-state" style={{ margin: 24 }}>
          <span className="empty-title">Carregando o DevStudy…</span>
          <span className="empty-sub">Buscando seus dados no servidor do espaço.</span>
        </div>
      </div>
    );
  }
  if (stateQuery.isError) {
    return (
      <div className="devstudy" data-theme="dark">
        <div className="empty-state" style={{ margin: 24 }}>
          <span className="empty-title">Não foi possível carregar</span>
          <span className="empty-sub">{stateQuery.error instanceof Error ? stateQuery.error.message : "Erro inesperado."}</span>
          <button className="btn btn-primary" type="button" onClick={() => stateQuery.refetch()}>Tentar de novo</button>
        </div>
      </div>
    );
  }

  const theme = data.settings.theme;
  const activeNav: View =
    route.view === "code-detail" || route.view === "code-editor" ? "codes"
    : route.view === "note-editor" ? "notes"
    : route.view === "book-reader" ? "materials"
    : route.view;

  const saveLabel =
    saveState === "saving" ? "Salvando…"
    : saveState === "error" ? "Erro ao salvar"
    : saveState === "offline" ? "Offline"
    : "Salvo";

  const searchHits = globalSearch(data, searchQuery);
  const openHit = (kind: string, id: string) => {
    setSearchOpen(false);
    setSearchQuery("");
    if (kind === "code") navigate("code-detail", id);
    else if (kind === "note") navigate("note-editor", id);
    else {
      const material = data.materials.find((m) => m.id === id);
      if (material) setMaterialTab(material.type);
      navigate("materials");
    }
  };

  const searchBox = (mobile: boolean) => (
    <div className="global-search">
      <input
        aria-label="Busca global"
        placeholder="Buscar códigos, anotações, materiais…"
        value={searchQuery}
        onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
        onFocus={() => setSearchOpen(true)}
        onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
      />
      {searchOpen && searchQuery.trim().length >= 2 && (
        <div className="search-results" role="listbox" aria-label="Resultados da busca">
          {searchHits.length === 0 ? (
            <div className="search-empty">Nada encontrado para “{searchQuery.trim()}”.</div>
          ) : (
            (["code", "note", "material"] as const).map((kind) => {
              const group = searchHits.filter((h) => h.kind === kind);
              if (group.length === 0) return null;
              const label = kind === "code" ? "Códigos" : kind === "note" ? "Anotações" : "Materiais";
              return (
                <div key={`${mobile ? "m" : "d"}-${kind}`}>
                  <div className="search-group-label">{label}</div>
                  {group.map((hit) => (
                    <button key={hit.id} className="search-result" type="button" onClick={() => openHit(hit.kind, hit.id)}>
                      <Icon name={kind === "code" ? "code" : kind === "note" ? "note" : "file"} />
                      <span className="search-result-main">
                        <span className="search-result-title">{hit.title}</span>
                        <span className="search-result-sub">{hit.sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );

  const ctx: UiCtx = {
    data, persist, navigate, toast, confirmModal, setModal, imageUrls,
    applyServerState, account, setAccount, cloud, backups, materialTab, setMaterialTab,
    setVideoMaterial, dirtyGuardRef, saveEditorRef, pendingNavRef,
    noteSubjectFilter, setNoteSubjectFilter,
  };

  const openCreate = (kind: "code" | "note" | "subject" | "goal") => {
    if (kind === "code") navigate("code-editor");
    else if (kind === "note") navigate("note-editor");
    else if (kind === "subject") {
      setModal({ title: "Nova matéria", body: <SubjectForm ctx={ctx} />, confirmLabel: "Fechar", onConfirm: null });
    } else {
      setModal({ title: "Nova meta", body: <GoalForm ctx={ctx} />, confirmLabel: "Fechar", onConfirm: null });
    }
  };

  return (
    <div className="devstudy" data-theme={theme}>
      <div className={`app${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
        <header className="app-header">
          <button className="brand" type="button" aria-label="Ir para Início" onClick={() => navigate("home")}>
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="28" height="28">
                <rect width="32" height="32" rx="7" fill="var(--accent)" opacity="0.9" />
                <path d="M13 11l-5 5 5 5" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M19 11l5 5-5 5" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="brand-text">
              <span className="brand-name">DevStudy</span>
              <span className="brand-sub">Estudos de programação</span>
            </span>
          </button>

          {!isMobile && searchBox(false)}

          <button className="mobile-menu-toggle" type="button" aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
          </button>

          <div className={`mobile-menu-panel${menuOpen ? " is-open" : ""}`}>
            {isMobile && menuOpen && (<>
            <div className="mobile-menu-heading">
              <strong>Menu</strong>
              <button className="mobile-menu-close" type="button" aria-label="Fechar menu" onClick={() => setMenuOpen(false)}>
                <Icon name="x" />
              </button>
            </div>
            <div className="mobile-menu-group">
              <span className="mobile-menu-group-label">Estudo</span>
              <nav className="mobile-menu-primary-nav" aria-label="Áreas de estudo">
                {NAV.filter((n) => ["codes", "notes", "materials"].includes(n.view)).map((n) => (
                  <button key={n.view} className={`mobile-menu-item mobile-menu-primary-item${activeNav === n.view ? " active" : ""}`}
                    type="button" onClick={() => navigate(n.view)}>
                    <Icon name={n.icon} /><span>{n.label}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div className="mobile-menu-group">
              <span className="mobile-menu-group-label">Organização</span>
              <nav className="mobile-secondary-nav" aria-label="Outras áreas">
                {NAV.filter((n) => ["subjects", "goals", "history", "settings"].includes(n.view)).map((n) => (
                  <button key={n.view} className={`mobile-menu-item${activeNav === n.view ? " active" : ""}`}
                    type="button" onClick={() => navigate(n.view)}>
                    <Icon name={n.icon} />{n.label}
                  </button>
                ))}
              </nav>
            </div>
            <div className="mobile-search">{searchBox(true)}</div>
            </>)}
            {(!isMobile || menuOpen) && <HeaderActions ctx={ctx} saveLabel={saveLabel} saveState={saveState} />}
          </div>
        </header>

        <aside className="sidebar">
          <nav className="nav" aria-label="Navegação principal">
            {NAV.map((n) => (
              <button key={n.view} className={`nav-item${activeNav === n.view ? " active" : ""}`}
                type="button" title={n.label}
                onClick={() => { if (n.view === "notes") setNoteSubjectFilter(null); navigate(n.view); }}>
                <Icon name={n.icon} />
                <span className="nav-label">{n.label}</span>
              </button>
            ))}
            {data.subjects.length > 0 && (
              <div className="sidebar-subjects">
                <span className="sidebar-subjects-label">Matérias</span>
                {data.subjects.map((subject, subjectIndex) => (
                  <button key={subject.id} type="button" title={subject.name}
                    className={`sidebar-subject${noteSubjectFilter === subject.id && route.view === "notes" ? " active" : ""}`}
                    onClick={() => { setNoteSubjectFilter(subject.id); navigate("notes"); }}>
                    <span className="subject-dot" style={{ background: subjectColor(subject.id, subjectIndex) }} aria-hidden="true" />
                    <span className="nav-label sidebar-subject-name">{subject.name}</span>
                  </button>
                ))}
              </div>
            )}
          </nav>
          <button className="sidebar-collapse" type="button"
            aria-label={sidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((c) => !c)}>
            <span aria-hidden="true">{sidebarCollapsed ? "»" : "«"}</span>
            <span className="nav-label">Recolher</span>
          </button>
        </aside>

        <main className="main">
          {route.view === "home" && <HomeView ctx={ctx} onCreate={openCreate} />}
          {route.view === "codes" && <CodesView ctx={ctx} />}
          {route.view === "code-detail" && <CodeDetailView ctx={ctx} id={route.id} />}
          {route.view === "code-editor" && <CodeEditorView key={route.id ?? "new"} ctx={ctx} id={route.id} />}
          {route.view === "notes" && <NotesView ctx={ctx} />}
          {route.view === "note-editor" && <NoteEditorView key={route.id ?? "new"} ctx={ctx} id={route.id} />}
          {route.view === "subjects" && <SubjectsView ctx={ctx} />}
          {route.view === "materials" && <MaterialsView ctx={ctx} />}
          {route.view === "book-reader" && <BookReaderView ctx={ctx} id={route.id} />}
          {route.view === "goals" && <GoalsView ctx={ctx} />}
          {route.view === "history" && <HistoryView ctx={ctx} />}
          {route.view === "settings" && <SettingsView ctx={ctx} />}
        </main>
      </div>

      {paletteOpen && (
        <CommandPalette ctx={ctx} onCreate={openCreate} onClose={() => setPaletteOpen(false)} />
      )}

      <AiAssistant ctx={ctx} route={route} aiLimit={aiLimit} setAiLimit={setAiLimit} />

      {videoMaterial && (
        <div className="video-overlay" role="dialog" aria-modal="true" aria-label={videoMaterial.title}>
          <div className="video-modal">
            <div className="video-modal-head">
              <span>{videoMaterial.title}</span>
              <button className="modal-close" type="button" aria-label="Fechar vídeo" onClick={() => setVideoMaterial(null)}>
                <Icon name="x" />
              </button>
            </div>
            <div className="video-frame-wrap">
              {extractYoutubeId(videoMaterial.url) ? (
                <iframe
                  title={videoMaterial.title}
                  src={`https://www.youtube.com/embed/${extractYoutubeId(videoMaterial.url)}?autoplay=1`}
                  allow="autoplay; encrypted-media" allowFullScreen
                />
              ) : (
                <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>
                  Não foi possível carregar o vídeo.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {modal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={modal.title}>
            <div className="modal-head">
              <h3 className="modal-title">{modal.title}</h3>
              <button className="modal-close" type="button" aria-label="Fechar" onClick={() => setModal(null)}>
                <Icon name="x" />
              </button>
            </div>
            <div className="modal-body">{modal.body}</div>
            <div className="modal-foot">
              {modal.onConfirm ? (
                <>
                  <button className="btn btn-secondary" type="button" onClick={() => {
                    setModal(null);
                    if (pendingNavRef.current) { const go = pendingNavRef.current; pendingNavRef.current = null; go(); }
                  }}>
                    {pendingNavRef.current ? "Sair mesmo assim" : "Cancelar"}
                  </button>
                  <button className={`btn ${modal.danger ? "btn-danger" : "btn-primary"}`} type="button"
                    onClick={() => { void modal.onConfirm?.(); }}>
                    {modal.confirmLabel}
                  </button>
                </>
              ) : (
                <button className="btn btn-primary" type="button" onClick={() => setModal(null)}>
                  {modal.confirmLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {toastState && (
        <div key={toastState.id} className="toast show" data-type={toastState.type}
          role={toastState.type === "error" ? "alert" : "status"} aria-live="polite">
          {toastState.message}
        </div>
      )}
    </div>
  );
}

interface UiCtx {
  data: DevStudyData;
  persist: (next: DevStudyData) => void;
  navigate: (view: View, id?: string | null) => void;
  toast: (message: string) => void;
  confirmModal: (title: string, body: ReactNode, onConfirm: () => void | Promise<void>, danger?: boolean) => void;
  setModal: (modal: ModalState | null) => void;
  imageUrls: Record<string, string>;
  applyServerState: (state: ServerState) => void;
  account: string | null;
  setAccount: (email: string | null) => void;
  cloud: ServerState["cloud"];
  backups: ServerState["backups"];
  materialTab: MaterialType;
  setMaterialTab: (tab: MaterialType) => void;
  setVideoMaterial: (material: Material | null) => void;
  dirtyGuardRef: React.MutableRefObject<(() => boolean) | null>;
  saveEditorRef: React.MutableRefObject<(() => void) | null>;
  pendingNavRef: React.MutableRefObject<(() => void) | null>;
  noteSubjectFilter: string | null;
  setNoteSubjectFilter: (subjectId: string | null) => void;
}

function ViewHead({ title, subtitle, action, ctx }: { title: string; subtitle: string; action?: ReactNode; ctx: UiCtx }) {
  return (
    <div className="view-head">
      <div>
        <button className="mobile-home-back" type="button" onClick={() => ctx.navigate("home")}>
          <Icon name="back" /> Início
        </button>
        <h1 className="view-title">{title}</h1>
        <p className="view-subtitle">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/* ===== Conta (Supabase Auth) + sync seguro =====
   Login e-mail/senha e reset por e-mail no Supabase; salvar na
   nuvem usa a RPC sync_devstudy, carregar lê as tabelas. */

function HeaderActions({ ctx, saveLabel, saveState }: { ctx: UiCtx; saveLabel: string; saveState: SaveState }) {
  const countsText = (c: { codes: number; notes: number; subjects: number; goals: number; materials: number }) =>
    `${c.codes} códigos, ${c.notes} anotações, ${c.subjects} matérias, ${c.goals} metas, ${c.materials} materiais`;
  const localCounts = {
    codes: ctx.data.codes.length, notes: ctx.data.notes.length,
    subjects: ctx.data.subjects.length, goals: ctx.data.goals.length,
    materials: ctx.data.materials.length,
  };

  const requireLogin = (action: string): boolean => {
    if (ctx.account) return true;
    ctx.toast(`Faça login antes de ${action}.`);
    openLogin(ctx);
    return false;
  };

  const cloudSave = () => {
    if (!requireLogin("salvar na nuvem")) return;
    ctx.confirmModal(
      "Salvar na nuvem",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>
        Salvar <strong>{countsText(localCounts)}</strong> na nuvem?
        {ctx.cloud
          ? <> Isso substitui a cópia da nuvem de {formatDateTime(ctx.cloud.updatedAt)} ({countsText(ctx.cloud.counts)}). A cópia anterior fica guardada como backup automático.</>
          : <> Ainda não há cópia na nuvem.</>}
        <br /><span className="muted">A cópia vai para o seu Supabase.</span>
      </p>,
      async () => {
        ctx.setModal(null);
        try {
          const { state } = await api.cloudSave({});
          ctx.applyServerState(state);
          ctx.toast("Dados salvos na nuvem com sucesso!");
        } catch (error) {
          ctx.toast(error instanceof Error ? error.message : "Erro ao salvar na nuvem.");
        }
      },
    );
  };

  const cloudLoad = () => {
    if (!requireLogin("carregar os dados da nuvem")) return;
    ctx.confirmModal(
      "Carregar da nuvem",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>
        Substituir os dados atuais ({countsText(localCounts)}) pela cópia da nuvem
        {ctx.cloud ? <> de {formatDateTime(ctx.cloud.updatedAt)} ({countsText(ctx.cloud.counts)})</> : null}?
        <br />Um <strong>backup automático</strong> dos dados atuais é criado antes — dá para restaurar em Configurações.
      </p>,
      async () => {
        ctx.setModal(null);
        try {
          const { state } = await api.cloudLoad({});
          ctx.applyServerState(state);
          ctx.toast("Dados carregados da nuvem com sucesso!");
        } catch (error) {
          ctx.toast(error instanceof Error ? error.message : "Erro ao carregar da nuvem.");
        }
      },
    );
  };

  return (
    <div className="app-header-actions">
      <div className="sidebar-account-actions">
        <span className="sidebar-action-label">Conta</span>
        <span id="storageStatus" title={ctx.account ? `Conta conectada: ${ctx.account}` : "Dados salvos no navegador"}>
          {ctx.account ? `Conta conectada: ${ctx.account}` : "Dados salvos no navegador"}
        </span>
        {ctx.account ? (
          <button className="btn btn-secondary" type="button" onClick={() => {
            void api.signOut().finally(() => {
              ctx.setAccount(null);
              ctx.toast("Você saiu da conta.");
            });
          }}>
            Sair da conta
          </button>
        ) : (
          <button className="btn btn-secondary" type="button" onClick={() => openLogin(ctx)}>
            Entrar / Criar conta
          </button>
        )}
      </div>
      <div className="sidebar-sync-actions">
        <span className="sidebar-action-label">
          Nuvem ·{" "}
          <span className="save-status" data-state={saveState} role="status">
            <span className="save-status-dot" aria-hidden="true" />{saveLabel}
          </span>
        </span>
        <div className="header-sync-buttons">
          <button className="btn btn-primary" type="button" onClick={cloudSave}>Salvar na nuvem</button>
          <button className="btn btn-secondary" type="button" onClick={cloudLoad}>Carregar da nuvem</button>
        </div>
      </div>
    </div>
  );
}

function openLogin(ctx: UiCtx) {
  ctx.setModal({
    title: "Entrar no DevStudy",
    body: <LoginForm ctx={ctx} />,
    confirmLabel: "Fechar",
    onConfirm: null,
  });
}

function LoginForm({ ctx }: { ctx: UiCtx }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<"login" | "forgot">("login");

  const signIn = async () => {
    if (!email.trim() || !password) { setMessage("Preencha e-mail e senha."); return; }
    setMessage("Entrando...");
    try {
      const userEmail = await api.signIn(email.trim(), password);
      ctx.setAccount(userEmail);
      // Sem isto, as imagens já carregadas sem sessão continuavam
      // indisponíveis até recarregar a página (principalmente no celular).
      ctx.applyServerState(await api.getState({}));
      ctx.setModal(null);
      ctx.toast("Login realizado com sucesso.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível entrar.");
    }
  };

  const signUp = async () => {
    if (!email.trim() || !password) { setMessage("Preencha e-mail e senha."); return; }
    if (password.length < 6) { setMessage("A senha precisa ter pelo menos 6 caracteres."); return; }
    setMessage("Criando conta...");
    try {
      const userEmail = await api.signUp(email.trim(), password);
      if (!userEmail) {
        setMessage("Conta criada. Confirme o e-mail que o Supabase enviou e depois entre.");
        return;
      }
      ctx.setAccount(userEmail);
      ctx.applyServerState(await api.getState({}));
      ctx.setModal(null);
      ctx.toast("Conta criada e login realizado com sucesso.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível criar a conta.");
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) { setMessage("Informe o e-mail da conta."); return; }
    setMessage("Enviando e-mail de recuperação...");
    try {
      await api.resetPassword(email.trim());
      setMode("login");
      setPassword("");
      setMessage("Enviamos um e-mail para você redefinir a senha.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível enviar o e-mail.");
    }
  };

  return (
    <div>
      <div className="form-field">
        <label className="form-label" htmlFor="loginEmail">E-mail</label>
        <input className="input" id="loginEmail" type="email" placeholder="seu@email.com"
          autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="loginPassword">Senha</label>
        <input className="input" id="loginPassword" type="password" placeholder="Sua senha"
          autoComplete={mode === "forgot" ? "new-password" : "current-password"}
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <p className="modal-hint" role="status">{message}</p>
      {mode === "login" ? (
        <>
          <button type="button" className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
            onClick={() => void signIn()}>
            Entrar
          </button>
          <button type="button" className="btn" id="registerAccountButton"
            style={{ width: "100%", marginTop: 8, justifyContent: "center" }} onClick={() => void signUp()}>
            Criar conta
          </button>
          <button type="button" className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginTop: 4 }}
            onClick={() => { setMode("forgot"); setMessage(""); }}>
            Esqueci minha senha
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
            onClick={() => void resetPassword()}>
            Enviar e-mail de recuperação
          </button>
          <button type="button" className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginTop: 4 }}
            onClick={() => { setMode("login"); setMessage(""); }}>
            Voltar para entrar
          </button>
        </>
      )}
      <p className="modal-hint" style={{ marginTop: 10 }}>
        Login do seu Supabase, com recuperação de senha por e-mail.
      </p>
    </div>
  );
}

/* ===== Cor por matéria (discreta, determinística) ===== */
const SUBJECT_COLORS = ["#6ea8fe", "#4cc38a", "#e2b04a", "#a78bfa", "#f27373", "#5ec8d8", "#e08bb8", "#9db380"];
function subjectColor(id: string, index?: number): string {
  if (index !== undefined && index >= 0) {
    return SUBJECT_COLORS[index % SUBJECT_COLORS.length] ?? "#6ea8fe";
  }
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length] ?? "#6ea8fe";
}

type CreateKind = "code" | "note" | "subject" | "goal";

/* ===== Ctrl+K: busca global e ações rápidas ===== */
interface PaletteItem {
  key: string;
  group: string;
  label: string;
  sub: string;
  icon: string;
  run: () => void;
}
function CommandPalette({ ctx, onCreate, onClose }: {
  ctx: UiCtx;
  onCreate: (kind: CreateKind) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const q = query.trim().toLowerCase();
  const items: PaletteItem[] = [];
  const actions: { kind: CreateKind; label: string; icon: string }[] = [
    { kind: "code", label: "Novo código", icon: "code" },
    { kind: "note", label: "Nova anotação", icon: "note" },
    { kind: "subject", label: "Nova matéria", icon: "book" },
    { kind: "goal", label: "Nova meta", icon: "target" },
  ];
  for (const a of actions) {
    if (!q || a.label.toLowerCase().includes(q)) {
      items.push({ key: `create-${a.kind}`, group: "Criar", label: a.label, sub: "Ação rápida", icon: a.icon,
        run: () => { onClose(); onCreate(a.kind); } });
    }
  }
  for (const n of NAV) {
    if (!q || n.label.toLowerCase().includes(q)) {
      items.push({ key: `nav-${n.view}`, group: "Ir para", label: n.label, sub: "Seção", icon: n.icon,
        run: () => { onClose(); if (n.view === "notes") ctx.setNoteSubjectFilter(null); ctx.navigate(n.view); } });
    }
  }
  if (q.length >= 2) {
    for (const hit of globalSearch(ctx.data, query)) {
      items.push({ key: `hit-${hit.kind}-${hit.id}`, group: "Resultados", label: hit.title, sub: hit.sub,
        icon: hit.kind === "code" ? "code" : hit.kind === "note" ? "note" : "file",
        run: () => {
          onClose();
          if (hit.kind === "code") ctx.navigate("code-detail", hit.id);
          else if (hit.kind === "note") ctx.navigate("note-editor", hit.id);
          else {
            const material = ctx.data.materials.find((m) => m.id === hit.id);
            if (material) ctx.setMaterialTab(material.type);
            ctx.navigate("materials");
          }
        } });
    }
    for (const subject of ctx.data.subjects) {
      if (subject.name.toLowerCase().includes(q)) {
        items.push({ key: `subject-${subject.id}`, group: "Matérias", label: `${subject.emoji || "📘"} ${subject.name}`,
          sub: `Matéria · ${statusInfo(subject.status).label}`, icon: "book",
          run: () => { onClose(); ctx.setNoteSubjectFilter(subject.id); ctx.navigate("notes"); } });
      }
    }
    for (const goal of ctx.data.goals) {
      if (goal.title.toLowerCase().includes(q)) {
        items.push({ key: `goal-${goal.id}`, group: "Metas", label: goal.title,
          sub: goal.status === "ativo" ? "Meta ativa" : "Meta concluída", icon: "target",
          run: () => { onClose(); ctx.navigate("goals"); } });
      }
    }
  }
  const clamped = Math.min(selected, Math.max(0, items.length - 1));

  return (
    <div className="palette-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Busca rápida">
        <input ref={inputRef} className="palette-input" aria-label="Buscar ou executar ação"
          placeholder="Buscar códigos, anotações, materiais… ou digite uma ação"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSelected(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") { e.preventDefault(); setSelected((v) => Math.min(v + 1, items.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setSelected((v) => Math.max(v - 1, 0)); }
            else if (e.key === "Enter") { e.preventDefault(); items[clamped]?.run(); }
          }} />
        <div className="palette-list" role="listbox" aria-label="Ações e resultados">
          {items.length === 0 ? (
            <div className="search-empty">Nada encontrado para “{query.trim()}”.</div>
          ) : (
            items.map((item, i) => (
              <div key={item.key}>
                {(i === 0 || items[i - 1]?.group !== item.group) && (
                  <div className="search-group-label">{item.group}</div>
                )}
                <button type="button" role="option" aria-selected={i === clamped}
                  className={`palette-item${i === clamped ? " selected" : ""}`}
                  onMouseEnter={() => setSelected(i)} onClick={item.run}>
                  <Icon name={item.icon} />
                  <span className="search-result-main">
                    <span className="search-result-title">{item.label}</span>
                    <span className="search-result-sub">{item.sub}</span>
                  </span>
                  {i === clamped && <span className="palette-enter" aria-hidden="true">↵</span>}
                </button>
              </div>
            ))
          )}
        </div>
        <div className="palette-foot">
          <span>↑↓ navegar</span><span>↵ abrir</span><span>Esc fechar</span>
        </div>
      </div>
    </div>
  );
}

/* ===== Universo de matérias (Canvas 2D leve, projeção 3D simples) ===== */
interface UniverseNode {
  subject: Subject;
  notes: number;
  codes: number;
  items: number;
  lastActivity: string | null;
  color: string;
}
function SubjectUniverse({ ctx, onCreate }: { ctx: UiCtx; onCreate: (kind: CreateKind) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const projectedRef = useRef<{ id: string; x: number; y: number; r: number }[]>([]);
  const hoverRef = useRef<string | null>(null);
  const mouseRef = useRef<{ x: number; y: number; inside: boolean }>({ x: 0.5, y: 0.5, inside: false });
  const clickRef = useRef<{ id: string; start: number } | null>(null);
  const [hover, setHover] = useState<{ node: UniverseNode; x: number; y: number } | null>(null);

  const nodes: UniverseNode[] = ctx.data.subjects.map((subject, index) => {
    const notes = ctx.data.notes.filter((n) => n.subjectId === subject.id);
    const codes = ctx.data.codes.filter((c) => c.subjectId === subject.id);
    const last = [...notes, ...codes].reduce<string | null>(
      (acc, item) => (!acc || item.updatedAt > acc ? item.updatedAt : acc), null);
    return {
      subject, notes: notes.length, codes: codes.length,
      items: notes.length + codes.length, lastActivity: last,
      color: subjectColor(subject.id, index),
    };
  });
  const nodesKey = nodes.map((n) => `${n.subject.id}:${n.items}:${n.subject.status}`).join("|");
  const totalCodes = ctx.data.codes.length;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let angle = 0.6;
    let parX = 0;
    let parY = 0;
    const hoverScale = new Map<string, number>();
    // Céu determinístico em 3 profundidades (mesmo céu a cada abertura).
    const stars = Array.from({ length: 240 }, (_, i) => {
      const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      const s2 = Math.sin(i * 269.5 + 183.3) * 28001.8384;
      const depth = [0.25, 0.55, 1][i % 3] ?? 0.5;
      return {
        x: s1 - Math.floor(s1), y: s2 - Math.floor(s2), depth,
        r: 0.4 + depth * 1.1, phase: (i * 37) % 628 / 100,
        tint: i % 11 === 0 ? "255,214,170" : i % 7 === 0 ? "170,210,255" : "205,220,245",
      };
    });
    const spherePoints = nodes.map((_, i) => {
      const total = Math.max(nodes.length, 1);
      const y = total === 1 ? 0.15 : 1 - (i / (total - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963;
      return { x: Math.cos(theta) * radius, y: y * 0.82, z: Math.sin(theta) * radius };
    });
    const orbits = [
      { rx: 1.3, ry: 0.4, tilt: -0.32, speed: 0.9 },
      { rx: 1.14, ry: 0.64, tilt: 0.5, speed: -0.6 },
      { rx: 1.5, ry: 0.28, tilt: 0.12, speed: 0.45 },
      { rx: 1.02, ry: 0.85, tilt: -0.9, speed: 0.3 },
    ] as const;

    const draw = (now: number) => {
      const t = reduced ? 0 : now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = wrap.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width < 10 || height < 10) return;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      // Parallax suave seguindo o mouse.
      const mouse = mouseRef.current;
      const targetX = mouse.inside && !reduced ? (mouse.x - 0.5) * 26 : 0;
      const targetY = mouse.inside && !reduced ? (mouse.y - 0.5) * 18 : 0;
      parX += (targetX - parX) * 0.045;
      parY += (targetY - parY) * 0.045;
      const cx = width / 2 + parX * 0.35;
      const cy = height / 2 + parY * 0.35;
      const R = Math.min(width, height) * 0.37;

      // Nebulosas de fundo (profundidade, sem pesar).
      const nebulae = [
        { x: 0.22, y: 0.18, r: 0.55, c: "59,90,246", a: 0.13 },
        { x: 0.82, y: 0.78, r: 0.5, c: "124,58,237", a: 0.10 },
        { x: 0.78, y: 0.12, r: 0.38, c: "13,148,136", a: 0.08 },
        { x: 0.12, y: 0.85, r: 0.42, c: "37,99,235", a: 0.09 },
      ];
      for (const neb of nebulae) {
        const nx = neb.x * width - parX * 0.5;
        const ny = neb.y * height - parY * 0.5;
        const nr = neb.r * Math.max(width, height);
        const g = context.createRadialGradient(nx, ny, 0, nx, ny, nr);
        g.addColorStop(0, `rgba(${neb.c},${neb.a})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        context.fillStyle = g;
        context.fillRect(0, 0, width, height);
      }
      // Estrelas com cintilação e parallax por profundidade.
      for (const star of stars) {
        const twinkle = reduced ? 0.7 : 0.45 + 0.55 * Math.abs(Math.sin(t * 0.0009 + star.phase));
        context.beginPath();
        context.arc(
          star.x * width - parX * star.depth,
          star.y * height - parY * star.depth,
          star.r, 0, Math.PI * 2);
        context.fillStyle = `rgba(${star.tint},${(0.14 + star.depth * 0.5) * twinkle})`;
        context.fill();
      }

      // Atmosfera: halo externo + anel de borda luminoso.
      const atmo = context.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.34);
      atmo.addColorStop(0, "rgba(96,150,255,0.20)");
      atmo.addColorStop(0.45, "rgba(80,130,240,0.08)");
      atmo.addColorStop(1, "rgba(0,0,0,0)");
      context.beginPath();
      context.arc(cx, cy, R * 1.34, 0, Math.PI * 2);
      context.fillStyle = atmo;
      context.fill();

      // Esfera com luz direcional (terminador) e brilho especular.
      const sphere = context.createRadialGradient(
        cx - R * 0.42, cy - R * 0.46, R * 0.05, cx, cy, R * 1.02);
      sphere.addColorStop(0, "rgba(168,196,240,0.42)");
      sphere.addColorStop(0.35, "rgba(84,112,168,0.30)");
      sphere.addColorStop(0.72, "rgba(30,42,68,0.34)");
      sphere.addColorStop(1, "rgba(8,12,20,0.55)");
      context.beginPath();
      context.arc(cx, cy, R, 0, Math.PI * 2);
      context.fillStyle = sphere;
      context.fill();
      // Grade do globo: meridianos girando + paralelos.
      context.save();
      context.beginPath();
      context.arc(cx, cy, R, 0, Math.PI * 2);
      context.clip();
      for (let k = 0; k < 6; k++) {
        const phase = angle * 0.85 + (k * Math.PI) / 6;
        const rx = Math.max(1.5, R * Math.abs(Math.cos(phase)));
        const facing = Math.sin(phase) > 0 ? 1 : 0.35;
        context.beginPath();
        context.ellipse(cx, cy, rx, R, 0, 0, Math.PI * 2);
        context.strokeStyle = `rgba(150,185,240,${0.13 * facing})`;
        context.lineWidth = 1;
        context.stroke();
      }
      for (const off of [-0.68, -0.4, -0.14, 0.14, 0.4, 0.68]) {
        const rx = R * Math.sqrt(Math.max(0, 1 - off * off));
        context.beginPath();
        context.ellipse(cx, cy + off * R, rx, rx * 0.16, 0, 0, Math.PI * 2);
        context.strokeStyle = "rgba(150,185,240,0.10)";
        context.stroke();
      }
      const spec = context.createRadialGradient(
        cx - R * 0.4, cy - R * 0.44, 0, cx - R * 0.4, cy - R * 0.44, R * 0.5);
      spec.addColorStop(0, "rgba(235,244,255,0.30)");
      spec.addColorStop(1, "rgba(0,0,0,0)");
      context.fillStyle = spec;
      context.fillRect(cx - R, cy - R, R * 2, R * 2);
      context.restore();
      // Borda da esfera (rim light).
      context.beginPath();
      context.arc(cx, cy, R, 0, Math.PI * 2);
      context.strokeStyle = "rgba(160,195,250,0.38)";
      context.lineWidth = 1.2;
      context.stroke();
      context.beginPath();
      context.arc(cx, cy, R + 1.5, Math.PI * 0.65, Math.PI * 1.55);
      context.strokeStyle = "rgba(210,230,255,0.55)";
      context.lineWidth = 2;
      context.stroke();

      // Órbitas com gradiente, tracejado em movimento e satélite viajando.
      for (const [oi, orbit] of orbits.entries()) {
        const grad = context.createLinearGradient(cx - R * orbit.rx, cy, cx + R * orbit.rx, cy);
        grad.addColorStop(0, "rgba(130,170,240,0.02)");
        grad.addColorStop(0.5, "rgba(150,190,255,0.34)");
        grad.addColorStop(1, "rgba(130,170,240,0.02)");
        context.beginPath();
        context.ellipse(cx, cy, R * orbit.rx, R * orbit.ry, orbit.tilt, 0, Math.PI * 2);
        context.strokeStyle = grad;
        context.lineWidth = 1;
        context.setLineDash([3, 8]);
        context.lineDashOffset = reduced ? 0 : -t * 0.012 * orbit.speed;
        context.stroke();
        context.setLineDash([]);
        const sa = angle * 2.4 * orbit.speed + oi * 1.7;
        const lx = Math.cos(sa) * R * orbit.rx;
        const ly = Math.sin(sa) * R * orbit.ry;
        const sx = cx + lx * Math.cos(orbit.tilt) - ly * Math.sin(orbit.tilt);
        const sy = cy + lx * Math.sin(orbit.tilt) + ly * Math.cos(orbit.tilt);
        const satGlow = context.createRadialGradient(sx, sy, 0, sx, sy, 9);
        satGlow.addColorStop(0, "rgba(200,225,255,0.85)");
        satGlow.addColorStop(1, "rgba(0,0,0,0)");
        context.beginPath();
        context.arc(sx, sy, 9, 0, Math.PI * 2);
        context.fillStyle = satGlow;
        context.fill();
        context.beginPath();
        context.arc(sx, sy, 1.9, 0, Math.PI * 2);
        context.fillStyle = "rgba(235,245,255,0.95)";
        context.fill();
      }

      // Códigos como poeira orbital brilhante.
      const dust = Math.min(totalCodes, 48);
      for (let i = 0; i < dust; i++) {
        const a = angle * 1.7 + (i / Math.max(dust, 1)) * Math.PI * 2;
        const rr = R * (1.06 + ((i * 13) % 10) / 26);
        const dx = cx + Math.cos(a) * rr;
        const dy = cy + Math.sin(a) * rr * 0.44;
        const tw = reduced ? 0.6 : 0.35 + 0.65 * Math.abs(Math.sin(t * 0.0016 + i));
        context.beginPath();
        context.arc(dx, dy, 1.7, 0, Math.PI * 2);
        context.fillStyle = `rgba(175,205,250,${0.55 * tw})`;
        context.fill();
      }

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const hoveredId = hoverRef.current;
      const projected = nodes.map((node, i) => {
        const p = spherePoints[i] ?? { x: 0, y: 0, z: 1 };
        const x = p.x * cosA + p.z * sinA;
        const z = -p.x * sinA + p.z * cosA;
        const depthScale = 1 + z * 0.24;
        const target = hoveredId === node.subject.id ? 1.45 : 1;
        const current = hoverScale.get(node.subject.id) ?? 1;
        const eased = current + (target - current) * 0.16;
        hoverScale.set(node.subject.id, eased);
        return {
          node,
          x: cx + x * R * 1.34 + parX * 0.55,
          y: cy + p.y * R * 1.08 + parY * 0.55,
          z,
          r: (7.5 + Math.min(node.items, 14) * 1.2) * depthScale * eased,
          phase: i * 1.31,
        };
      }).sort((a, b) => a.z - b.z);
      projectedRef.current = projected.map((p) => ({
        id: p.node.subject.id, x: p.x, y: p.y, r: Math.max(p.r, 16),
      }));

      for (const p of projected) {
        const isHover = hoveredId === p.node.subject.id;
        const dimmed = hoveredId !== null && !isHover;
        const depthAlpha = 0.5 + (p.z + 1) * 0.25;
        const focus = dimmed ? 0.38 : 1;
        const alpha = depthAlpha * focus;
        // Linha matéria → centro, com fluxo animado no hover.
        const lineGrad = context.createLinearGradient(cx, cy, p.x, p.y);
        lineGrad.addColorStop(0, "rgba(140,180,245,0.05)");
        lineGrad.addColorStop(1, p.node.color);
        context.beginPath();
        context.moveTo(cx, cy);
        context.lineTo(p.x, p.y);
        context.strokeStyle = lineGrad;
        context.globalAlpha = isHover ? 0.95 : 0.16 + alpha * 0.3;
        context.lineWidth = isHover ? 2 : 1;
        if (isHover && !reduced) {
          context.setLineDash([5, 6]);
          context.lineDashOffset = -t * 0.03;
        }
        context.stroke();
        context.setLineDash([]);
        context.globalAlpha = 1;
        // Itens da matéria orbitando o nó.
        const items = Math.min(p.node.items, 12);
        for (let i = 0; i < items; i++) {
          const a = angle * 2.4 + (i / Math.max(items, 1)) * Math.PI * 2 + p.phase;
          const orbitR = p.r + 15;
          const ix = p.x + Math.cos(a) * orbitR;
          const iy = p.y + Math.sin(a) * orbitR * 0.7;
          context.beginPath();
          context.moveTo(p.x, p.y);
          context.lineTo(ix, iy);
          context.strokeStyle = p.node.color;
          context.globalAlpha = (isHover ? 0.75 : 0.4) * alpha;
          context.lineWidth = 1;
          context.stroke();
          context.beginPath();
          context.arc(ix, iy, isHover ? 3.2 : 2.6, 0, Math.PI * 2);
          context.fillStyle = p.node.color;
          context.globalAlpha = Math.min(1, alpha + 0.25);
          context.shadowColor = p.node.color;
          context.shadowBlur = isHover ? 10 : 5;
          context.fill();
          context.shadowBlur = 0;
          context.globalAlpha = 1;
        }
        // Pulso sutil ao redor do nó.
        if (!reduced) {
          const pulse = (t * 0.00045 + p.phase / 6.28) % 1;
          context.beginPath();
          context.arc(p.x, p.y, p.r + 4 + pulse * 16, 0, Math.PI * 2);
          context.strokeStyle = p.node.color;
          context.globalAlpha = (1 - pulse) * 0.35 * alpha;
          context.lineWidth = 1.4;
          context.stroke();
          context.globalAlpha = 1;
        }
        // Glow + corpo do nó com núcleo claro.
        const glowR = p.r * (isHover ? 4 : 3);
        const glow = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
        glow.addColorStop(0, p.node.color);
        glow.addColorStop(0.4, p.node.color);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        context.globalAlpha = (isHover ? 0.6 : 0.36) * alpha + 0.1;
        context.beginPath();
        context.arc(p.x, p.y, glowR, 0, Math.PI * 2);
        context.fillStyle = glow;
        context.fill();
        context.globalAlpha = 1;
        const body = context.createRadialGradient(
          p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
        body.addColorStop(0, "rgba(255,255,255,0.95)");
        body.addColorStop(0.35, p.node.color);
        body.addColorStop(1, p.node.color);
        context.beginPath();
        context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        context.fillStyle = body;
        context.globalAlpha = 0.6 + alpha * 0.4;
        context.shadowColor = p.node.color;
        context.shadowBlur = isHover ? 26 : 14;
        context.fill();
        context.shadowBlur = 0;
        context.globalAlpha = 1;
        if (isHover) {
          context.beginPath();
          context.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2);
          context.strokeStyle = "rgba(225,238,255,0.9)";
          context.lineWidth = 1.6;
          context.stroke();
          context.beginPath();
          context.arc(p.x, p.y, p.r + 11, 0, Math.PI * 2);
          context.strokeStyle = p.node.color;
          context.globalAlpha = 0.5;
          context.stroke();
          context.globalAlpha = 1;
        }
        // Onda de clique: expande e some antes de navegar.
        const click = clickRef.current;
        if (click && click.id === p.node.subject.id && !reduced) {
          const progress = Math.min(1, (now - click.start) / 320);
          context.beginPath();
          context.arc(p.x, p.y, p.r + progress * 84, 0, Math.PI * 2);
          context.strokeStyle = p.node.color;
          context.globalAlpha = (1 - progress) * 0.85;
          context.lineWidth = 2.4;
          context.stroke();
          context.beginPath();
          context.arc(p.x, p.y, p.r + progress * 46, 0, Math.PI * 2);
          context.strokeStyle = "rgba(235,245,255,0.9)";
          context.globalAlpha = (1 - progress) * 0.7;
          context.lineWidth = 1.6;
          context.stroke();
          context.globalAlpha = 1;
        }
        context.font = `${isHover ? "700 13px" : "600 12px"} -apple-system, "Segoe UI", Roboto, sans-serif`;
        context.textAlign = "center";
        context.shadowColor = "rgba(0,0,0,0.85)";
        context.shadowBlur = 7;
        context.fillStyle = isHover
          ? "rgba(245,249,255,1)"
          : `rgba(214,226,245,${(0.4 + alpha * 0.6) * focus})`;
        // Rótulo sempre dentro do canvas, mesmo com o nó na borda.
        const labelHalf = context.measureText(p.node.subject.name).width / 2;
        const labelX = Math.min(
          Math.max(p.x, labelHalf + 6),
          Math.max(labelHalf + 6, width - labelHalf - 6));
        const labelY = Math.min(p.y + p.r + 18, height - 8);
        context.fillText(p.node.subject.name, labelX, labelY);
        context.shadowBlur = 0;
      }
    };

    const loop = (now: number) => {
      if (!document.hidden) {
        angle += hoverRef.current ? 0.0007 : 0.0017;
        draw(now);
      }
      raf = window.requestAnimationFrame(loop);
    };
    draw(performance.now());
    if (!reduced) raf = window.requestAnimationFrame(loop);
    const observer = new ResizeObserver(() => draw(performance.now()));
    observer.observe(wrap);
    return () => { window.cancelAnimationFrame(raf); observer.disconnect(); };
    // nodesKey resume as matérias; redesenha quando mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodesKey, totalCodes]);

  const openSubject = (subjectId: string) => {
    ctx.setNoteSubjectFilter(subjectId);
    ctx.navigate("notes");
  };

  const hitAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    return [...projectedRef.current].reverse()
      .find((p) => Math.hypot(p.x - mx, p.y - my) <= p.r + 8);
  };

  return (
    <div className="panel universe-panel">
      <div className="universe-head">
        <h2 className="panel-title universe-title">Universo de matérias</h2>
        <span className="universe-hint">Clique numa matéria para abrir as anotações dela</span>
      </div>
      <div className="universe-wrap" ref={wrapRef}>
        <canvas ref={canvasRef} className="universe-canvas" aria-hidden="true"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            mouseRef.current = {
              x: (e.clientX - rect.left) / Math.max(rect.width, 1),
              y: (e.clientY - rect.top) / Math.max(rect.height, 1),
              inside: true,
            };
            const hit = hitAt(e.clientX, e.clientY);
            hoverRef.current = hit?.id ?? null;
            const node = hit ? nodes.find((n) => n.subject.id === hit.id) : undefined;
            setHover(node && hit ? { node, x: hit.x, y: hit.y } : null);
            e.currentTarget.style.cursor = hit ? "pointer" : "default";
          }}
          onMouseLeave={() => {
            hoverRef.current = null;
            mouseRef.current.inside = false;
            setHover(null);
          }}
          onClick={(e) => {
            const hit = hitAt(e.clientX, e.clientY);
            if (!hit) return;
            const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            if (reduced) { openSubject(hit.id); return; }
            clickRef.current = { id: hit.id, start: performance.now() };
            window.setTimeout(() => {
              clickRef.current = null;
              openSubject(hit.id);
            }, 300);
          }} />
        {nodes.length === 0 && (
          <div className="universe-empty">
            <p>Seu universo começa com a primeira matéria.</p>
            <button className="btn btn-primary btn-sm" type="button" onClick={() => onCreate("subject")}>
              <Icon name="plus" /> Nova matéria
            </button>
          </div>
        )}
        {nodes.length > 0 && (
          <div className="universe-legend" aria-hidden="true">
            <span><span className="universe-legend-node" /> matéria (tamanho = itens)</span>
            <span><span className="universe-legend-item" /> anotação ou código</span>
          </div>
        )}
        {hover && (
          <div className="universe-tooltip" style={{ left: hover.x, top: hover.y }} role="status">
            <strong>{hover.node.subject.emoji || "📘"} {hover.node.subject.name}</strong>
            <span>{statusInfo(hover.node.subject.status).label} · {hover.node.notes} {hover.node.notes === 1 ? "anotação" : "anotações"} · {hover.node.codes} {hover.node.codes === 1 ? "código" : "códigos"}</span>
            <span className="progress-track universe-progress">
              <span className="progress-fill" style={{ width: `${statusInfo(hover.node.subject.status).progress}%` }} />
            </span>
            <span className="muted">
              {hover.node.lastActivity
                ? `Última atividade: ${formatDateTime(hover.node.lastActivity)}`
                : "Sem itens ainda"}
            </span>
          </div>
        )}
      </div>
      {nodes.length > 0 && (
        <div className="universe-list">
          {nodes.map((node) => (
            <button key={node.subject.id} type="button" className="universe-chip"
              aria-label={`Abrir anotações de ${node.subject.name}`}
              onClick={() => openSubject(node.subject.id)}>
              <span className="subject-dot" style={{ background: node.color }} aria-hidden="true" />
              {node.subject.name}
              <span className="muted">{node.items}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===== Início ===== */
function HomeView({ ctx, onCreate }: { ctx: UiCtx; onCreate: (kind: CreateKind) => void }) {
  const d = ctx.data;
  const stats = [
    { icon: "code", value: d.codes.length, label: "Códigos salvos" },
    { icon: "note", value: d.notes.length, label: "Anotações" },
    { icon: "book", value: d.subjects.filter((s) => s.status === "em_andamento").length, label: "Matérias em andamento" },
    { icon: "book", value: d.subjects.filter((s) => s.status === "concluida").length, label: "Matérias concluídas" },
    { icon: "target", value: d.goals.filter((g) => g.status === "ativo").length, label: "Metas ativas" },
  ];
  const last = d.history[0];
  const recent = d.history.slice(0, 6);

  // Atividade da semana: últimos 7 dias a partir do histórico real.
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (6 - i));
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    const count = d.history.filter((h) => {
      const t = new Date(h.createdAt).getTime();
      return t >= day.getTime() && t < next.getTime();
    }).length;
    return {
      label: day.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
      date: day.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
      count,
      today: i === 6,
    };
  });
  const weekMax = Math.max(1, ...week.map((w) => w.count));

  const activeGoals = d.goals.filter((g) => g.status === "ativo");
  const doneGoals = d.goals.filter((g) => g.status === "concluida").length;

  const recentItems = [
    ...d.codes.map((c) => ({ key: `code-${c.id}`, icon: "code", title: c.title, sub: `Código · ${c.language}`, at: c.updatedAt,
      open: () => ctx.navigate("code-detail", c.id) })),
    ...d.notes.map((n) => ({ key: `note-${n.id}`, icon: "note", title: `${n.emoji || "📝"} ${n.title}`, sub: `Anotação · ${n.pages.length} ${n.pages.length === 1 ? "página" : "páginas"}`, at: n.updatedAt,
      open: () => ctx.navigate("note-editor", n.id) })),
    ...d.materials.map((m) => ({ key: `mat-${m.id}`, icon: "file", title: m.title,
      sub: `Material · ${m.type === "video" ? "Vídeo" : m.type === "book" ? "Livro" : "Link/Site"}`, at: m.updatedAt,
      open: () => { ctx.setMaterialTab(m.type); ctx.navigate("materials"); } })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);

  return (
    <section className="view">
      <div className="view-head">
        <div>
          <h1 className="view-title">Início</h1>
          <p className="view-subtitle">Visão geral dos seus estudos</p>
        </div>
      </div>
      <section className="home-shortcuts" aria-labelledby="homeShortcutsTitle">
        <h2 className="home-shortcuts-title" id="homeShortcutsTitle">Áreas principais</h2>
        <div className="home-shortcuts-grid">
          {([
            { view: "codes" as View, icon: "code", name: "Códigos", desc: "Seus códigos e projetos" },
            { view: "notes" as View, icon: "note", name: "Anotações", desc: "Suas notas de estudo" },
            { view: "materials" as View, icon: "file", name: "Materiais", desc: "Livros, PDFs e vídeos" },
          ]).map((card) => (
            <button key={card.view} className="home-shortcut-card" type="button" onClick={() => ctx.navigate(card.view)}>
              <span className="home-shortcut-icon"><Icon name={card.icon} /></span>
              <span className="home-shortcut-name">{card.name}</span>
              <span className="home-shortcut-description">{card.desc}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="stats-grid">
        {stats.map((s) => (
          <div className="stat-card" key={s.label}>
            <span className="stat-icon"><Icon name={s.icon} /></span>
            <span className="stat-value">{s.value}</span>
            <span className="stat-label">{s.label}</span>
          </div>
        ))}
      </div>

      <div className="dash-grid">
        <SubjectUniverse ctx={ctx} onCreate={onCreate} />
        <div className="dash-side">
          <div className="panel">
            <h2 className="panel-title">Atividade da semana</h2>
            <div className="week-chart" role="img"
              aria-label={`Atividades nos últimos 7 dias: ${week.map((w) => `${w.label} ${w.count}`).join(", ")}`}>
              {week.map((w) => (
                <div className="week-day" key={w.date} title={`${w.date}: ${w.count} ${w.count === 1 ? "atividade" : "atividades"}`}>
                  <span className="week-count">{w.count > 0 ? w.count : ""}</span>
                  <span className="week-bar-track">
                    <span className={`week-bar${w.today ? " today" : ""}`}
                      style={{ height: `${Math.max(w.count === 0 ? 4 : 14, (w.count / weekMax) * 100)}%` }} />
                  </span>
                  <span className={`week-label${w.today ? " today" : ""}`}>{w.today ? "hoje" : w.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head-row">
              <h2 className="panel-title panel-title-inline">Metas</h2>
              <button className="btn btn-sm btn-secondary" type="button" onClick={() => onCreate("goal")}>
                <Icon name="plus" /> Nova meta
              </button>
            </div>
            {d.goals.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>Nenhuma meta ainda. Crie a primeira para acompanhar seu progresso.</p>
            ) : (
              <>
                <div className="progress-track" style={{ margin: "2px 0 10px" }}>
                  <div className="progress-fill" style={{ width: `${(doneGoals / d.goals.length) * 100}%` }} />
                </div>
                <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
                  {doneGoals} de {d.goals.length} {d.goals.length === 1 ? "meta concluída" : "metas concluídas"}
                </p>
                {activeGoals.slice(0, 4).map((g) => (
                  <button key={g.id} type="button" className="dash-row" onClick={() => ctx.navigate("goals")}>
                    <Icon name="target" />
                    <span className="dash-row-main">
                      <span className="dash-row-title">{g.title}</span>
                      {g.deadline && (
                        <span className="dash-row-sub">Prazo: {g.deadline.split("-").reverse().join("/")}</span>
                      )}
                    </span>
                    <span className="row-item-chevron"><Icon name="chevron" /></span>
                  </button>
                ))}
                {activeGoals.length === 0 && (
                  <p className="muted" style={{ fontSize: 13 }}>Todas as metas concluídas. 🎯</p>
                )}
              </>
            )}
          </div>

          <div className="panel">
            <h2 className="panel-title">Itens recentes</h2>
            {recentItems.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>Comece criando um código ou anotação.</p>
            ) : (
              recentItems.map((item) => (
                <button key={item.key} type="button" className="dash-row" onClick={item.open}>
                  <Icon name={item.icon} />
                  <span className="dash-row-main">
                    <span className="dash-row-title">{item.title}</span>
                    <span className="dash-row-sub">{item.sub} · {formatDateTime(item.at)}</span>
                  </span>
                  <span className="row-item-chevron"><Icon name="chevron" /></span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="home-columns">
        <div className="panel">
          <h2 className="panel-title">Última atividade</h2>
          <div className="last-activity">
            {last ? (
              <>
                <span className="last-activity-text">{last.message}</span>
                <span className="muted" style={{ fontSize: 12 }}>{formatDateTime(last.createdAt)}</span>
              </>
            ) : (
              <span className="muted">Nenhuma atividade registrada ainda.</span>
            )}
          </div>
        </div>
        <div className="panel">
          <h2 className="panel-title">Atividade recente</h2>
          {recent.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>Comece criando um código ou anotação.</p>
          ) : (
            recent.map((h) => (
              <div className="history-item" key={h.id} style={{ border: "none", background: "transparent", padding: "8px 0" }}>
                <span className="history-icon" style={{ width: 28, height: 28 }}><Icon name={historyIconName(h.type)} /></span>
                <div className="history-main">
                  <div className="history-msg" style={{ fontSize: 13 }}>{h.message}</div>
                  <div className="history-date">{formatDateTime(h.createdAt)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

/* ===== Códigos ===== */
function CodesView({ ctx }: { ctx: UiCtx }) {
  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Códigos" subtitle="Guarde e organize trechos de código"
        action={
          <button className="btn btn-primary" type="button" onClick={() => ctx.navigate("code-editor")}>
            <Icon name="plus" /> Novo código
          </button>
        } />
      <div className="list">
        {ctx.data.codes.length === 0 ? (
          <EmptyState icon="code" title="Nenhum código salvo" sub={'Clique em "Novo código" para começar.'} />
        ) : (
          ctx.data.codes.map((c) => (
            <button className="row-item" key={c.id} type="button" onClick={() => ctx.navigate("code-detail", c.id)}>
              <span className="lang-badge">{c.language}</span>
              <span className="row-item-main">
                <span className="row-item-title">{c.title}</span>
                <span className="row-item-sub">Atualizado {formatDateTime(c.updatedAt)} · {c.versions.length} versões</span>
              </span>
              <span className="row-item-chevron"><Icon name="chevron" /></span>
            </button>
          ))
        )}
      </div>
    </section>
  );
}

async function copyText(text: string, toast: (m: string) => void, message: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast(message);
}

function CodeDetailView({ ctx, id }: { ctx: UiCtx; id: string | null }) {
  const code = ctx.data.codes.find((c) => c.id === id);
  if (!code) {
    return (
      <section className="view">
        <EmptyState icon="code" title="Código não encontrado" sub="Ele pode ter sido excluído." />
        <button className="btn btn-secondary" type="button" style={{ marginTop: 14 }} onClick={() => ctx.navigate("codes")}>
          Voltar para Códigos
        </button>
      </section>
    );
  }
  const deleteCode = () => {
    ctx.confirmModal(
      "Excluir código",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Tem certeza que deseja excluir <strong>{code.title}</strong>? Esta ação não pode ser desfeita.</p>,
      () => {
        ctx.setModal(null);
        ctx.persist(addHistory(
          { ...ctx.data, codes: ctx.data.codes.filter((c) => c.id !== code.id) },
          "code_deleted", `Código excluído: ${code.title}`,
        ));
        ctx.navigate("codes");
        ctx.toast("Código excluído.");
      },
      true,
    );
  };
  const restoreVersion = (versionId: string) => {
    const version = code.versions.find((v) => v.id === versionId);
    if (!version) return;
    ctx.confirmModal(
      "Restaurar versão",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Restaurar a versão <strong>{version.title}</strong>? O conteúdo atual será substituído (e guardado como nova versão).</p>,
      () => {
        ctx.setModal(null);
        const updated: CodeItem = {
          ...code,
          content: version.content,
          updatedAt: nowISO(),
          versions: [...code.versions, {
            id: uid(), title: "Estado anterior à restauração", description: "",
            content: code.content, createdAt: nowISO(),
          }],
        };
        ctx.persist(addHistory(
          { ...ctx.data, codes: ctx.data.codes.map((c) => (c.id === code.id ? updated : c)) },
          "code_updated", `Código restaurado: ${code.title}`,
        ));
        ctx.toast("Versão restaurada.");
      },
    );
  };
  const viewVersion = (versionId: string) => {
    const version = code.versions.find((v) => v.id === versionId);
    if (!version) return;
    ctx.setModal({
      title: `Versão: ${version.title}`,
      body: (
        <div className="form-field">
          <div className="form-label">{version.title}</div>
          <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>{formatDateTime(version.createdAt)}</div>
          <pre className="code-block" style={{ maxHeight: "40vh" }}>{version.content}</pre>
        </div>
      ),
      confirmLabel: "Fechar",
      onConfirm: null,
    });
  };

  return (
    <section className="view">
      <div className="view-head">
        <button className="btn btn-ghost" type="button" onClick={() => ctx.navigate("codes")}>
          <Icon name="back" /> Voltar
        </button>
        <div className="view-head-actions">
          <button className="btn btn-secondary" type="button" onClick={() => ctx.navigate("code-editor", code.id)}>
            <Icon name="edit" /> Editar
          </button>
          <button className="btn btn-secondary" type="button"
            onClick={() => void copyText(code.content, ctx.toast, "Código copiado para a área de transferência.")}>
            <Icon name="copy" /> Copiar
          </button>
          <button className="btn btn-secondary" type="button"
            onClick={() => {
              downloadTextFile(`${slugFileName(code.title)}.md`, codeToMarkdown(code));
              ctx.toast("Código exportado em Markdown.");
            }}>
            <Icon name="download" /> Exportar .md
          </button>
          <button className="btn btn-danger" type="button" onClick={deleteCode}>
            <Icon name="trash" /> Excluir
          </button>
        </div>
      </div>
      <div className="detail-body">
        <h1 className="view-title">{code.title}</h1>
        <div className="detail-meta">
          <span className="lang-badge">{code.language}</span>
          <span>Criado em {formatDateTime(code.createdAt)}</span>
          <span>Atualizado em {formatDateTime(code.updatedAt)}</span>
        </div>
        <pre className="code-block">{code.content}</pre>
        <div className="detail-section">
          <h2 className="detail-section-title">Histórico de versões</h2>
          {code.versions.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>Nenhuma versão registrada.</p>
          ) : (
            [...code.versions].reverse().map((v) => (
              <div className="version-item" key={v.id}>
                <div className="version-main">
                  <span className="version-title">{v.title}</span>
                  {v.description && <span className="version-desc">{v.description}</span>}
                  <span className="version-date">{formatDateTime(v.createdAt)}</span>
                </div>
                <div className="version-actions">
                  <button className="btn btn-sm btn-secondary" type="button" onClick={() => viewVersion(v.id)}>Ver</button>
                  <button className="btn btn-sm btn-secondary" type="button" onClick={() => restoreVersion(v.id)}>Restaurar</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

function CodeEditorView({ ctx, id }: { ctx: UiCtx; id: string | null }) {
  const existing = id ? ctx.data.codes.find((c) => c.id === id) : undefined;
  const [title, setTitle] = useState(existing?.title ?? "");
  const [language, setLanguage] = useState(existing?.language ?? "JavaScript");
  const [subjectId, setSubjectId] = useState(existing?.subjectId ?? "");
  const [content, setContent] = useState(existing?.content ?? "");
  const baselineRef = useRef(JSON.stringify({
    title: existing?.title ?? "", language: existing?.language ?? "JavaScript",
    subjectId: existing?.subjectId ?? "", content: existing?.content ?? "",
  }));
  const gutterRef = useRef<HTMLDivElement>(null);
  const lines = content.split("\n").length;

  const save = useCallback(() => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) { ctx.toast("Informe um título para o código."); return; }
    if (!content.trim()) { ctx.toast("O código está vazio."); return; }
    if (existing) {
      const changed = existing.content !== content || existing.title !== trimmedTitle || existing.language !== language || (existing.subjectId ?? "") !== subjectId;
      if (!changed) { ctx.toast("Nenhuma alteração detectada."); return; }
      const updated: CodeItem = {
        ...existing,
        title: trimmedTitle,
        language,
        subjectId,
        content,
        updatedAt: nowISO(),
        versions: existing.content !== content
          ? [...existing.versions, {
              id: uid(), title: "Alteração de código", description: "",
              content: existing.content, createdAt: nowISO(),
            }]
          : existing.versions,
      };
      ctx.persist(addHistory(
        { ...ctx.data, codes: ctx.data.codes.map((c) => (c.id === existing.id ? updated : c)) },
        "code_updated", `Código atualizado: ${trimmedTitle}`,
      ));
      baselineRef.current = JSON.stringify({ title: trimmedTitle, language, subjectId, content });
      ctx.navigate("codes");
      ctx.toast("Código salvo.");
    } else {
      const newCode: CodeItem = {
        id: uid(), title: trimmedTitle, language, subjectId, content,
        createdAt: nowISO(), updatedAt: nowISO(), versions: [],
      };
      ctx.persist(addHistory(
        { ...ctx.data, codes: [newCode, ...ctx.data.codes] },
        "code_created", `Código criado: ${trimmedTitle}`,
      ));
      baselineRef.current = JSON.stringify({ title: trimmedTitle, language, subjectId, content });
      ctx.navigate("codes");
      ctx.toast("Código criado.");
    }
  }, [title, language, subjectId, content, existing, ctx]);

  useEffect(() => {
    ctx.dirtyGuardRef.current = () =>
      JSON.stringify({ title, language, subjectId, content }) !== baselineRef.current;
    ctx.saveEditorRef.current = save;
    return () => { ctx.dirtyGuardRef.current = null; ctx.saveEditorRef.current = null; };
  }, [title, language, subjectId, content, save, ctx]);

  return (
    <section className="view view-fill">
      <div className="editor-topbar">
        <button className="btn btn-ghost" type="button" onClick={() => ctx.navigate("codes")}>
          <Icon name="back" /> Voltar
        </button>
        <input className="input editor-title-input" aria-label="Título do código" placeholder="Título do código"
          value={title} onChange={(e) => setTitle(e.target.value)} />
        <select className="select" aria-label="Linguagem" value={language} onChange={(e) => setLanguage(e.target.value)}>
          {LANGUAGES.map((lang) => <option key={lang}>{lang}</option>)}
        </select>
        <select className="select" aria-label="Matéria do código" value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">Sem matéria</option>
          {ctx.data.subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>{subject.name}</option>
          ))}
        </select>
        <div className="editor-actions">
          <button className="btn btn-primary" type="button" onClick={save}>
            <Icon name="check" /> Salvar
          </button>
        </div>
      </div>
      <div className="editor-shell">
        <div className="editor-tabbar">
          <div className="editor-tab">
            <Icon name="code" />
            <span className="editor-tab-name">{title || "untitled"}</span>
            <span className="editor-tab-lang">{language}</span>
          </div>
          <span className="editor-tab-meta">{lines} {lines === 1 ? "linha" : "linhas"}</span>
        </div>
        <div className="editor-body">
          <div className="editor-gutter" ref={gutterRef} aria-hidden="true">
            {Array.from({ length: lines }, (_, i) => i + 1).join("\n")}
          </div>
          <textarea className="editor-textarea" aria-label="Código" spellCheck={false} wrap="off"
            placeholder="Cole ou escreva seu código aqui..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onScroll={(e) => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop; }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const ta = e.currentTarget;
                const start = ta.selectionStart;
                const next = `${content.slice(0, start)}  ${content.slice(ta.selectionEnd)}`;
                setContent(next);
                requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2; });
              }
            }} />
        </div>
      </div>
    </section>
  );
}

/* ===== Anotações ===== */
function NotesView({ ctx }: { ctx: UiCtx }) {
  const filterSubject = ctx.noteSubjectFilter
    ? ctx.data.subjects.find((s) => s.id === ctx.noteSubjectFilter)
    : undefined;
  const visibleNotes = filterSubject
    ? ctx.data.notes.filter((n) => n.subjectId === filterSubject.id)
    : ctx.data.notes;
  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Anotações" subtitle="Bloco de notas para os seus estudos"
        action={
          <button className="btn btn-primary" type="button" onClick={() => ctx.navigate("note-editor")}>
            <Icon name="plus" /> Nova anotação
          </button>
        } />
      {filterSubject && (
        <div className="filter-chip-row">
          <span className="filter-chip">
            <span className="subject-dot" style={{ background: subjectColor(filterSubject.id, ctx.data.subjects.findIndex((s) => s.id === filterSubject.id)) }} aria-hidden="true" />
            Matéria: {filterSubject.name}
            <button type="button" aria-label="Limpar filtro de matéria"
              onClick={() => ctx.setNoteSubjectFilter(null)}>
              <Icon name="x" />
            </button>
          </span>
        </div>
      )}
      <div className="list">
        {visibleNotes.length === 0 ? (
          <EmptyState icon="note" title="Nenhuma anotação"
            sub={filterSubject
              ? `Nenhuma anotação de ${filterSubject.name} ainda. Clique em "Nova anotação" para começar.`
              : 'Clique em "Nova anotação" para começar.'} />
        ) : (
          visibleNotes.map((n) => {
            const subject = ctx.data.subjects.find((s) => s.id === n.subjectId);
            return (
              <button className="row-item" key={n.id} type="button" onClick={() => ctx.navigate("note-editor", n.id)}>
                <span style={{ fontSize: 22 }}>{n.emoji || "📝"}</span>
                <span className="row-item-main">
                  <span className="row-item-title">{n.title}</span>
                  <span className="row-item-sub">
                    {n.pages.length} {n.pages.length === 1 ? "página" : "páginas"}
                    {/* Com o filtro ativo a matéria já está no chip e na sidebar;
                        repetir em cada linha só polui. */}
                    {!filterSubject && (subject
                      ? <> · <span className="subject-dot" style={{ background: subjectColor(subject.id, ctx.data.subjects.findIndex((s) => s.id === subject.id)) }} aria-hidden="true" /> {subject.name}</>
                      : " · Sem matéria")}
                  </span>
                </span>
                <span className="row-item-chevron"><Icon name="chevron" /></span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

type NoteImageItem = NoteItem["pages"][number]["images"][number];

/** Imagem da anotação: link expirado vira estado honesto com reenvio,
 *  nunca ícone quebrado nem tela quebrada. */
function NoteImageCard({ image, src, onOpen, onRemove, onReplace }: {
  image: NoteImageItem;
  src: string;
  onOpen: () => void;
  onRemove: () => void;
  onReplace: () => void;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  const unavailable = !src || broken;
  return (
    <figure className="note-image-card">
      {unavailable ? (
        <div className="note-image-unavailable">
          <Icon name="image" />
          <span>Imagem indisponível</span>
          <span className="note-image-unavailable-sub">Entre na sua conta para carregar, ou reenvie o arquivo.</span>
          <button className="btn btn-sm btn-secondary" type="button"
            aria-label={`Reenviar imagem ${image.name}`} onClick={onReplace}>
            <Icon name="upload" /> Reenviar imagem
          </button>
        </div>
      ) : (
        <button className="note-image-open" type="button" aria-label={`Abrir imagem ${image.name}`}
          onClick={onOpen}>
          <img src={src} alt={image.name} onError={() => setBroken(true)} />
        </button>
      )}
      <figcaption>
        <span>{image.name}</span>
        <button className="btn btn-sm btn-danger" type="button" aria-label={`Remover imagem ${image.name}`}
          onClick={onRemove}>
          Remover
        </button>
      </figcaption>
    </figure>
  );
}

function ImageDetailBody({ image, src, onReplace }: {
  image: NoteImageItem;
  src: string;
  onReplace: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const unavailable = !src || broken;
  return (
    <div className="image-detail-view">
      {unavailable ? (
        <>
          <p className="muted">Imagem indisponível: entre na sua conta para ela carregar do Supabase. Se continuar assim logado, reenvie o arquivo — a nova fica guardada e não expira.</p>
          <button className="btn btn-primary" type="button" onClick={onReplace}>
            <Icon name="upload" /> Reenviar imagem
          </button>
        </>
      ) : (
        <>
          <img className="image-detail-preview" src={src} alt={image.name}
            onError={() => setBroken(true)} />
          <p className="modal-hint">
            {image.blobKey
              ? "Guardada fora do documento, com URL renovada a cada abertura — não expira mais."
              : "Imagem por link externo."}
          </p>
        </>
      )}
    </div>
  );
}

function NoteEditorView({ ctx, id }: { ctx: UiCtx; id: string | null }) {
  const existing = id ? ctx.data.notes.find((n) => n.id === id) : undefined;
  const [draft, setDraft] = useState<NoteItem>(() =>
    existing
      ? JSON.parse(JSON.stringify(existing)) as NoteItem
      : {
          id: "", title: "", emoji: "📝", subjectId: "",
          createdAt: nowISO(), updatedAt: nowISO(),
          pages: [{ id: uid(), title: "Página 1", content: "", images: [] }],
        },
  );
  const [pageId, setPageId] = useState(draft.pages[0]?.id ?? "");
  // Página com imagem já abre mostrando (inclusive indisponível p/ reenviar).
  const [imagesVisible, setImagesVisible] = useState(() => (draft.pages[0]?.images.length ?? 0) > 0);
  const [focusMode, setFocusMode] = useState(() => window.matchMedia("(max-width: 620px)").matches);
  const baselineRef = useRef(JSON.stringify(draft));
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);

  const page = draft.pages.find((p) => p.id === pageId) ?? draft.pages[0];
  const looksLikeCode = page ? isNoteCode(page.content) : false;

  // Trocar para uma página com imagem mostra as imagens dela. No celular
  // o modo foco esconde a barra com "Mostrar imagens", então sem isto a
  // imagem de outra página ficava inacessível sem abrir as Opções.
  useEffect(() => {
    if ((page?.images.length ?? 0) > 0) setImagesVisible(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  const updatePage = (patch: Partial<NoteItem["pages"][number]>) => {
    if (!page) return;
    setDraft((d) => ({ ...d, pages: d.pages.map((p) => (p.id === page.id ? { ...p, ...patch } : p)) }));
  };

  const save = useCallback(() => {
    const title = draft.title.trim();
    if (!title) { ctx.toast("Informe um título para a anotação."); return; }
    const toSave: NoteItem = { ...draft, title, updatedAt: nowISO() };
    if (existing) {
      if (JSON.stringify({ ...existing, updatedAt: toSave.updatedAt }) === JSON.stringify(toSave)) {
        ctx.toast("Nenhuma alteração detectada.");
        return;
      }
      ctx.persist(addHistory(
        { ...ctx.data, notes: ctx.data.notes.map((n) => (n.id === existing.id ? toSave : n)) },
        "note_updated", `Anotação atualizada: ${title}`,
      ));
      baselineRef.current = JSON.stringify(toSave);
      ctx.navigate("notes");
      ctx.toast("Anotação salva.");
    } else {
      const created: NoteItem = { ...toSave, id: uid(), createdAt: nowISO() };
      ctx.persist(addHistory(
        { ...ctx.data, notes: [created, ...ctx.data.notes] },
        "note_created", `Anotação criada: ${title}`,
      ));
      baselineRef.current = JSON.stringify(created);
      ctx.navigate("notes");
      ctx.toast("Anotação criada.");
    }
  }, [draft, existing, ctx]);

  useEffect(() => {
    ctx.dirtyGuardRef.current = () => JSON.stringify(draft) !== baselineRef.current;
    ctx.saveEditorRef.current = save;
    return () => { ctx.dirtyGuardRef.current = null; ctx.saveEditorRef.current = null; };
  }, [draft, save, ctx]);

  if (!page) return null;

  const deleteNote = () => {
    ctx.confirmModal(
      "Excluir anotação",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Excluir <strong>{draft.title || "esta anotação"}</strong>? Esta ação não pode ser desfeita.</p>,
      () => {
        ctx.setModal(null);
        baselineRef.current = JSON.stringify(draft);
        if (existing) {
          ctx.persist(addHistory(
            { ...ctx.data, notes: ctx.data.notes.filter((n) => n.id !== existing.id) },
            "note_deleted", `Anotação excluída: ${existing.title}`,
          ));
        }
        ctx.navigate("notes");
        ctx.toast("Anotação excluída.");
      },
      true,
    );
  };

  const addPage = () => {
    const newPage = { id: uid(), title: "Nova página", content: "", images: [] };
    setDraft((d) => ({ ...d, pages: [...d.pages, newPage] }));
    setPageId(newPage.id);
  };

  const renamePage = () => {
    ctx.setModal({
      title: "Renomear página",
      body: <PromptBody label="Nome da página" initial={page.title} inputId="promptInput" />,
      confirmLabel: "Salvar",
      onConfirm: () => {
        const input = document.getElementById("promptInput") as HTMLInputElement | null;
        updatePage({ title: input?.value.trim() || "Página" });
        ctx.setModal(null);
        ctx.toast("Página renomeada.");
      },
    });
  };

  const deletePage = () => {
    if (draft.pages.length <= 1) {
      ctx.toast("Uma anotação precisa de pelo menos uma página.");
      return;
    }
    ctx.confirmModal(
      "Excluir página",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Excluir a página <strong>{page.title}</strong>?</p>,
      () => {
        ctx.setModal(null);
        const remaining = draft.pages.filter((p) => p.id !== page.id);
        setDraft((d) => ({ ...d, pages: remaining }));
        setPageId(remaining[0]?.id ?? "");
      },
      true,
    );
  };

  const insertImage = () => {
    ctx.setModal({
      title: "Inserir Imagem",
      body: (
        <InsertImageBody
          ctx={ctx}
          onInsert={(image) => {
            updatePage({ images: [...page.images, image] });
            setImagesVisible(true);
            ctx.setModal(null);
            ctx.toast("Imagem adicionada à anotação.");
          }}
        />
      ),
      confirmLabel: "Fechar",
      onConfirm: null,
    });
  };

  // Reenviar uma imagem cujo link expirou: substitui no mesmo lugar.
  const replaceImage = (imageId: string) => {
    ctx.setModal({
      title: "Reenviar imagem",
      body: (
        <InsertImageBody
          ctx={ctx}
          onInsert={(image) => {
            updatePage({
              images: page.images.map((i) => (i.id === imageId ? { ...image, id: imageId } : i)),
            });
            setImagesVisible(true);
            ctx.setModal(null);
            ctx.toast("Imagem reenviada. Salve a anotação para guardar.");
          }}
        />
      ),
      confirmLabel: "Fechar",
      onConfirm: null,
    });
  };

  const imageSrc = (image: NoteItem["pages"][number]["images"][number]) =>
    (image.storagePath ? ctx.imageUrls[image.storagePath] : undefined)
    ?? (image.blobKey ? ctx.imageUrls[image.blobKey] : undefined)
    ?? (isSafeUrl(image.src) ? image.src : "");

  const openImage = (imageId: string) => {
    const image = page.images.find((i) => i.id === imageId);
    if (!image) return;
    ctx.setModal({
      title: image.name,
      body: (
        <ImageDetailBody image={image} src={imageSrc(image)}
          onReplace={() => replaceImage(image.id)} />
      ),
      confirmLabel: "Fechar",
      onConfirm: null,
    });
  };

  const subjectName = ctx.data.subjects.find((s) => s.id === draft.subjectId)?.name ?? "";

  return (
    <section className={`view view-fill${focusMode ? " note-editor-focus" : ""}`} id="view-note-editor">
      <div className="editor-topbar">
        <button className="btn btn-ghost" type="button" onClick={() => ctx.navigate("notes")}>
          <Icon name="back" /> Voltar
        </button>
        <input className="input editor-title-input" aria-label="Título da anotação" placeholder="Título da anotação"
          value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        <div className="editor-actions">
          <div className="tool-group" role="group" aria-label="Arquivo">
            <button className="btn btn-ghost btn-sm" type="button" aria-label="Exportar anotação em Markdown"
              onClick={() => {
                downloadTextFile(`${slugFileName(draft.title || "anotacao")}.md`, noteToMarkdown(draft, subjectName));
                ctx.toast("Anotação exportada em Markdown.");
              }}>
              <Icon name="download" /> Exportar .md
            </button>
            <button className="btn btn-ghost-danger btn-sm" type="button" onClick={deleteNote}>
              <Icon name="trash" /> Excluir anotação
            </button>
          </div>
          <span className="tool-separator" aria-hidden="true" />
          <button className="btn btn-primary" type="button" onClick={save}>
            <Icon name="check" /> Salvar
          </button>
        </div>
      </div>

      <div className="note-meta-bar">
        <button className="emoji-btn" type="button" title="Escolher ícone" aria-label="Escolher ícone da anotação"
          onClick={() => {
            ctx.setModal({
              title: "Escolher ícone",
              body: (
                <EmojiGrid selected={draft.emoji} onPick={(emoji) => {
                  setDraft((d) => ({ ...d, emoji }));
                  ctx.setModal(null);
                }} />
              ),
              confirmLabel: "Fechar",
              onConfirm: null,
            });
          }}>
          {draft.emoji}
        </button>
        <select className="select" aria-label="Matéria da anotação" value={draft.subjectId}
          onChange={(e) => setDraft((d) => ({ ...d, subjectId: e.target.value }))}>
          <option value="">Sem matéria</option>
          {ctx.data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      <div className="note-body">
        <aside className="pages-sidebar">
          <span className="pages-label">Páginas</span>
          <div className="pages-list">
            {draft.pages.map((p) => (
              <button key={p.id} className={`page-item${p.id === page.id ? " active" : ""}`} type="button"
                onClick={() => setPageId(p.id)}>
                <Icon name="file" /> {p.title}
              </button>
            ))}
          </div>
          <button className="btn btn-secondary btn-block" type="button" onClick={addPage}>
            <Icon name="file-plus" /> Nova página
          </button>
        </aside>

        <section className="page-editor">
          <div className="page-toolbar">
            <span className="page-title-label">{page.title}</span>
            <button className="btn btn-sm btn-secondary note-controls-toggle" type="button"
              aria-expanded={!focusMode} onClick={() => setFocusMode((f) => !f)}>
              ☷ <span>{focusMode ? "Opções" : "Fechar opções"}</span>
            </button>
            <div className="page-toolbar-actions">
              <div className="tool-group" role="group" aria-label="Página">
                <span className="tool-group-label">Página</span>
                <button className="btn btn-sm btn-ghost" type="button" onClick={renamePage}>
                  <Icon name="edit" /> Renomear página
                </button>
                <button className="btn btn-sm btn-ghost-danger" type="button" onClick={deletePage}>
                  <Icon name="trash" /> Excluir página
                </button>
              </div>
              <span className="tool-separator" aria-hidden="true" />
              <div className="tool-group" role="group" aria-label="Conteúdo">
                <span className="tool-group-label">Conteúdo</span>
                <button className="btn btn-sm btn-ghost" type="button" onClick={insertImage}>
                  <Icon name="upload" /> Inserir imagem
                </button>
                <button className="btn btn-sm btn-ghost" type="button" aria-pressed={imagesVisible}
                  onClick={() => setImagesVisible((v) => !v)}>
                  <span aria-hidden="true">◉</span> {imagesVisible ? "Ocultar imagens" : "Mostrar imagens"}
                </button>
                {looksLikeCode && (
                  <button className="btn btn-sm btn-ghost" type="button"
                    onClick={() => void copyText(page.content, ctx.toast, "Código copiado.")}>
                    <Icon name="copy" /> Copiar código
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className={`note-code-editor${looksLikeCode ? " has-code-highlight" : ""}`}>
            <pre id="noteCodeHighlight" ref={highlightRef} aria-hidden="true">
              {looksLikeCode
                ? tokenizeNoteCode(page.content).map((token, i) =>
                    token.className
                      ? <span key={i} className={token.className}>{token.text}</span>
                      : <span key={i}>{token.text}</span>)
                : page.content || " "}
            </pre>
            <textarea ref={textareaRef} className="note-textarea" aria-label="Conteúdo da página"
              spellCheck={false} placeholder="Escreva suas anotações aqui..."
              value={page.content}
              onChange={(e) => updatePage({ content: e.target.value })}
              onScroll={(e) => {
                if (highlightRef.current) {
                  highlightRef.current.scrollTop = e.currentTarget.scrollTop;
                  highlightRef.current.scrollLeft = e.currentTarget.scrollLeft;
                }
              }} />
          </div>

          {imagesVisible && (
            <section id="notePreview" className="note-preview" aria-label="Imagens da anotação">
              {page.images.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>Nenhuma imagem nesta página.</p>
              ) : (
                page.images.map((image) => (
                  <NoteImageCard key={image.id} image={image} src={imageSrc(image)}
                    onOpen={() => openImage(image.id)}
                    onRemove={() => updatePage({ images: page.images.filter((i) => i.id !== image.id) })}
                    onReplace={() => replaceImage(image.id)} />
                ))
              )}
            </section>
          )}
        </section>
      </div>
    </section>
  );
}

function PromptBody({ label, initial, inputId }: { label: string; initial: string; inputId: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={inputId}>{label}</label>
      <input className="input" id={inputId} value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  );
}

function EmojiGrid({ selected, onPick }: { selected: string; onPick: (emoji: string) => void }) {
  return (
    <div className="emoji-grid">
      {EMOJIS.map((emoji) => (
        <button key={emoji} type="button" className={`emoji-option${emoji === selected ? " selected" : ""}`}
          aria-label={`Ícone ${emoji}`} onClick={() => onPick(emoji)}>
          {emoji}
        </button>
      ))}
    </div>
  );
}

async function fileToBase64(file: File): Promise<string> {
  const { dataBase64 } = await sdkFileToBase64(file);
  return dataBase64;
}

function InsertImageBody({ ctx, onInsert }: {
  ctx: UiCtx;
  onInsert: (image: NoteItem["pages"][number]["images"][number]) => void;
}) {
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) { setError("Selecione um arquivo de imagem válido."); return; }
    // Correção 3: aviso de quota antes de enviar; imagem nunca vai pro JSON.
    if (file.size > 5 * 1024 * 1024) {
      setError(`Imagem muito grande (${(file.size / 1024 / 1024).toFixed(1)} MB). O limite é 5 MB para não estourar o armazenamento.`);
      return;
    }
    setBusy(true);
    setError(file.size > 2 * 1024 * 1024 ? "Imagem grande — enviando, pode demorar um pouco…" : "Enviando imagem...");
    try {
      const result = await api.uploadImage({
        name: file.name, mimeType: file.type, dataBase64: await fileToBase64(file),
      });
      onInsert({ id: uid(), name: file.name, src: "", blobKey: result.blobKey });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar a imagem.");
      setBusy(false);
    }
  };

  return (
    <div className="form-field">
      <label className="form-label">Inserir Imagem</label>
      <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
        <button className="btn btn-secondary" type="button" onClick={() => setMode("upload")}>Fazer Upload</button>
        <button className="btn btn-secondary" type="button" onClick={() => setMode("url")}>Inserir URL</button>
      </div>
      {mode === "upload" ? (
        <>
          <input className="input" type="file" accept="image/png,image/jpeg,image/gif,image/webp"
            aria-label="Arquivo de imagem" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          <p className="modal-hint">A imagem é guardada fora do documento (limite 5 MB) e a URL é renovada a cada abertura — não expira.</p>
        </>
      ) : (
        <>
          <input className="input" aria-label="URL da imagem" placeholder="https://exemplo.com/imagem.jpg"
            value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn btn-primary" type="button" style={{ marginTop: 10 }}
            onClick={() => {
              const normalized = normalizeUrl(url);
              if (!normalized) { setError("URL inválida: use um endereço http:// ou https:// de imagem."); return; }
              onInsert({ id: uid(), name: "Imagem da anotação", src: normalized, blobKey: null });
            }}>
            Inserir
          </button>
        </>
      )}
      {error && <p className="modal-hint" role="status">{error}</p>}
      <span hidden>{ctx.account ?? ""}</span>
    </div>
  );
}

/* ===== Matérias ===== */
function SubjectsView({ ctx }: { ctx: UiCtx }) {
  const openModal = (existing?: Subject) => {
    ctx.setModal({
      title: existing ? "Editar matéria" : "Nova matéria",
      body: <SubjectForm ctx={ctx} existing={existing} />,
      confirmLabel: "Fechar",
      onConfirm: null,
    });
  };
  const deleteSubject = (subject: Subject) => {
    ctx.confirmModal(
      "Excluir matéria",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Excluir a matéria <strong>{subject.name}</strong>?</p>,
      () => {
        ctx.setModal(null);
        ctx.persist(addHistory(
          { ...ctx.data, subjects: ctx.data.subjects.filter((s) => s.id !== subject.id) },
          "subject_deleted", `Matéria excluída: ${subject.name}`,
        ));
        ctx.toast("Matéria excluída.");
      },
      true,
    );
  };
  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Matérias" subtitle="Acompanhe o progresso das suas disciplinas"
        action={
          <button className="btn btn-primary" type="button" onClick={() => openModal()}>
            <Icon name="plus" /> Nova matéria
          </button>
        } />
      <div className="list">
        {ctx.data.subjects.length === 0 ? (
          <EmptyState icon="book" title="Nenhuma matéria" sub={'Clique em "Nova matéria" para começar.'} />
        ) : (
          ctx.data.subjects.map((s) => {
            const info = statusInfo(s.status);
            return (
              <div className="subject-item" key={s.id}>
                <span className="subject-emoji">{s.emoji || "📘"}</span>
                <div className="subject-main">
                  <div className="subject-name">{s.name}</div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${info.progress}%` }} />
                  </div>
                </div>
                <div className="subject-side">
                  <span className={`status-badge status-${s.status}`}>{info.label}</span>
                  <select className="select select-sm" aria-label={`Status de ${s.name}`} value={s.status}
                    onChange={(e) => {
                      const status = e.target.value as SubjectStatus;
                      ctx.persist(addHistory(
                        { ...ctx.data, subjects: ctx.data.subjects.map((x) => (x.id === s.id ? { ...x, status } : x)) },
                        status === "concluida" ? "subject_done" : "subject_updated",
                        `Matéria atualizada: ${s.name}`,
                      ));
                    }}>
                    {SUBJECT_STATUSES.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
                  </select>
                  <button className="btn-icon" type="button" title="Editar" aria-label={`Editar ${s.name}`} onClick={() => openModal(s)}>
                    <Icon name="edit" />
                  </button>
                  <button className="btn-icon" type="button" title="Excluir" aria-label={`Excluir ${s.name}`} onClick={() => deleteSubject(s)}>
                    <Icon name="trash" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function SubjectForm({ ctx, existing }: { ctx: UiCtx; existing?: Subject }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [status, setStatus] = useState<SubjectStatus>(existing?.status ?? "nao_iniciada");
  const [emoji, setEmoji] = useState(existing?.emoji ?? "📘");
  const [error, setError] = useState("");
  const save = () => {
    if (!name.trim()) { setError("Informe o nome da matéria."); return; }
    if (existing) {
      ctx.persist(addHistory(
        { ...ctx.data, subjects: ctx.data.subjects.map((s) => (s.id === existing.id ? { ...s, name: name.trim(), status, emoji } : s)) },
        "subject_updated", `Matéria atualizada: ${name.trim()}`,
      ));
      ctx.toast("Matéria atualizada.");
    } else {
      ctx.persist(addHistory(
        { ...ctx.data, subjects: [...ctx.data.subjects, { id: uid(), name: name.trim(), status, emoji }] },
        "subject_created", `Matéria criada: ${name.trim()}`,
      ));
      ctx.toast("Matéria adicionada.");
    }
    ctx.setModal(null);
  };
  return (
    <div>
      <div className="form-field">
        <label className="form-label" htmlFor="subjectNameInput">Nome da matéria</label>
        <input className="input" id="subjectNameInput" placeholder="Ex.: Estrutura de Dados"
          value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="subjectStatusInput">Status</label>
        <select className="select" id="subjectStatusInput" value={status}
          onChange={(e) => setStatus(e.target.value as SubjectStatus)}>
          {SUBJECT_STATUSES.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
        </select>
      </div>
      <div className="form-field">
        <label className="form-label">Escolha um emoji</label>
        <EmojiGrid selected={emoji} onPick={setEmoji} />
      </div>
      {error && <p className="modal-hint" role="alert">{error}</p>}
      <button className="btn btn-primary" type="button" style={{ width: "100%", justifyContent: "center" }} onClick={save}>
        {existing ? "Salvar" : "Adicionar"}
      </button>
    </div>
  );
}

/* ===== Materiais ===== */
function MaterialsView({ ctx }: { ctx: UiCtx }) {
  const tab = ctx.materialTab;
  const items = ctx.data.materials.filter((m) => m.type === tab);

  const openNew = () => {
    if (tab === "book") {
      ctx.setModal({
        title: "Novo livro",
        body: <BookForm ctx={ctx} />,
        confirmLabel: "Fechar",
        onConfirm: null,
      });
    } else {
      ctx.setModal({
        title: tab === "video" ? "Novo vídeo" : "Novo link/site",
        body: <MaterialForm ctx={ctx} type={tab} />,
        confirmLabel: "Fechar",
        onConfirm: null,
      });
    }
  };

  const openMaterial = (material: Material) => {
    if (material.type === "book") { ctx.navigate("book-reader", material.id); return; }
    if (material.type === "link") {
      if (isSafeUrl(material.url)) window.open(material.url, "_blank", "noopener,noreferrer");
      else ctx.toast("URL inválida neste material.");
      return;
    }
    ctx.setVideoMaterial(material);
  };

  const deleteMaterial = (material: Material) => {
    ctx.confirmModal(
      "Excluir material",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Excluir <strong>{material.title}</strong>?</p>,
      () => {
        ctx.setModal(null);
        ctx.persist(addHistory(
          { ...ctx.data, materials: ctx.data.materials.filter((m) => m.id !== material.id) },
          "material_deleted", `Material excluído: ${material.title}`,
        ));
        ctx.toast("Material excluído.");
      },
      true,
    );
  };

  const toggleCompleted = (material: Material) => {
    const completed = !material.completed;
    ctx.persist(addHistory(
      {
        ...ctx.data,
        materials: ctx.data.materials.map((m) =>
          m.id === material.id
            ? { ...m, completed, completedAt: completed ? nowISO() : null, updatedAt: nowISO() }
            : m),
      },
      completed ? "book_done" : "book_reopened",
      `${completed ? "Livro concluído" : "Livro reaberto"}: ${material.title}`,
    ));
    ctx.toast(completed ? "Livro marcado como concluído." : "Livro reaberto.");
  };

  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Materiais" subtitle="Links, sites e vídeos de estudo"
        action={
          <button className="btn btn-primary" type="button" onClick={openNew}>
            <Icon name="plus" /> Novo material
          </button>
        } />
      <div className="mat-tabs" role="tablist" aria-label="Tipos de material">
        {([
          { tab: "link" as MaterialType, label: "Links / Sites" },
          { tab: "video" as MaterialType, label: "Vídeos" },
          { tab: "book" as MaterialType, label: "Livros" },
        ]).map((t) => (
          <button key={t.tab} className={`mat-tab${tab === t.tab ? " active" : ""}`} type="button" role="tab"
            aria-selected={tab === t.tab} onClick={() => ctx.setMaterialTab(t.tab)}>
            {t.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={tab === "video" ? "code" : "book"}
          title={tab === "video" ? "Nenhum vídeo salvo" : tab === "book" ? "Nenhum livro salvo" : "Nenhum link salvo"}
          sub={'Clique em "Novo material" para adicionar.'}
        />
      ) : (
        <div className="material-grid">
          {items.map((m) => {
            if (m.type === "book") {
              const total = m.totalPages || 0;
              const current = m.currentPage || 1;
              const percent = m.completed ? 100 : total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
              const cover = (m.coverBlobKey ? ctx.imageUrls[m.coverBlobKey] : undefined)
                ?? (isSafeUrl(m.coverUrl) ? m.coverUrl : "")
                ?? "";
              const fallbackCover = cover || driveThumbnailUrl(m.url);
              return (
                <div className="material-card book-card" key={m.id} role="button" tabIndex={0}
                  aria-label={`Abrir livro ${m.title}`}
                  onClick={() => openMaterial(m)}
                  onKeyDown={(e) => { if (e.key === "Enter") openMaterial(m); }}>
                  <div className="material-actions">
                    <button className="btn-icon" type="button" title="Editar livro/capa" aria-label={`Editar ${m.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        ctx.setModal({
                          title: "Editar livro",
                          body: <BookForm ctx={ctx} existing={m} />,
                          confirmLabel: "Fechar",
                          onConfirm: null,
                        });
                      }}>
                      <Icon name="edit" />
                    </button>
                    <button className="btn-icon" type="button" title="Excluir" aria-label={`Excluir ${m.title}`}
                      onClick={(e) => { e.stopPropagation(); deleteMaterial(m); }}>
                      <Icon name="trash" />
                    </button>
                  </div>
                  {m.completed && <span className="book-completed-badge">✓ Concluído</span>}
                  <div className="book-cover">
                    {fallbackCover ? (
                      <img src={fallbackCover} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    ) : (
                      <div className="book-cover-placeholder">
                        <Icon name="book" /><span>{m.title}</span>
                      </div>
                    )}
                  </div>
                  <div className="book-body">
                    <div className="book-title">{m.title}</div>
                    {m.author && <div className="book-author">{m.author}</div>}
                    {m.category && <span className="book-category">{m.category}</span>}
                    <div className="book-progress-line">
                      {m.completed ? "Livro concluído" : total > 0 ? `Página ${current} / ${total}` : `Página ${current}`}
                    </div>
                    <div className="book-progress-track">
                      <div className="book-progress-fill" style={{ width: `${percent}%` }} />
                    </div>
                    <button className="btn btn-sm btn-secondary book-completion-toggle" type="button"
                      onClick={(e) => { e.stopPropagation(); toggleCompleted(m); }}>
                      {m.completed ? "Reabrir livro" : "Marcar como concluído"}
                    </button>
                  </div>
                </div>
              );
            }
            const ytId = m.type === "video" ? extractYoutubeId(m.url) : null;
            return (
              <div className="material-card" key={m.id} role="button" tabIndex={0}
                aria-label={`Abrir ${m.title}`}
                onClick={() => openMaterial(m)}
                onKeyDown={(e) => { if (e.key === "Enter") openMaterial(m); }}>
                <div className="material-actions">
                  <button className="btn-icon" type="button" title="Excluir" aria-label={`Excluir ${m.title}`}
                    onClick={(e) => { e.stopPropagation(); deleteMaterial(m); }}>
                    <Icon name="trash" />
                  </button>
                </div>
                <div className="material-thumb"
                  style={ytId ? { backgroundImage: `url(https://img.youtube.com/vi/${ytId}/hqdefault.jpg)` } : undefined}>
                  {m.type === "video"
                    ? <div className="material-play"><Icon name="chevron" /></div>
                    : <Icon name="code" />}
                </div>
                <div className="material-body">
                  <div className="material-title">{m.title}</div>
                  <div className="material-sub">{m.type === "video" ? "Vídeo" : "Link/Site"}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function MaterialForm({ ctx, type }: { ctx: UiCtx; type: "link" | "video" }) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const save = () => {
    const normalized = normalizeUrl(url);
    if (!title.trim() || !url.trim()) { setError("Preencha o título e a URL."); return; }
    if (!normalized) { setError("URL inválida: use um endereço http:// ou https://."); return; }
    const material: Material = {
      id: uid(), type, title: title.trim(), url: normalized,
      author: "", category: "", coverUrl: "", coverBlobKey: null,
      currentPage: 1, totalPages: 0, completed: false, completedAt: null,
      bookmarks: [], createdAt: nowISO(), updatedAt: nowISO(),
    };
    ctx.persist(addHistory(
      { ...ctx.data, materials: [material, ...ctx.data.materials] },
      "material_created", `${type === "video" ? "Vídeo" : "Link"} adicionado: ${title.trim()}`,
    ));
    ctx.setModal(null);
    ctx.toast(type === "video" ? "Vídeo adicionado." : "Link adicionado.");
  };
  return (
    <div>
      <div className="form-field">
        <label className="form-label" htmlFor="materialTitleInput">Título</label>
        <input className="input" id="materialTitleInput"
          placeholder={type === "video" ? "Ex.: Aula de programação" : "Ex.: Documentação oficial"}
          value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="materialUrlInput">URL</label>
        <input className="input" id="materialUrlInput" type="url" placeholder="https://..."
          value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      {error && <p className="modal-hint" role="alert">{error}</p>}
      <button className="btn btn-primary" type="button" style={{ width: "100%", justifyContent: "center" }} onClick={save}>
        Adicionar
      </button>
    </div>
  );
}

function BookForm({ ctx, existing }: { ctx: UiCtx; existing?: Material }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [url, setUrl] = useState(existing?.url ?? "");
  const [author, setAuthor] = useState(existing?.author ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [coverUrl, setCoverUrl] = useState(
    existing && isSafeUrl(existing.coverUrl) ? existing.coverUrl : "",
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    const normalized = normalizeUrl(url);
    if (!url.trim()) { setError("Informe o link do PDF."); return; }
    if (!normalized) { setError("URL inválida: use um endereço http:// ou https://."); return; }
    const finalTitle = title.trim() || guessTitleFromUrl(normalized);
    let coverBlobKey = existing?.coverBlobKey ?? null;
    let finalCoverUrl = coverUrl.trim() ? (normalizeUrl(coverUrl) ?? "") : (existing?.coverUrl ?? "");
    if (coverUrl.trim() && !normalizeUrl(coverUrl)) {
      setError("URL da capa inválida: use http:// ou https://.");
      return;
    }
    if (coverFile) {
      if (!coverFile.type.startsWith("image/")) {
        setError("Selecione um arquivo de imagem válido para a capa.");
        return;
      }
      if (coverFile.size > 5 * 1024 * 1024) {
        setError("Capa muito grande (limite 5 MB).");
        return;
      }
      setBusy(true);
      try {
        const result = await api.uploadImage({
          name: coverFile.name, mimeType: coverFile.type,
          dataBase64: await fileToBase64(coverFile),
        });
        coverBlobKey = result.blobKey;
        finalCoverUrl = "";
      } catch (e) {
        setError(e instanceof Error ? e.message : "Não foi possível enviar a capa.");
        setBusy(false);
        return;
      }
    } else if (coverUrl.trim()) {
      coverBlobKey = null;
    }
    if (existing) {
      ctx.persist(addHistory(
        {
          ...ctx.data,
          materials: ctx.data.materials.map((m) =>
            m.id === existing.id
              ? { ...m, title: finalTitle, url: normalized, author: author.trim(), category: category.trim(), coverUrl: finalCoverUrl, coverBlobKey, updatedAt: nowISO() }
              : m),
        },
        "material_created", `Livro atualizado: ${finalTitle}`,
      ));
      ctx.toast("Livro atualizado.");
    } else {
      const book: Material = {
        id: uid(), type: "book", title: finalTitle, url: normalized,
        author: author.trim(), category: category.trim(),
        coverUrl: finalCoverUrl, coverBlobKey,
        currentPage: 1, totalPages: 0, completed: false, completedAt: null,
        bookmarks: [], createdAt: nowISO(), updatedAt: nowISO(),
      };
      ctx.persist(addHistory(
        { ...ctx.data, materials: [book, ...ctx.data.materials] },
        "material_created", `Livro adicionado: ${finalTitle}`,
      ));
      ctx.toast("Livro adicionado.");
    }
    ctx.setMaterialTab("book");
    ctx.setModal(null);
  };

  return (
    <div>
      <div className="form-field">
        <label className="form-label" htmlFor="bookTitleInput">Título do livro</label>
        <input className="input" id="bookTitleInput" type="text"
          placeholder="Digite o título ou deixe vazio para sugerir pela URL"
          value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="bookUrlInput">Link do PDF</label>
        <input className="input" id="bookUrlInput" type="url" placeholder="https://..."
          value={url} onChange={(e) => setUrl(e.target.value)} />
        <p className="modal-hint">A capa será extraída do PDF quando possível. Se o servidor bloquear o acesso, escolha uma imagem abaixo.</p>
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="bookAuthorInput">Autor (opcional)</label>
        <input className="input" id="bookAuthorInput" type="text" placeholder="Nome do autor"
          value={author} onChange={(e) => setAuthor(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="bookCategoryInput">Categoria (opcional)</label>
        <input className="input" id="bookCategoryInput" type="text" placeholder="Ex.: Java"
          value={category} onChange={(e) => setCategory(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="bookCoverFileInput">Capa manual (opcional)</label>
        <input className="input" id="bookCoverFileInput" type="file" accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)} />
        <p className="modal-hint">A imagem é guardada fora do documento, com URL renovada a cada abertura.</p>
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="bookCoverUrlInput">Ou link da capa (opcional)</label>
        <input className="input" id="bookCoverUrlInput" type="url" placeholder="https://.../capa.jpg"
          value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} />
      </div>
      {error && <p className="modal-hint" role="alert">{error}</p>}
      <button className="btn btn-primary" type="button" disabled={busy}
        style={{ width: "100%", justifyContent: "center" }} onClick={() => void save()}>
        {busy ? "Enviando capa..." : existing ? "Salvar" : "Adicionar"}
      </button>
    </div>
  );
}

/* ===== Leitor de livro ===== */
function BookReaderView({ ctx, id }: { ctx: UiCtx; id: string | null }) {
  const book = ctx.data.materials.find((m) => m.id === id && m.type === "book");
  const [page, setPage] = useState(book?.currentPage ?? 1);
  const [pageInput, setPageInput] = useState(String(book?.currentPage ?? 1));
  const [zoom, setZoom] = useState(100);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [readerKey, setReaderKey] = useState(0);

  if (!book) {
    return (
      <section className="view">
        <EmptyState icon="book" title="Livro não encontrado" sub="Ele pode ter sido excluído." />
        <button className="btn btn-secondary" type="button" style={{ marginTop: 14 }}
          onClick={() => { ctx.setMaterialTab("book"); ctx.navigate("materials"); }}>
          Voltar para Livros
        </button>
      </section>
    );
  }

  const updateBook = (patch: Partial<Material>, history?: { type: string; message: string }) => {
    const next = {
      ...ctx.data,
      materials: ctx.data.materials.map((m) =>
        m.id === book.id ? { ...m, ...patch, updatedAt: nowISO() } : m),
    };
    ctx.persist(history ? addHistory(next, history.type, history.message) : next);
  };

  const goToPage = (target: number) => {
    const clamped = Math.max(1, Math.floor(target) || 1);
    setPage(clamped);
    setPageInput(String(clamped));
    setReaderKey((k) => k + 1);
    updateBook({ currentPage: clamped });
  };

  const drivePreview = drivePreviewUrl(book.url);
  const saveManualPage = () => {
    const target = Math.max(1, Math.floor(Number(pageInput)) || 1);
    setPage(target);
    setPageInput(String(target));
    updateBook({ currentPage: target });
    ctx.toast(`Progresso salvo na página ${target}.`);
  };

  const bookmarked = book.bookmarks.some((b) => b.page === page);
  const toggleBookmark = () => {
    if (bookmarked) {
      updateBook({ bookmarks: book.bookmarks.filter((b) => b.page !== page) });
      ctx.toast(`Marcador da página ${page} removido.`);
    } else {
      updateBook({
        bookmarks: [...book.bookmarks, { id: uid(), page, createdAt: nowISO() }]
          .sort((a, b) => a.page - b.page),
      });
      ctx.toast(`Página ${page} marcada.`);
    }
  };

  const toggleCompleted = () => {
    const completed = !book.completed;
    updateBook(
      { completed, completedAt: completed ? nowISO() : null },
      {
        type: completed ? "book_done" : "book_reopened",
        message: `${completed ? "Livro concluído" : "Livro reaberto"}: ${book.title}`,
      },
    );
    ctx.toast(completed ? "Livro marcado como concluído." : "Livro reaberto.");
  };

  return (
    <section id="view-book-reader" className={`view view-fill${drivePreview ? " drive-fallback" : ""}`}>
      <div className="editor-topbar reader-topbar">
        <button className="btn btn-ghost" type="button"
          onClick={() => { ctx.setMaterialTab("book"); ctx.navigate("materials"); }}>
          <Icon name="back" /> Livros
        </button>
        <span className="reader-title">{book.title}</span>
        <div className="editor-actions">
          <button className={`btn btn-secondary btn-sm${book.completed ? " book-completed-action" : ""}`}
            type="button" onClick={toggleCompleted}>
            {book.completed ? "✓ Livro concluído · Reabrir" : "Concluir livro"}
          </button>
          <button className="btn btn-secondary btn-sm" type="button" aria-expanded={showBookmarks}
            onClick={() => setShowBookmarks((s) => !s)}>
            <Icon name="note" /> Marcadores
          </button>
        </div>
      </div>

      <div className="reader-body">
        <div className="reader-canvas-wrap">
          {drivePreview ? (
            <iframe
              className="reader-drive-frame"
              src={drivePreview}
              title={`Leitor do livro ${book.title}`}
              allow="autoplay"
              allowFullScreen
            />
          ) : (
          <div className="reader-pdf" style={{ width: `${zoom}%`, maxWidth: zoom > 100 ? "none" : 900 }}>
            <PdfViewer
              key={readerKey}
              src={book.url}
              ariaLabel={`Leitor do livro ${book.title}`}
              initialPage={page}
              labels={{
                loading: "Carregando o PDF…",
                loadError: "Não foi possível carregar este PDF aqui (o servidor do arquivo pode bloquear a leitura). Use “Abrir PDF original” abaixo — seu progresso e marcadores continuam salvos.",
                pageError: "Não foi possível mostrar esta página.",
                previousPage: "Página anterior",
                nextPage: "Próxima página",
                pageIndicator: (p, total) => `Página ${p} de ${total}`,
                navigationAriaLabel: "Navegação de páginas do livro",
                pageAriaLabel: (p, total) => `Página ${p} de ${total} de ${book.title}`,
              }}
            />
          </div>
          )}
        </div>
        {showBookmarks && (
          <aside className="bookmarks-panel">
            <div className="pages-label">Marcadores</div>
            <div className="bookmarks-list">
              {book.bookmarks.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>Nenhum marcador ainda.</p>
              ) : (
                book.bookmarks.map((b) => (
                  <div className="bookmark-item" key={b.id}>
                    <button className="bm-goto" type="button" onClick={() => goToPage(b.page)}>
                      Página {b.page}
                    </button>
                    <button className="btn-icon" type="button" aria-label={`Excluir marcador da página ${b.page}`}
                      onClick={() => updateBook({ bookmarks: book.bookmarks.filter((x) => x.id !== b.id) })}>
                      <Icon name="trash" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      <div className="reader-controls">
        {drivePreview && (
          <div className="reader-fallback-hint">
            <span>Preview do Google Drive: role para ler aqui mesmo. Informe a página onde parou para salvar seu progresso e usar os marcadores.</span>
            <span className="reader-manual-page">
              <label htmlFor="readerManualPageInput">Página:</label>
              <input type="number" id="readerManualPageInput" className="input select-sm" min={1}
                value={pageInput} onChange={(e) => setPageInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") saveManualPage(); }} />
              <button className="btn btn-secondary btn-sm" type="button" onClick={saveManualPage}>Salvar página</button>
            </span>
          </div>
        )}
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => goToPage(page - 1)}>← Anterior</button>
        <div className="reader-page-input">
          <label htmlFor="readerPageInput">Página:</label>
          <input type="number" id="readerPageInput" className="input select-sm" min={1} style={{ width: 64 }}
            value={pageInput} onChange={(e) => setPageInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") goToPage(Number(pageInput)); }} />
          <span>/ <span>{book.totalPages > 0 ? book.totalPages : "-"}</span></span>
          <button className="btn btn-secondary btn-sm" type="button" onClick={() => goToPage(Number(pageInput))}>Ir</button>
        </div>
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => goToPage(page + 1)}>Próxima →</button>
        <span className="reader-divider" />
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => setZoom((z) => Math.max(50, z - 25))}>Zoom −</button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => setZoom(100)}>Ajustar largura</button>
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => setZoom((z) => Math.min(200, z + 25))}>Zoom +</button>
        <a className="btn btn-secondary btn-sm" href={book.url} target="_blank" rel="noopener noreferrer">
          Abrir PDF original
        </a>
        <button className={`btn btn-sm${bookmarked ? " bookmarked" : ""}`} id="readerBookmarkBtn" type="button"
          aria-pressed={bookmarked} onClick={toggleBookmark}>
          🔖 {bookmarked ? `Página ${page} marcada` : `Marcar página ${page}`}
        </button>
      </div>
    </section>
  );
}

/* ===== Metas ===== */
function GoalsView({ ctx }: { ctx: UiCtx }) {
  const openModal = (existing?: Goal) => {
    ctx.setModal({
      title: existing ? "Editar meta" : "Nova meta",
      body: <GoalForm ctx={ctx} existing={existing} />,
      confirmLabel: "Fechar",
      onConfirm: null,
    });
  };
  const toggleGoal = (goal: Goal) => {
    const done = goal.status === "ativo";
    ctx.persist(addHistory(
      {
        ...ctx.data,
        goals: ctx.data.goals.map((g) =>
          g.id === goal.id
            ? { ...g, status: done ? "concluida" as const : "ativo" as const, completedAt: done ? nowISO() : null }
            : g),
      },
      done ? "goal_done" : "goal_updated",
      done ? `Meta concluída: ${goal.title}` : `Meta reaberta: ${goal.title}`,
    ));
  };
  const deleteGoal = (goal: Goal) => {
    ctx.confirmModal(
      "Excluir meta",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>Excluir a meta <strong>{goal.title}</strong>?</p>,
      () => {
        ctx.setModal(null);
        ctx.persist(addHistory(
          { ...ctx.data, goals: ctx.data.goals.filter((g) => g.id !== goal.id) },
          "goal_deleted", `Meta excluída: ${goal.title}`,
        ));
        ctx.toast("Meta excluída.");
      },
      true,
    );
  };
  const renderGoal = (g: Goal) => {
    const checked = g.status === "concluida";
    return (
      <div className={`goal-item${checked ? " goal-checked" : ""}`} key={g.id}>
        <button className={`goal-check${checked ? " checked" : ""}`} type="button"
          title={checked ? "Reabrir" : "Concluir"} aria-label={`${checked ? "Reabrir" : "Concluir"} meta ${g.title}`}
          aria-pressed={checked} onClick={() => toggleGoal(g)}>
          <Icon name="check" />
        </button>
        <div className="goal-main">
          <div className="goal-title">{g.title}</div>
          {g.description && <div className="goal-desc">{g.description}</div>}
          <div className="goal-meta">
            <span>Criada em {formatDateTime(g.createdAt)}</span>
            {g.deadline && <span>Prazo: {g.deadline.split("-").reverse().join("/")}</span>}
            {g.completedAt && <span>Concluída em {formatDateTime(g.completedAt)}</span>}
          </div>
        </div>
        <div className="version-actions">
          <button className="btn-icon" type="button" title="Editar" aria-label={`Editar meta ${g.title}`} onClick={() => openModal(g)}>
            <Icon name="edit" />
          </button>
          <button className="btn-icon" type="button" title="Excluir" aria-label={`Excluir meta ${g.title}`} onClick={() => deleteGoal(g)}>
            <Icon name="trash" />
          </button>
        </div>
      </div>
    );
  };
  const active = ctx.data.goals.filter((g) => g.status === "ativo");
  const done = ctx.data.goals.filter((g) => g.status === "concluida");
  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Metas" subtitle="Defina objetivos e acompanhe suas conquistas"
        action={
          <button className="btn btn-primary" type="button" onClick={() => openModal()}>
            <Icon name="plus" /> Nova meta
          </button>
        } />
      <div className="list">
        {ctx.data.goals.length === 0 ? (
          <EmptyState icon="target" title="Nenhuma meta" sub={'Clique em "Nova meta" para começar.'} />
        ) : (
          <>
            {active.length > 0 && (
              <>
                <h2 className="panel-title" style={{ margin: "0 0 10px" }}>Em andamento</h2>
                {active.map(renderGoal)}
              </>
            )}
            {done.length > 0 && (
              <>
                {active.length > 0 && <div style={{ height: 18 }} />}
                <h2 className="panel-title" style={{ margin: "0 0 10px" }}>Concluídas</h2>
                {done.map(renderGoal)}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function GoalForm({ ctx, existing }: { ctx: UiCtx; existing?: Goal }) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [deadline, setDeadline] = useState(existing?.deadline ?? "");
  const [error, setError] = useState("");
  const save = () => {
    if (!title.trim()) { setError("Informe o título da meta."); return; }
    if (existing) {
      ctx.persist(addHistory(
        {
          ...ctx.data,
          goals: ctx.data.goals.map((g) =>
            g.id === existing.id ? { ...g, title: title.trim(), description: description.trim(), deadline } : g),
        },
        "goal_updated", `Meta atualizada: ${title.trim()}`,
      ));
      ctx.toast("Meta atualizada.");
    } else {
      ctx.persist(addHistory(
        {
          ...ctx.data,
          goals: [...ctx.data.goals, {
            id: uid(), title: title.trim(), description: description.trim(), deadline,
            status: "ativo" as const, createdAt: nowISO(), completedAt: null,
          }],
        },
        "goal_created", `Meta criada: ${title.trim()}`,
      ));
      ctx.toast("Meta criada.");
    }
    ctx.setModal(null);
  };
  return (
    <div>
      <div className="form-field">
        <label className="form-label" htmlFor="goalTitleInput">Título da meta</label>
        <input className="input" id="goalTitleInput" placeholder="Ex.: Estudar Collections em Java"
          value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="goalDescInput">Descrição</label>
        <textarea className="textarea" id="goalDescInput" rows={3} placeholder="Detalhes da meta"
          value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="goalDeadlineInput">Prazo (opcional)</label>
        <input className="input" id="goalDeadlineInput" type="date"
          value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </div>
      {error && <p className="modal-hint" role="alert">{error}</p>}
      <button className="btn btn-primary" type="button" style={{ width: "100%", justifyContent: "center" }} onClick={save}>
        {existing ? "Salvar" : "Criar"}
      </button>
    </div>
  );
}

/* ===== Histórico ===== */
function HistoryView({ ctx }: { ctx: UiCtx }) {
  const clearHistory = () => {
    ctx.confirmModal(
      "Limpar histórico",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>
        Tem certeza que deseja apagar todo o histórico? Um backup automático é criado antes,
        restaurável em Configurações.
      </p>,
      async () => {
        ctx.setModal(null);
        try {
          const { state } = await api.clearHistory({});
          ctx.applyServerState(state);
          ctx.toast("Histórico limpo.");
        } catch (error) {
          ctx.toast(error instanceof Error ? error.message : "Não foi possível limpar o histórico.");
        }
      },
      true,
    );
  };
  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Histórico" subtitle="Registro de todas as suas atividades"
        action={
          <button className="btn btn-danger" type="button" disabled={ctx.data.history.length === 0}
            onClick={clearHistory}>
            <Icon name="trash" /> Limpar histórico
          </button>
        } />
      <div className="list">
        {ctx.data.history.length === 0 ? (
          <EmptyState icon="clock" title="Nenhuma atividade" sub="Seu histórico aparecerá aqui." />
        ) : (
          ctx.data.history.map((h) => (
            <div className="history-item" key={h.id}>
              <span className="history-icon"><Icon name={historyIconName(h.type)} /></span>
              <div className="history-main">
                <div className="history-msg">{h.message}</div>
                <div className="history-date">{formatDateTime(h.createdAt)}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

/* ===== Configurações ===== */
function SettingsView({ ctx }: { ctx: UiCtx }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [corrupted, setCorrupted] = useState<{ name: string; raw: string } | null>(null);

  const setTheme = (theme: Theme) => {
    ctx.persist({ ...ctx.data, settings: { theme } });
  };

  const exportData = () => {
    downloadTextFile("devstudy-backup.json", JSON.stringify(ctx.data, null, 2), "application/json");
    ctx.toast("Backup exportado: devstudy-backup.json");
  };

  const importFile = async (file: File) => {
    const raw = await file.text();
    ctx.confirmModal(
      "Importar dados",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>
        Isso substituirá todos os dados atuais pelos dados do arquivo <strong>{file.name}</strong>.
        Um backup automático dos dados atuais é criado antes. Deseja continuar?
      </p>,
      async () => {
        ctx.setModal(null);
        try {
          const result = await api.importData({ raw });
          if (!result.ok || !result.state) {
            // Correção 2: arquivo corrompido é preservado, dados intactos.
            setCorrupted({ name: file.name, raw });
            ctx.toast(result.error ?? "Arquivo inválido.");
            return;
          }
          setCorrupted(null);
          ctx.applyServerState(result.state);
          ctx.navigate("home");
          ctx.toast("Dados importados com sucesso.");
        } catch (error) {
          setCorrupted({ name: file.name, raw });
          ctx.toast(error instanceof Error ? error.message : "Não foi possível importar.");
        }
      },
    );
  };

  const clearAll = () => {
    ctx.confirmModal(
      "Apagar todos os dados",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>
        Isso removerá permanentemente todos os seus códigos, anotações, matérias, metas e histórico.
        Um backup automático é criado antes, restaurável aqui em Configurações. Deseja continuar?
      </p>,
      async () => {
        ctx.setModal(null);
        try {
          const { state } = await api.clearAllData({});
          ctx.applyServerState(state);
          ctx.navigate("home");
          ctx.toast("Todos os dados foram apagados.");
        } catch (error) {
          ctx.toast(error instanceof Error ? error.message : "Não foi possível apagar os dados.");
        }
      },
      true,
    );
  };

  const restoreBackup = (id: number, label: string) => {
    ctx.confirmModal(
      "Restaurar backup",
      <p style={{ fontSize: 14, lineHeight: 1.6 }}>
        Restaurar “<strong>{label}</strong>”? Os dados atuais são guardados como novo backup automático antes.
      </p>,
      async () => {
        ctx.setModal(null);
        try {
          const { state } = await api.restoreBackup({ id });
          ctx.applyServerState(state);
          ctx.toast("Backup restaurado.");
        } catch (error) {
          ctx.toast(error instanceof Error ? error.message : "Não foi possível restaurar o backup.");
        }
      },
    );
  };

  return (
    <section className="view">
      <ViewHead ctx={ctx} title="Configurações" subtitle="Aparência e gerenciamento de dados" />

      <div className="settings-section">
        <h2 className="settings-title">Aparência</h2>
        <p className="settings-desc">Escolha o tema da aplicação.</p>
        <div className="theme-grid">
          {THEMES.map((t) => (
            <button key={t.value} type="button" data-theme={t.value}
              className={`theme-card${ctx.data.settings.theme === t.value ? " active" : ""}`}
              aria-pressed={ctx.data.settings.theme === t.value}
              onClick={() => setTheme(t.value)}>
              <span className="theme-swatches">
                {t.swatches.map((c) => <span key={c} className="theme-swatch" style={{ background: c }} />)}
              </span>
              <span className="theme-card-name">{t.label}</span>
              <span className="theme-card-desc" style={{ display: "block" }}>{t.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="settings-section">
        <h2 className="settings-title">Backup</h2>
        <p className="settings-desc">Exporte todos os seus dados para um arquivo JSON ou restaure um backup salvo.</p>
        <div className="settings-actions">
          <button className="btn btn-secondary" type="button" onClick={exportData}>
            <Icon name="download" /> Exportar dados
          </button>
          <button className="btn btn-secondary" type="button" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" /> Importar dados
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden
            aria-label="Arquivo de backup para importar"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void importFile(file);
            }} />
        </div>
        {corrupted && (
          <div className="preview-note" style={{ marginTop: 14 }} role="alert">
            <strong>Arquivo preservado:</strong> “{corrupted.name}” não pôde ser importado e seus dados
            atuais não foram alterados.{" "}
            <button className="btn btn-sm btn-secondary" type="button"
              onClick={() => downloadTextFile(corrupted.name, corrupted.raw, "application/json")}>
              Baixar o arquivo de volta
            </button>
          </div>
        )}
      </div>

      <div className="settings-section">
        <h2 className="settings-title">Backups automáticos</h2>
        <p className="settings-desc">
          Criados antes de importar, carregar da nuvem, limpar o histórico ou apagar tudo.
          Restaurar também guarda um backup dos dados atuais.
        </p>
        {ctx.backups.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>Nenhum backup automático ainda.</p>
        ) : (
          ctx.backups.map((b) => (
            <div className="backup-item" key={b.id}>
              <div className="backup-main">
                <div className="backup-label">{b.label}</div>
                <div className="backup-meta">
                  {formatDateTime(b.createdAt)} · {b.counts.codes} códigos, {b.counts.notes} anotações,{" "}
                  {b.counts.subjects} matérias, {b.counts.goals} metas, {b.counts.materials} materiais
                </div>
              </div>
              <button className="btn btn-sm btn-secondary" type="button" onClick={() => restoreBackup(b.id, b.label)}>
                <Icon name="restore" /> Restaurar
              </button>
              <button className="btn btn-sm btn-danger" type="button" aria-label={`Excluir backup ${b.label}`}
                onClick={async () => {
                  try {
                    const { state } = await api.deleteBackup({ id: b.id });
                    ctx.applyServerState(state);
                    ctx.toast("Backup excluído.");
                  } catch (error) {
                    ctx.toast(error instanceof Error ? error.message : "Não foi possível excluir o backup.");
                  }
                }}>
                <Icon name="trash" />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="settings-section danger-zone">
        <h2 className="settings-title">Zona de perigo</h2>
        <p className="settings-desc">Esta ação remove permanentemente todos os dados do DevStudy.</p>
        <button className="btn btn-danger" type="button" onClick={clearAll}>
          <Icon name="trash" /> Apagar todos os dados
        </button>
      </div>
    </section>
  );
}

/* ===== Assistente de IA =====
   Limite buscado ao abrir, timeout e erro visível (backend no Render). */
function AiAssistant({ ctx, route, aiLimit, setAiLimit }: {
  ctx: UiCtx;
  route: Route;
  aiLimit: { restantes: number; total: number } | null;
  setAiLimit: (limit: { restantes: number; total: number } | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hidden, setHidden] = useState(() => localStorage.getItem("devstudy_ai_fab_hidden") === "true");
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; text: string; loading?: boolean }[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [limitError, setLimitError] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);

  const openPanel = async () => {
    setOpen(true);
    setLimitError(false);
    try {
      setAiLimit(await api.aiLimit({}));
    } catch {
      setLimitError(true);
    }
  };

  useEffect(() => {
    if (messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [messages, open]);

  const context = useMemo(() => {
    const parts = [
      "Aplicação: DevStudy",
      "Objetivo: organização pessoal dos estudos de programação.",
      `Página atual: ${route.view}`,
    ];
    if (route.view === "code-detail" && route.id) {
      const code = ctx.data.codes.find((c) => c.id === route.id);
      if (code) parts.push(`Código atual: ${code.title}`, `Linguagem: ${code.language}`, `Conteúdo do código:\n${code.content.slice(0, 6000)}`);
    }
    if (route.view === "note-editor" && route.id) {
      const note = ctx.data.notes.find((n) => n.id === route.id);
      if (note) {
        parts.push(`Anotação atual: ${note.title}`);
        const first = note.pages[0];
        if (first) parts.push(`Página da anotação: ${first.title}`, `Conteúdo:\n${first.content.slice(0, 6000)}`);
      }
    }
    return parts.join("\n\n").slice(0, 11_000);
  }, [route, ctx.data]);

  const send = async () => {
    const pergunta = input.trim();
    if (!pergunta || loading) return;
    setInput("");
    setLoading(true);
    setMessages((m) => [
      ...m,
      { role: "user", text: pergunta },
      { role: "assistant", text: "Consultando a IA...", loading: true },
    ]);
    try {
      const result = await Promise.race([
        api.aiAsk({ pergunta, contexto: context }),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error("timeout")), 55_000)),
      ]);
      setAiLimit({ restantes: result.restantes, total: result.total });
      setMessages((m) => [
        ...m.filter((msg) => !msg.loading),
        { role: "assistant", text: result.resposta || "A IA não retornou uma resposta." },
      ]);
    } catch (error) {
      setMessages((m) => [
        ...m.filter((msg) => !msg.loading),
        {
          role: "assistant",
          text: error instanceof Error && error.message !== "timeout"
            ? error.message
            : "Não foi possível consultar a IA (tempo esgotado). Verifique sua conexão e tente novamente.",
        },
      ]);
      try { setAiLimit(await api.aiLimit({})); } catch { setLimitError(true); }
    } finally {
      setLoading(false);
    }
  };

  const limitText = limitError
    ? "Limite: indisponível no momento"
    : aiLimit === null
      ? "Limite: verificando..."
      : aiLimit.restantes === 0
        ? "Limite diário atingido"
        : `${aiLimit.restantes} de ${aiLimit.total} perguntas restantes`;
  const limitClass = aiLimit && aiLimit.restantes === 0
    ? " danger"
    : aiLimit && aiLimit.restantes / aiLimit.total <= 0.15
      ? " danger"
      : aiLimit && aiLimit.restantes / aiLimit.total <= 0.3
        ? " warning"
        : "";

  const robotIcon = (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="7" width="14" height="12" rx="4" />
      <path d="M9 12h.01M15 12h.01" />
      <path d="M9 16h6" />
      <path d="M12 7V4" />
      <path d="M10.5 4h3" />
    </svg>
  );

  return (
    <>
      {!hidden && !open && (
        <button className="ai-fab" type="button" aria-label="Abrir assistente de estudos" onClick={() => void openPanel()}>
          <span className="ai-fab-icon" style={{ display: "grid", placeItems: "center" }}>{robotIcon}</span>
        </button>
      )}
      {hidden && !open && (
        <button className="ai-restore" type="button"
          onClick={() => {
            setHidden(false);
            localStorage.setItem("devstudy_ai_fab_hidden", "false");
            void openPanel();
          }}>
          Abrir assistente
        </button>
      )}
      {open && (
        <aside className={`ai-panel${expanded ? " ai-expanded" : ""}`} aria-label="Assistente de estudos">
          <div className="ai-panel-head">
            <div className="ai-title-area">
              <div className="ai-avatar">{robotIcon}</div>
              <div className="ai-title-text">
                <strong>Assistente de estudos</strong>
                <span>Backend no Render</span>
              </div>
            </div>
            <div className={`ai-limit${limitClass}`}>
              <span className="ai-limit-dot" />
              <span>{limitText}</span>
            </div>
            <div className="ai-panel-actions">
              <button className="ai-action" type="button" aria-label="Ocultar ícone do assistente"
                title="Ocultar ícone do assistente"
                onClick={() => {
                  setOpen(false);
                  setHidden(true);
                  localStorage.setItem("devstudy_ai_fab_hidden", "true");
                }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12" /><path d="M18 6L6 18" /></svg>
              </button>
              <button className="ai-action" type="button" aria-label="Minimizar" title="Minimizar"
                onClick={() => setOpen(false)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
              </button>
              <button className="ai-action" type="button" aria-label={expanded ? "Reduzir" : "Expandir"}
                title={expanded ? "Reduzir" : "Expandir"} onClick={() => setExpanded((e) => !e)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M8 4H4v4" /><path d="M16 4h4v4" /><path d="M20 16v4h-4" /><path d="M4 16v4h4" />
                </svg>
              </button>
              <button className="ai-action" type="button" aria-label="Fechar" title="Fechar"
                onClick={() => setOpen(false)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12" /><path d="M18 6L6 18" /></svg>
              </button>
            </div>
          </div>

          <div className="ai-messages" ref={messagesRef}>
            {messages.length === 0 ? (
              <div className="ai-welcome">
                <div className="ai-welcome-icon">{robotIcon}</div>
                <strong>Como posso ajudar?</strong>
                <p>Pergunte sobre programação, código, exercícios ou sobre o conteúdo que você está estudando.</p>
              </div>
            ) : (
              messages.map((message, i) => (
                <div key={i}
                  className={`ai-message ${message.role === "user" ? "ai-message-user" : "ai-message-assistant"}${message.loading ? " ai-message-loading" : ""}`}>
                  {message.text}
                </div>
              ))
            )}
          </div>

          <form className="ai-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <div className="ai-input-wrap">
              <textarea maxLength={4000} required className="ai-input" rows={1} placeholder="Digite sua dúvida..." autoComplete="off"
                aria-label="Digite sua dúvida"
                value={input} onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }} />
              <button className="ai-send" type="submit" aria-label="Enviar mensagem" title="Enviar" disabled={loading}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13" /><path d="M13 6l6 6-6 6" /></svg>
              </button>
            </div>
            <div className="ai-hint">Enter para enviar · Shift + Enter para nova linha</div>
          </form>
        </aside>
      )}
    </>
  );
}
