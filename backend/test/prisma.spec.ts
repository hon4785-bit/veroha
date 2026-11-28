import { ConfigService } from '@nestjs/config';
import { Environment } from '../src/config/environment';
import { PrismaService } from '../src/prisma/prisma.service';

it('disconnects Prisma on module shutdown without opening a connection', async () => {
  const config = new ConfigService<Environment, true>({
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    NODE_ENV: 'test',
    PORT: 3000,
  });
  const prisma = new PrismaService(config);
  const disconnect = jest.spyOn(prisma, '$disconnect').mockResolvedValue();
  await prisma.onModuleDestroy();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
