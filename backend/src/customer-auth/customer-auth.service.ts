import { Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import {
  JwkInvalidKtyError, JwkInvalidUseError,
  JwtInvalidClaimError, JwtInvalidSignatureAlgorithmError, JwtInvalidSignatureError,
  JwtParseError, JwtWithoutValidKidError, KidNotFoundInJwksError, ParameterValidationError,
  WaitPeriodNotYetEndedJwkError,
} from 'aws-jwt-verify/error';

export const CUSTOMER_VERIFIER = Symbol('CUSTOMER_VERIFIER');

export function createCustomerVerifier(userPoolId: string, clientId: string) {
  const issuer = CognitoJwtVerifier.parseUserPoolId(userPoolId).issuer;
  return CognitoJwtVerifier.create({
    userPoolId, clientId, tokenUse: 'access',
    customJwtCheck: ({ header, payload }) => {
      // Cognito uses RS256; the library accepts other algorithms and makes exp optional.
      if (header.alg !== 'RS256' || payload.iss !== issuer ||
          typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) ||
          payload.exp <= Date.now() / 1000 ||
          typeof payload.sub !== 'string' || !payload.sub.trim()) {
        throw new UnauthorizedException();
      }
    },
  });
}

export type CustomerVerifier = ReturnType<typeof createCustomerVerifier>;
export interface CustomerIdentity { issuer: string; subject: string }

@Injectable()
export class CustomerAuthService {
  constructor(@Inject(CUSTOMER_VERIFIER) private readonly verifier: CustomerVerifier | null) {}

  async authenticate(header: string | undefined): Promise<CustomerIdentity> {
    if (!this.verifier) throw new ServiceUnavailableException();
    // Bound header size and reject padding, whitespace, comma-joined or malformed tokens.
    const match = header && header.length <= 8192
      ? /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)(?![\s\S])/i.exec(header)
      : null;
    if (!match) throw new UnauthorizedException();
    try {
      const payload = await this.verifier.verify(match[1]);
      // The custom check requires these fields after signature verification.
      return { issuer: payload.iss as string, subject: payload.sub as string };
    } catch (error) {
      if (error instanceof UnauthorizedException || error instanceof JwtParseError ||
          error instanceof JwtInvalidClaimError ||
          error instanceof JwtInvalidSignatureError || error instanceof JwtInvalidSignatureAlgorithmError ||
          error instanceof ParameterValidationError ||
          error instanceof JwtWithoutValidKidError || error instanceof KidNotFoundInJwksError ||
          error instanceof WaitPeriodNotYetEndedJwkError || error instanceof JwkInvalidKtyError ||
          error instanceof JwkInvalidUseError) {
        throw new UnauthorizedException();
      }
      // Includes JWKS fetch/validation failures; never include underlying details.
      throw new ServiceUnavailableException();
    }
  }
}
