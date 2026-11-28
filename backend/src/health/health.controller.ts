import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  // Process liveness only: deliberately does not report dependency readiness.
  @Get()
  getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
