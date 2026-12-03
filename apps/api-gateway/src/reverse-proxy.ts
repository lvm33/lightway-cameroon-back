import {
  Agent,
  type IncomingHttpHeaders,
  type IncomingMessage,
  request,
  type ServerResponse,
} from 'node:http';

/** En-têtes propres à une connexion, jamais retransmis (RFC 9110 §7.6.1). */
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

export function stripHopByHop(
  headers: IncomingHttpHeaders,
): IncomingHttpHeaders {
  const listed = new Set(
    String(headers.connection ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
  const out: IncomingHttpHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined && !HOP_BY_HOP.has(name) && !listed.has(name))
      out[name] = value;
  }
  return out;
}

export type ProxyFailure =
  | { kind: 'timeout' }
  | { kind: 'connect'; error: Error }
  | { kind: 'upstream'; error: Error };

export interface ForwardOptions {
  /** URL de base de l'instance cible, par exemple http://identite-service:3001. */
  target: string;
  /** Chemin et requête à transmettre (inchangés). */
  path: string;
  requestId: string;
  timeoutMs: number;
  agent: Agent;
  onFailure: (failure: ProxyFailure) => void;
}

export function createUpstreamAgent(): Agent {
  return new Agent({ keepAlive: true, maxSockets: 256 });
}

/**
 * Transmet la requête à l'instance cible en flux continu (corps de requête et de réponse
 * non mis en mémoire), en ajoutant les en-têtes X-Forwarded-* et X-Request-Id.
 */
export function forward(
  req: IncomingMessage,
  res: ServerResponse,
  options: ForwardOptions,
): void {
  const target = new URL(options.target);
  const headers = stripHopByHop(req.headers);
  const clientIp = req.socket.remoteAddress ?? '';
  const priorFor = req.headers['x-forwarded-for'];
  headers['x-forwarded-for'] = priorFor
    ? `${String(priorFor)}, ${clientIp}`
    : clientIp;
  headers['x-forwarded-proto'] ??= 'encrypted' in req.socket ? 'https' : 'http';
  if (req.headers.host) headers['x-forwarded-host'] ??= req.headers.host;
  headers['x-request-id'] = options.requestId;
  headers.host = target.host;

  let settled = false;
  const fail = (failure: ProxyFailure) => {
    if (settled) return;
    settled = true;
    options.onFailure(failure);
  };

  const upstream = request({
    protocol: target.protocol,
    hostname: target.hostname.replace(/^\[|\]$/g, ''),
    port: target.port,
    method: req.method,
    path: options.path,
    headers,
    agent: options.agent,
  });

  upstream.setTimeout(options.timeoutMs, () => {
    fail({ kind: 'timeout' });
    upstream.destroy();
  });

  upstream.on('response', (proxyRes) => {
    settled = true;
    const responseHeaders = stripHopByHop(proxyRes.headers);
    responseHeaders['x-request-id'] = options.requestId;
    res.writeHead(
      proxyRes.statusCode ?? 502,
      proxyRes.statusMessage,
      responseHeaders,
    );
    proxyRes.pipe(res);
    proxyRes.on('error', () => res.destroy());
  });

  upstream.on('error', (error: NodeJS.ErrnoException) => {
    const beforeResponse = !res.headersSent;
    if (!beforeResponse) {
      res.destroy(error);
      return;
    }
    const connect = [
      'ECONNREFUSED',
      'EHOSTUNREACH',
      'ENOTFOUND',
      'EAI_AGAIN',
      'ECONNRESET',
    ].includes(error.code ?? '');
    fail(
      connect && upstream.reusedSocket !== true
        ? { kind: 'connect', error }
        : { kind: 'upstream', error },
    );
  });

  // Client parti avant la fin : inutile de laisser travailler le service.
  res.on('close', () => {
    if (!res.writableFinished) upstream.destroy();
  });

  req.pipe(upstream);
}
