import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { HealthController } from './health/health.controller';
import { CatalogModule } from './catalog/catalog.module';
import { CartModule } from './cart/cart.module';
import { CustomerAuthModule } from './customer-auth/customer-auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    CatalogModule,
    CartModule,
    CustomerAuthModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
