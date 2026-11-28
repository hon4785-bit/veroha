import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { JsonLogger } from './json-logger';
import { RequestWithCorrelation } from './http-context';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<RequestWithCorrelation>();
    const response = http.getResponse<Response>();
    const statusCode = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    // Do not return exception messages: they may contain input, credentials or internals.
    const message = statusCode >= 500 ? 'Internal server error' : 'Request could not be processed';
    this.logger.requestError(request.correlationId, statusCode);
    response.status(statusCode).json({
      error: { statusCode, message, correlationId: request.correlationId },
    });
  }
}
