import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Express } from 'express';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { correlationMiddleware, RequestWithCorrelation } from './common/http-context';
import { JsonLogger } from './common/json-logger';

export function configureApp(
  app: INestApplication, logger: JsonLogger, cartOrigins: readonly string[] = [], enableGuestCart = false,
): void {
  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable('x-powered-by');
  app.use(correlationMiddleware(logger));
  // Only public catalog GETs and the explicitly configured guest-cart routes get CORS.
  app.use((req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    // Express routes are case-insensitive by default; the gate must match that behavior.
    if (/^\/v1\/cart(?:\/|$)/i.test(req.path)) {
      res.setHeader('Cache-Control', 'no-store');
      if (enableGuestCart !== true) {
        const correlationId = (req as RequestWithCorrelation).correlationId;
        logger.requestError(correlationId, 503);
        res.status(503).json({ error: { statusCode: 503, message: 'Internal server error', correlationId } });
        return;
      }
    }
    const root = /^\/v1\/cart\/?$/.test(req.path);
    const item = /^\/v1\/cart\/items\/[^/]+\/?$/.test(req.path);
    if (root || item) {
      res.vary('Origin');
      const origin = req.get('Origin');
      const allowedMethods = root ? ['GET', 'POST'] : ['PUT', 'DELETE'];
      if (req.method === 'OPTIONS' && req.get('Access-Control-Request-Method')) {
        res.vary('Access-Control-Request-Method');
        res.vary('Access-Control-Request-Headers');
        const method = req.get('Access-Control-Request-Method') ?? '';
        const headers = (req.get('Access-Control-Request-Headers') ?? '')
          .split(',').map((header) => header.trim().toLowerCase()).filter(Boolean);
        if (!origin || !cartOrigins.includes(origin) || !allowedMethods.includes(method) ||
            headers.some((header) => !['authorization', 'content-type'].includes(header))) {
          res.status(403).json({ error: {
            statusCode: 403, message: 'Request could not be processed',
            correlationId: (req as RequestWithCorrelation).correlationId,
          } });
          return;
        }
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', allowedMethods.join(', '));
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.status(204).end();
        return;
      }
      if (origin && cartOrigins.includes(origin) && allowedMethods.includes(req.method)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      }
    }
    if (req.method === 'GET' && /^\/v1\/products(?:\/[^/]+)?\/?$/.test(req.path)) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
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
