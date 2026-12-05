import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  Inject,
  Injectable,
  Logger,
  type NestMiddleware,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  NoHealthyInstanceError,
  RegistryUnavailableError,
  ServiceResolver,
} from '@app/consul';
import { GATEWAY_CONFIG, type GatewayConfig } from './gateway.config';
import { matchRoute } from './gateway.routes';
import { problem, sendProblem } from './problem';
import { createUpstreamAgent, forward } from './reverse-proxy';

type Req = IncomingMessage & { originalUrl?: string };

const REQUEST_ID = /^[\w.:-]{1,128}$/;

/**
 * Cœur de la passerelle : pour chaque requête dont le chemin figure dans la table de routage,
 * résout une instance saine du service dans Consul et lui transmet la requête.
 * Les autres chemins continuent vers Nest (sonde /health/live, sinon 404).
 */
@Injectable()
export class ProxyMiddleware implements NestMiddleware, OnModuleDestroy {
  private readonly logger = new Logger('Passerelle');
  private readonly agent = createUpstreamAgent();

  constructor(
    private readonly resolver: ServiceResolver,
    @Inject(GATEWAY_CONFIG) private readonly config: GatewayConfig,
  ) {}

  async use(
    req: Req,
    res: ServerResponse,
    next: (error?: unknown) => void,
  ): Promise<void> {
    const url = req.originalUrl ?? req.url ?? '/';
    const pathname = url.split('?', 1)[0];
    const route = matchRoute(pathname, this.config.routes);
    if (!route) return next();

    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && REQUEST_ID.test(incomingId)
        ? incomingId
        : randomUUID();
    const reply = (code: Parameters<typeof problem>[0], detail?: string) =>
      sendProblem(res, problem(code, requestId, pathname, detail), {
        'x-request-id': requestId,
      });

    let instance;
    try {
      instance = await this.resolver.resolve(route.service);
    } catch (error) {
      if (
        error instanceof NoHealthyInstanceError ||
        error instanceof RegistryUnavailableError
      ) {
        this.logger.warn(`[${requestId}] ${error.message}`);
        return reply('SERVICE_INDISPONIBLE');
      }
      this.logger.error(`[${requestId}] ${(error as Error).message}`);
      return reply('ERREUR_INTERNE');
    }

    const started = Date.now();
    res.on('finish', () => {
      this.logger.log(
        `[${requestId}] ${req.method} ${pathname} → ${route.service} (${instance.id}) ${res.statusCode} ${Date.now() - started} ms`,
      );
    });

    forward(req, res, {
      target: instance.url,
      path: url,
      requestId,
      timeoutMs: this.config.upstreamTimeoutMs,
      agent: this.agent,
      onFailure: (failure) => {
        if (failure.kind === 'timeout') {
          this.logger.warn(
            `[${requestId}] ${route.service} (${instance.id}) n'a pas répondu en ${this.config.upstreamTimeoutMs} ms`,
          );
          return reply('DELAI_DEPASSE');
        }
        this.logger.warn(
          `[${requestId}] ${route.service} (${instance.id}) : ${failure.error.message}`,
        );
        if (failure.kind === 'connect') {
          // L'instance est tombée sans que Consul l'ait encore vu : on relira le registre.
          this.resolver.invalidate(route.service);
          return reply('SERVICE_INDISPONIBLE');
        }
        return reply('ERREUR_PASSERELLE');
      },
    });
  }

  onModuleDestroy(): void {
    this.agent.destroy();
  }
}
