import { createApp } from './app';
import { testDatabaseConnection } from './config/database';
import { env } from './config/env';
import { ensureDemoHashesInitialized } from './database/seed';

async function bootstrap() {
  try {
    await testDatabaseConnection();
    await ensureDemoHashesInitialized(false);

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`PsiCore em execução em http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Falha ao conectar no MySQL ou iniciar o servidor:', err);
    process.exit(1);
  }
}

bootstrap();