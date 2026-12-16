import { buildApp } from './app.js';

const PORT = Number.parseInt(process.env.PORT ?? '4000', 10) || 4000;
const HOST = process.env.HOST ?? '0.0.0.0';

async function main(): Promise<void> {
  const { app, service } = await buildApp({ logger: true });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down Beyblade X Arena API...');
    try {
      await app.close();
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'Error while closing Beyblade X Arena API');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: PORT, host: HOST });
  const health = service.getHealth();
  app.log.info(
    `Beyblade X Arena API listening on http://localhost:${PORT} (engine=${health.storageEngine}, journal=${health.sqliteJournalMode ?? 'n/a'}, eventSeq=${health.eventSeq})`,
  );
}

main().catch((err) => {
  console.error('Failed to start Beyblade X Arena API:', err);
  process.exit(1);
});
