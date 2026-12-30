import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Serves the functions in api/ during `npm run dev`; in production Vercel runs them. */
const devApi = (): Plugin => ({
  name: 'dev-api',
  configureServer(server) {
    server.middlewares.use('/api', async (req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const name = url.pathname.match(/^\/(chat|bible)$/)?.[1];
      if (!name) return next();
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const method = req.method ?? 'GET';
        const handler = (await server.ssrLoadModule(`/api/${name}.ts`))[method];
        const response: Response = handler
          ? await handler(new Request(`http://localhost/api/${name}${url.search}`, {
              method,
              headers: { authorization: req.headers.authorization ?? '' },
              ...(method === 'GET' ? {} : { body: Buffer.concat(chunks) }),
            }))
          : new Response(null, { status: 405 });
        res.writeHead(response.status, Object.fromEntries(response.headers));
        const reader = response.body?.getReader();
        for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) res.write(part.value);
      } catch (error) {
        console.error(error);
        if (!res.headersSent) res.statusCode = 500;
      }
      res.end();
    });
  },
});

export default defineConfig(({ command, mode }) => {
  // Server-only settings reach the dev endpoint through process.env, never the browser bundle
  if (command === 'serve') Object.assign(process.env, { ...loadEnv(mode, process.cwd(), ''), ...process.env });
  return {
    server: { port: 3000, host: 'localhost' },
    plugins: [react(), devApi()],
  };
});
