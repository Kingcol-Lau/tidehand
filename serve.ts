// A throwaway static file server for playing the game locally.
// It serves only the game/ folder on port 8080, refuses anything
// that resolves outside that folder, and needs no dependencies.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameFolder = join(fileURLToPath(new URL('.', import.meta.url)), 'game');

const contentTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function requestedFile(url) {
  const withoutQuery = decodeURIComponent((url || '/').split('?')[0]);
  const route = withoutQuery === '/' ? '/index.html' : withoutQuery;
  return join(gameFolder, route);
}

const server = createServer((request, response) => {
  const file = requestedFile(request.url);
  const servable =
    file.startsWith(gameFolder) && existsSync(file) && statSync(file).isFile();
  if (!servable) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  response.writeHead(200, {
    'Content-Type': contentTypes[extname(file)] || 'application/octet-stream',
  });
  response.end(readFileSync(file));
});

server.listen(8080, () => console.log('TIDEHAND at http://localhost:8080'));
