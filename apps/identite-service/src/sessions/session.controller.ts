import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { Public } from '../security/auth.decorators';
import { SessionService, SessionTokens } from './session.service';
import { LogoutSessionDto, RefreshSessionDto } from './session.dto';
import { SessionExpiredException } from '../common/errors/problem-exception';

const refreshCookie = 'refresh_token';
const refreshCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict' as const,
  path: '/api/v1/auth',
  maxAge: 30 * 24 * 60 * 60 * 1000,
};
const clearRefreshCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict' as const,
  path: '/api/v1/auth',
};

@Public()
@Controller('api/v1/auth')
export class SessionController {
  constructor(private readonly sessions: SessionService) {}

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body() body: RefreshSessionDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Omit<SessionTokens, 'refreshToken'> | SessionTokens> {
    const cookieToken = this.readCookie(request, refreshCookie);
    const fromCookie =
      body?.refreshToken === undefined && cookieToken !== undefined;
    const rawToken = body?.refreshToken ?? cookieToken;
    if (!rawToken) {
      throw new SessionExpiredException();
    }

    const tokens = await this.sessions.rafraichir(rawToken, request.ip ?? '');
    if (fromCookie) {
      response.cookie(refreshCookie, tokens.refreshToken, refreshCookieOptions);
      const { refreshToken: _refreshToken, ...webResponse } = tokens;
      return webResponse;
    }
    return tokens;
  }

  @Post('logout')
  @HttpCode(204)
  @SkipThrottle()
  async logout(
    @Body() body: LogoutSessionDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const cookieToken = this.readCookie(request, refreshCookie);
    const fromCookie =
      body?.refreshToken === undefined && cookieToken !== undefined;
    const rawToken = body?.refreshToken ?? cookieToken;
    await this.sessions.deconnecter(
      rawToken,
      body?.partout === true,
      typeof request.headers['user-agent'] === 'string'
        ? request.headers['user-agent']
        : 'unknown',
      request.ip ?? '',
    );
    if (fromCookie) {
      response.clearCookie(refreshCookie, clearRefreshCookieOptions);
    }
  }

  private readCookie(request: Request, name: string): string | undefined {
    const header = request.headers.cookie;
    if (!header) {
      return undefined;
    }

    for (const part of header.split(';')) {
      const separator = part.indexOf('=');
      if (separator < 0 || part.slice(0, separator).trim() !== name) {
        continue;
      }
      return part.slice(separator + 1).trim();
    }
    return undefined;
  }
}
