import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Serves api/chat.ts during `npm run dev`; in production Vercel runs it. */
const devApi = (): Plugin => ({
  name: 'dev-api',
  configureServer(server) {
    server.middlewares.use('/api/chat', async (req, res) => {
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const { POST } = await server.ssrLoadModule('/api/chat.ts');
        const response: Response = req.method === 'POST'
          ? await POST(new Request('http://localhost/api/chat', {
              method: 'POST',
              headers: { authorization: req.headers.authorization ?? '' },
              body: Buffer.concat(chunks),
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
    // Public: the privacy notice shows who is responsible and how to write to them
    envPrefix: ['VITE_', 'CONTACT_EMAIL', 'CONTACT_NAME'],
    server: { port: 3000, host: 'localhost' },
    plugins: [react(), devApi()],
  };
});
