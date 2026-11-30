import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Express } from 'express';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { correlationMiddleware } from './common/http-context';
import { JsonLogger } from './common/json-logger';

export function configureApp(app: INestApplication, logger: JsonLogger): void {
  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable('x-powered-by');
  // These two endpoints expose only public catalog data, never credentials.
  // Do not enable CORS globally for future authenticated routes.
  app.use((req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    if (req.method === 'GET' && /^\/v1\/products(?:\/[^/]+)?\/?$/.test(req.path)) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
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
