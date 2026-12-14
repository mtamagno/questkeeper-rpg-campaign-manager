import { createServer, request } from 'node:http';
import { pipeline } from 'node:stream';

// The public service has no credentials, database or selectable upstream.
export function edge(host = 'desk.railway.internal', port = 4191) {
  return createServer((req, res) => {
    if (req.url === '/health') {
      res.end('ok');
      return;
    }
    if (req.method !== 'GET' || !/^\/[a-z][a-z0-9-]+(?:[/?]|$)/.test(req.url)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const source = request(
      {
        hostname: host,
        port,
        path: req.url,
        headers: { accept: req.headers.accept || '*/*' },
        timeout: 30000,
      },
      (response) => {
        for (const name of [
          'location',
          'content-type',
          'cache-control',
          'content-security-policy',
          'x-content-type-options',
          'referrer-policy',
        ]) {
          if (response.headers[name]) res.setHeader(name, response.headers[name]);
        }
        res.writeHead(response.statusCode);
        pipeline(response, res, () => {});
      },
    );
    source.on('timeout', () => source.destroy(Error('timeout')));
    source.on('error', () => {
      if (!res.headersSent) res.writeHead(503, { 'Cache-Control': 'no-store' });
      res.end();
    });
    res.on('close', () => source.destroy());
    source.end();
  });
}
