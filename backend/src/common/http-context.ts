import { randomUUID } from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { JsonLogger } from './json-logger';

export type RequestWithCorrelation = Request & { correlationId: string };

export function correlationMiddleware(logger: JsonLogger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const correlationId = randomUUID();
    (req as RequestWithCorrelation).correlationId = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);
    const started = process.hrtime.bigint();
    res.once('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
      logger.requestComplete(correlationId, res.statusCode, Math.round(durationMs));
    });
    next();
  };
}
