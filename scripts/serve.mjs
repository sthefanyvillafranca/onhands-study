import http from 'node:http';
import {
  readFile,
  realpath,
  stat
} from 'node:fs/promises';
import {
  fileURLToPath
} from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const port = Number(process.env.PORT || 4173);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

http.createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, {
      Allow: 'GET, HEAD'
    }).end();
    return;
  }
  try {
    const url = new URL(request.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.includes('\\')) throw new Error('Invalid path.');
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const allowed = relative === 'index.html' || relative === 'Onhands.html' || relative.startsWith('src/') ||
      relative.startsWith('assets/');
    if (!allowed || relative.split('/').some(part => part.startsWith('.'))) throw new Error('Invalid resource.');
    const file = await realpath(path.resolve(root, relative));
    const local = path.relative(root, file);
    if (local.startsWith('..') || path.isAbsolute(local) || !(await stat(file)).isFile() || !mime[path.extname(
        file)]) throw new Error('Invalid resource.');
    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Permissions-Policy': 'camera=(self), microphone=()',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    response.end(request.method === 'HEAD' ? undefined : await readFile(file));
  } catch {
    response.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8'
    }).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Onhands: http://127.0.0.1:${port}`));
