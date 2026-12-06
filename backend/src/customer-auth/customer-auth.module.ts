import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CUSTOMER_VERIFIER, createCustomerVerifier, CustomerAuthService } from './customer-auth.service';
import { CustomerAuthGuard } from './customer-auth.guard';

@Module({
  providers: [
    {
      provide: CUSTOMER_VERIFIER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const userPoolId = config.get<string>('COGNITO_USER_POOL_ID');
        const clientId = config.get<string>('COGNITO_CLIENT_ID');
        if (!userPoolId && !clientId) return null;
        // Environment validation rejects incomplete or invalid configuration.
        if (!userPoolId || !clientId) throw new Error('Invalid Cognito customer authentication configuration');
        return createCustomerVerifier(userPoolId, clientId);
      },
    },
    CustomerAuthService,
    CustomerAuthGuard,
  ],
  exports: [CustomerAuthService, CustomerAuthGuard],
})
export class CustomerAuthModule {}
