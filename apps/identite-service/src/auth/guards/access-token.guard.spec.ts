import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AccessTokenGuard } from './access-token.guard';
import { SessionService } from '../application/session.service';
import { TokenService } from '../application/token.service';

describe('AccessTokenGuard', () => {
  const claims = {
    sub: '00000000-0000-4000-8000-000000000001',
    role: 'CONDUCTEUR' as const,
    sid: '00000000-0000-4000-8000-000000000002',
    iss: 'lightway-identite' as const,
    aud: 'lightway-api' as const,
    iat: 1,
    exp: 9999999999,
    jti: '00000000-0000-4000-8000-000000000003',
  };
  const tokens = { verifierJetonAcces: jest.fn() };
  const sessions = { sessionEtJetonActifs: jest.fn() };

  function creerContexte(authorization?: string) {
    const request = { headers: { authorization } };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    return { context, request };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    tokens.verifierJetonAcces.mockReturnValue(claims);
    sessions.sessionEtJetonActifs.mockResolvedValue(true);
  });

  it('vérifie la famille et le jti avant d’attacher les claims à la requête', async () => {
    const guard = new AccessTokenGuard(
      tokens as unknown as TokenService,
      sessions as unknown as SessionService,
    );
    const { context, request } = creerContexte('Bearer jeton.valide');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(sessions.sessionEtJetonActifs).toHaveBeenCalledWith(
      claims.sub,
      claims.sid,
      claims.jti,
    );
    expect(request).toHaveProperty('user', claims);
  });

  it('refuse un jeton dont la session est révoquée', async () => {
    sessions.sessionEtJetonActifs.mockResolvedValue(false);
    const guard = new AccessTokenGuard(
      tokens as unknown as TokenService,
      sessions as unknown as SessionService,
    );
    const { context } = creerContexte('Bearer jeton.valide');

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuse une requête sans jeton Bearer', async () => {
    const guard = new AccessTokenGuard(
      tokens as unknown as TokenService,
      sessions as unknown as SessionService,
    );
    const { context } = creerContexte();

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(tokens.verifierJetonAcces).not.toHaveBeenCalled();
  });
});
