// A pocket-sized static server for flying Aurora Courier locally.
//
//   node serve.ts            # http://localhost:8080/game/index.html
//   PORT=9000 node serve.ts  # same, on a port of your choosing
//
// It serves this repository's root folder, so the game page lives at
// /game/index.html and its scripts and styles resolve exactly as they
// would when the folder is handed in. Standard library only; the game
// itself also runs straight off disk if you prefer opening the file.

import { createServer, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;

// Just the handful of types this repo actually contains; anything
// else goes out as an opaque download rather than a guessed type.
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function sendText(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(body);
}

// Turn a request path into a file inside ROOT, or null when the path
// tries to wander outside it (../ games, encoded or otherwise).
function fileFor(urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const target = resolve(join(ROOT, `.${decoded}`));
  return target === ROOT || target.startsWith(ROOT + sep) ? target : null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // The front door goes straight to the game; nobody lands here
  // looking for a directory listing.
  const wanted = url.pathname === '/' ? '/game/index.html' : url.pathname;

  const file = fileFor(wanted);
  if (file === null) {
    sendText(res, 403, 'That path leaves the repository, so it stays unserved.\n');
    return;
  }

  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const bytes = await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': bytes.byteLength,
      // Local play should always see the latest edit, never a cache.
      'cache-control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    sendText(res, 404, `Nothing here at ${wanted} — try /game/index.html instead.\n`);
  }
});

server.listen(PORT, () => {
  console.log(`Aurora Courier is on the runway: http://localhost:${PORT}/game/index.html`);
});
