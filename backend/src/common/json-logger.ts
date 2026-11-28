import { Injectable, LoggerService } from '@nestjs/common';

@Injectable()
export class JsonLogger implements LoggerService {
  private write(level: string, event: string, fields: Record<string, unknown> = {}): void {
    const line = JSON.stringify({ timestamp: new Date().toISOString(), level, event, ...fields });
    (level === 'error' ? process.stderr : process.stdout).write(`${line}\n`);
  }

  // Nest's free-form messages and stack traces can contain secrets; do not emit them.
  log(): void {}
  warn(): void {}
  debug(): void {}
  verbose(): void {}
  error(): void {
    this.write('error', 'framework_error');
  }

  requestComplete(correlationId: string, statusCode: number, durationMs: number): void {
    this.write('info', 'request_complete', { correlationId, statusCode, durationMs });
  }

  requestError(correlationId: string, statusCode: number): void {
    this.write(statusCode >= 500 ? 'error' : 'warn', 'request_error', { correlationId, statusCode });
  }

  started(port: number): void {
    this.write('info', 'server_started', { port });
  }
}
