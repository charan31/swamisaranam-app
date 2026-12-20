import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { loadConfig } from './common/config';
import { SafeErrorsFilter } from './common/errors.filter';

/** Shared by main.ts and the tests so both run the same rules. */
export function configureApp(app: INestApplication) {
  const cfg = loadConfig();
  app.use(helmet());
  app.setGlobalPrefix('v1');
  // Unknown fields are rejected, not ignored. That is what keeps a client from sending a role.
  // Field-level messages ("startsAt must be a valid ISO 8601 date string") are for developers, not devotees.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: () => new BadRequestException('Please check the details and try again.'),
    }),
  );
  app.useGlobalFilters(new SafeErrorsFilter());
  if (cfg.corsOrigins.length) app.enableCors({ origin: cfg.corsOrigins });
  return app;
}
