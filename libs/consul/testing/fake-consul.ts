import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CheckStatus } from '../src/consul.client';

export interface FakeInstance {
  id: string;
  service: string;
  address: string;
  port: number;
  status: CheckStatus;
  tags?: string[];
}

/**
 * Agent Consul simulé pour les tests : sous-ensemble de l'API HTTP v1 utilisé par @app/consul
 * (health/service, catalog/services, status/leader, agent/service/register|deregister).
 */
export class FakeConsul {
  instances: FakeInstance[] = [];
  registrations: unknown[] = [];
  deregistrations: string[] = [];
  /** Nombre d'appels à /v1/health/service, pour vérifier le cache. */
  healthCalls = 0;
  down = false;
  private server?: Server;

  async start(port = 0): Promise<string> {
    this.server = createServer((req, res) => {
      if (this.down) {
        res.writeHead(500).end('agent arrêté');
        return;
      }
      const url = new URL(req.url ?? '/', 'http://consul');
      const json = (body: unknown) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      const health = url.pathname.match(/^\/v1\/health\/service\/(.+)$/);
      if (req.method === 'GET' && health) {
        this.healthCalls++;
        const name = decodeURIComponent(health[1]);
        const passingOnly = url.searchParams.get('passing') === 'true';
        return json(
          this.instances
            .filter(
              (i) =>
                i.service === name && (!passingOnly || i.status === 'passing'),
            )
            .map((i) => ({
              Node: { Node: 'noeud-1', Address: '10.0.0.1' },
              Service: {
                ID: i.id,
                Service: i.service,
                Address: i.address,
                Port: i.port,
                Tags: i.tags ?? [],
                Meta: {},
              },
              Checks: [
                {
                  CheckID: 'serfHealth',
                  Name: 'Serf Health Status',
                  Status: 'passing',
                  Output: '',
                  ServiceID: '',
                },
                {
                  CheckID: `service:${i.id}`,
                  Name: `Service '${i.service}' check`,
                  Status: i.status,
                  Output: '',
                  ServiceID: i.id,
                },
              ],
            })),
        );
      }
      if (req.method === 'GET' && url.pathname === '/v1/catalog/services') {
        const catalog: Record<string, string[]> = { consul: [] };
        for (const i of this.instances) catalog[i.service] = i.tags ?? [];
        return json(catalog);
      }
      if (req.method === 'GET' && url.pathname === '/v1/status/leader')
        return json('10.0.0.1:8300');
      if (
        req.method === 'PUT' &&
        url.pathname === '/v1/agent/service/register'
      ) {
        let body = '';
        req.on('data', (c: Buffer) => (body += c.toString()));
        req.on('end', () => {
          const r = JSON.parse(body) as {
            ID: string;
            Name: string;
            Address: string;
            Port: number;
            Tags?: string[];
            Check?: { Status?: CheckStatus };
          };
          this.registrations.push(r);
          this.instances = this.instances.filter((i) => i.id !== r.ID);
          this.instances.push({
            id: r.ID,
            service: r.Name,
            address: r.Address,
            port: r.Port,
            tags: r.Tags,
            status: r.Check?.Status ?? 'critical',
          });
          res.writeHead(200).end();
        });
        return;
      }
      const dereg = url.pathname.match(
        /^\/v1\/agent\/service\/deregister\/(.+)$/,
      );
      if (req.method === 'PUT' && dereg) {
        const id = decodeURIComponent(dereg[1]);
        this.deregistrations.push(id);
        this.instances = this.instances.filter((i) => i.id !== id);
        res.writeHead(200).end();
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise<void>((resolve) =>
      this.server!.listen(port, '127.0.0.1', resolve),
    );
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    // fetch (undici) garde les connexions ouvertes : on les ferme pour libérer Jest.
    this.server?.closeAllConnections();
    await new Promise<void>((resolve) => this.server?.close(() => resolve()));
  }
}
