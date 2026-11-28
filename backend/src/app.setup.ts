import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Express } from 'express';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { correlationMiddleware } from './common/http-context';
import { JsonLogger } from './common/json-logger';

export function configureApp(app: INestApplication, logger: JsonLogger): void {
  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable('x-powered-by');
  app.use(correlationMiddleware(logger));
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    validationError: { target: false, value: false },
  }));
  app.useGlobalFilters(new HttpExceptionFilter(logger));
  app.enableShutdownHooks();
}
