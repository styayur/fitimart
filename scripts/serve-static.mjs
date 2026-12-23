import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { join, extname, normalize } from "node:path";

const outDir = join(process.cwd(), "out");
if (!existsSync(outDir)) {
  console.error("out/ directory not found. Run 'npm run build' first.");
  process.exit(1);
}

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");
const port = Number(process.env.PORT) || 4173;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json",
};

function resolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (basePath && (decoded === basePath || decoded.startsWith(basePath + "/"))) {
    decoded = decoded.slice(basePath.length) || "/";
  }
  const safe = normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  let filePath = join(outDir, safe);
  if (!filePath.startsWith(outDir)) return null;
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, "index.html");
  }
  if (!existsSync(filePath) && extname(filePath) === "") {
    const htmlPath = filePath + ".html";
    if (existsSync(htmlPath)) filePath = htmlPath;
  }
  return existsSync(filePath) ? filePath : null;
}

const server = createServer((req, res) => {
  const urlPath = new URL(req.url, "http://localhost").pathname;
  const filePath = resolvePath(urlPath);
  if (!filePath) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<!DOCTYPE html><html lang=\"en\"><body><h1>404 — Not Found</h1><p>The requested file does not exist in the static export.</p></body></html>");
    return;
  }
  const ext = extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  const stat = statSync(filePath);
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": "no-cache",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(filePath).pipe(res);
});

server.listen(port, () => {
  const displayPath = basePath ? `http://localhost:${port}${basePath}/` : `http://localhost:${port}/`;
  console.log(`Fitimart static preview: ${displayPath}`);
  console.log(`Serving directory: ${outDir}`);
});