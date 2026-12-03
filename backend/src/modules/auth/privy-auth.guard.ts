import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ApiException } from '../../common/api-exception.js';
import type { AppRequest } from '../../common/request-context.js';
import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
} from './access-token-verifier.js';

const BEARER = /^Bearer\s+(\S+)$/i;

const unauthorized = (message: string) =>
  new ApiException('unauthorized', message, HttpStatus.UNAUTHORIZED);

/** Requires `Authorization: Bearer <privy access token>` and puts the Privy user id on the request. */
@Injectable()
export class PrivyAuthGuard implements CanActivate {
  constructor(
    @Inject(ACCESS_TOKEN_VERIFIER)
    private readonly verifier: AccessTokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AppRequest>();
    const header = req.header('authorization');
    const token = header ? BEARER.exec(header)?.[1] : undefined;
    if (!token) throw unauthorized('Missing bearer token');
    try {
      const { userId } = await this.verifier.verify(token);
      req.userId = userId;
      return true;
    } catch {
      throw unauthorized('Invalid or expired session, sign in again');
    }
  }
}
