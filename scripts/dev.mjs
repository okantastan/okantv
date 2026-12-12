// Geliştirme modu: Vite sunucusunu başlatır, hazır olunca Electron penceresini açar.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import electronPath from 'electron';

const server = await createServer();
await server.listen();
const url = server.resolvedUrls.local[0];
console.log('Vite hazır:', url);

const child = spawn(electronPath, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});
child.on('close', async () => {
  await server.close();
  process.exit(0);
});
