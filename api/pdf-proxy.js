// Proxy de PDF: busca o arquivo no servidor para o PDF.js ler PDFs
// de servidores que bloqueiam a leitura direta no navegador (CORS).
// Só https público, só PDF, com Range repassado para leitura parcial.

function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
  }
  return host.includes(":"); // literais IPv6 ficam de fora
}

export default async function handler(req, res) {
  let target;
  try {
    target = new URL(String(req.query?.url ?? ""));
  } catch {
    return res.status(400).json({ error: "URL inválida." });
  }
  if (target.protocol !== "https:" || isBlockedHost(target.hostname)) {
    return res.status(400).json({ error: "URL não permitida." });
  }

  let upstream;
  try {
    upstream = await fetch(target, {
      redirect: "follow",
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; DevStudy PDF reader)",
        ...(req.headers.range ? { range: req.headers.range } : {}),
      },
    });
  } catch {
    return res.status(502).json({ error: "Não foi possível buscar o PDF." });
  }
  if (!upstream.ok && upstream.status !== 206) {
    return res.status(502).json({ error: "O servidor do arquivo recusou a leitura." });
  }
  const type = upstream.headers.get("content-type") ?? "";
  if (/text\/html/i.test(type)) {
    return res.status(502).json({ error: "O link não aponta direto para um PDF." });
  }
  const length = Number(upstream.headers.get("content-length") ?? 0);
  if (length > 100 * 1024 * 1024) {
    return res.status(413).json({ error: "PDF grande demais para ler aqui." });
  }

  res.status(upstream.status);
  res.setHeader("content-type", "application/pdf");
  res.setHeader("cache-control", "private, no-store");
  for (const header of ["content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(header);
    if (value) res.setHeader(header, value);
  }
  if (!upstream.body) return res.end();
  const reader = upstream.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
  } catch {
    // conexão cortada no meio: encerra com o que já foi enviado
  }
  return res.end();
}
