import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { CustomerAuthService, CustomerIdentity } from './customer-auth.service';

export interface CustomerRequest extends Request { customer?: CustomerIdentity }

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly auth: CustomerAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CustomerRequest>();
    // Node may discard duplicate Authorization headers; reject them explicitly.
    const count = request.rawHeaders.filter((_, index) =>
      index % 2 === 0 && request.rawHeaders[index].toLowerCase() === 'authorization').length;
    if (count > 1) throw new UnauthorizedException();
    request.customer = await this.auth.authenticate(request.headers.authorization);
    return true;
  }
}
