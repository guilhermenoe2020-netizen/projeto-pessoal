// Leitor de PDF do livro: renderiza a página com PDF.js (mesma
// experiência do espaço), com navegação e erro visível.
import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface Labels {
  loading: string;
  loadError: string;
  pageError: string;
  previousPage: string;
  nextPage: string;
  pageIndicator: (page: number, total: number) => string;
  navigationAriaLabel: string;
  pageAriaLabel: (page: number, total: number) => string;
}

export function PdfViewer({ src, ariaLabel, initialPage, labels }: {
  src: string;
  ariaLabel: string;
  initialPage: number;
  labels: Labels;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(initialPage);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    // Direto primeiro; se o servidor bloquear a leitura (CORS), tenta
    // pelo proxy do próprio site (/api/pdf-proxy no Vercel).
    const load = async () => {
      try {
        return await pdfjs.getDocument(src).promise;
      } catch (directError) {
        if (!/^https?:\/\//i.test(src)) throw directError;
        return pdfjs.getDocument(`/api/pdf-proxy?url=${encodeURIComponent(src)}`).promise;
      }
    };
    load()
      .then((loaded) => { if (!cancelled) { setDoc(loaded); setPage(Math.min(initialPage, loaded.numPages)); } })
      .catch(() => { if (!cancelled) setError(labels.loadError); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    let cancelled = false;
    doc.getPage(page).then(async (pdfPage) => {
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      const viewport = pdfPage.getViewport({ scale: 1.6 });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const context = canvas.getContext("2d");
      if (!context) return;
      await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;
    }).catch(() => { if (!cancelled) setError(labels.pageError); });
    return () => { cancelled = true; };
  }, [doc, page, labels.pageError]);

  if (error) return <p role="alert" style={{ padding: 16, lineHeight: 1.6 }}>{error}</p>;
  if (loading || !doc) return <p role="status" style={{ padding: 16 }}>{labels.loading}</p>;

  return (
    <div aria-label={ariaLabel}>
      <canvas ref={canvasRef} role="img" aria-label={labels.pageAriaLabel(page, doc.numPages)}
        style={{ width: "100%", height: "auto", display: "block" }} />
      <nav aria-label={labels.navigationAriaLabel}
        style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center", padding: 10 }}>
        <button className="btn btn-secondary btn-sm" type="button" disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}>{labels.previousPage}</button>
        <span>{labels.pageIndicator(page, doc.numPages)}</span>
        <button className="btn btn-secondary btn-sm" type="button" disabled={page >= doc.numPages}
          onClick={() => setPage((p) => Math.min(doc.numPages, p + 1))}>{labels.nextPage}</button>
      </nav>
    </div>
  );
}
