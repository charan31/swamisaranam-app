import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { loadConfig } from './common/config';

/** Shared by main.ts and the tests so both run the same rules. */
export function configureApp(app: INestApplication) {
  const cfg = loadConfig();
  app.use(helmet());
  app.setGlobalPrefix('v1');
  // Unknown fields are rejected, not ignored. That is what keeps a client from sending a role.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  if (cfg.corsOrigins.length) app.enableCors({ origin: cfg.corsOrigins });
  return app;
}
