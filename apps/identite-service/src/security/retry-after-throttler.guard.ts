import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import { Response } from 'express';
import { TooManyAttemptsException } from '../common/errors/problem-exception';

@Injectable()
export class RetryAfterThrottlerGuard extends ThrottlerGuard {
  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(throttlerLimitDetail.ttl / 1000),
    );
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', retryAfterSeconds);
    throw new TooManyAttemptsException(retryAfterSeconds);
  }
}
