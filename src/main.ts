import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { resolveLogLevels } from './observability/log-level';
import { StructuredLogger } from './observability/structured-logger';

async function bootstrap() {
  const levels = resolveLogLevels(process.env.LOG_LEVEL, process.env.NODE_ENV);
  const logger = new StructuredLogger(levels);

  const app = await NestFactory.create(AppModule, { logger });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);

  logger.log(
    `HTTP listening on :${port} (LOG_LEVEL efetivo=${levels.join(',')})`,
    'Bootstrap',
  );
}

void bootstrap();
