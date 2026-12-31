<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Docker

Each microservice has its own image, built from the monorepo root:

| Service            | Dockerfile                         | Port | Published (dev)        |
| ------------------ | ---------------------------------- | ---- | ---------------------- |
| `api-gateway`      | `apps/api-gateway/Dockerfile`      | 3000 | `localhost:3000`       |
| `identite-service` | `apps/identite-service/Dockerfile` | 3001 | no (behind gateway)    |
| `discovery`        | `apps/discovery/Dockerfile`        | 3002 | `127.0.0.1:3002`       |
| `conduite-service` | `apps/conduite-service/Dockerfile` | 3003 | no (behind gateway)    |
| `admin-web`        | front repo `lightway-front/Dockerfile` | 8080 | `localhost:8080`   |

`conduite-service` computes routes with OSRM. Prepare the Cameroon road graph once, then start
OSRM with its profile (without it, route requests answer 503 `MOTEUR_ROUTAGE_INDISPONIBLE`):

```bash
sh scripts/preparer-osrm.sh
docker compose --profile routage up -d
```

`docker-compose.yml` runs the whole platform with Consul, PostgreSQL (host port 5433) and
Redis. The admin web image is built from `../lightway-cameroon-front/lightway-front`
(override with `ADMIN_WEB_CONTEXT`); its nginx forwards `/api/` to the gateway.

```bash
docker compose up --build -d
# first super-administrator (the activation link is printed in the output)
docker compose exec identite-service node dist/main.js creer-super-admin --email <email> --prenom <prénom> --nom <nom>
# production: persistent JWT keys in ./secrets/jwt, real notifications, single public entry point
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

## Identity and access service

The identity service reads its PostgreSQL and Redis connection settings from environment
variables. Copy `.env.example` to `.env` for local development, then start the complete
service stack with Docker Compose:

```bash
docker compose up --build
```

Clients go through the gateway at `http://localhost:3000`; the identity service itself
listens on port 3001. Its liveness and readiness probes are `GET /health/live` and
`GET /health/ready`; readiness checks both PostgreSQL and Redis. The same environment
variables can be used to run the service outside Docker.

The routes under `/api/v1/auth` follow the contract in
`apps/identite-service/docs/api/openapi.yaml` and `apps/conduite-service/docs/api/openapi.yaml`
(`npm run contract:lint` validates them).
Database migrations run at startup (`DATABASE_MIGRATIONS_RUN=false` disables this).

- **Signing keys**: access tokens are RS256 JWTs. In production, generate a key with
  `npm run keys:generate -- <dir> <kid>` and set `JWT_KEYS_DIR` (and optionally
  `JWT_ACTIVE_KID`). Without `JWT_KEYS_DIR`, development uses a throwaway key.
  Public keys are published at `GET /.well-known/jwks.json`.
- **Google sign-in**: set `GOOGLE_CLIENT_IDS` to the OAuth client IDs (web, Android, iOS)
  whose idTokens are accepted. Only the client ID is needed; never put the client secret
  in this repository.
- **Codes**: `NOTIFICATION_ADAPTER=console` prints codes in the log (development only);
  `reel` sends them by e-mail (SMTP_*) or SMS (SMS_*).

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# integration tests (real PostgreSQL and Redis, see DATABASE_* and REDIS_*)
$ npm run test:integration

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project:

```bash
$ npm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/overview) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
