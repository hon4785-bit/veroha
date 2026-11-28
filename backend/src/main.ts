import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { JsonLogger } from './common/json-logger';
import { Environment } from './config/environment';

async function bootstrap(): Promise<void> {
  const logger = new JsonLogger();
  const app = await NestFactory.create(AppModule, { logger, abortOnError: false });
  app.enableShutdownHooks();
  configureApp(app, logger);
  const port = app.get(ConfigService<Environment, true>).get('PORT', { infer: true });
  await app.listen(port, '0.0.0.0');
  logger.started(port);
}

bootstrap().catch(() => {
  // Startup errors can contain environment variables or connection details.
  process.stderr.write('{"level":"error","event":"startup_failed"}\n');
  process.exitCode = 1;
});
