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

## Identity and access service

The identity service reads its PostgreSQL and Redis connection settings from environment
variables. Copy `.env.example` to `.env` for local development, then start the complete
service stack with Docker Compose:

```bash
docker compose up --build
```

The service is available at `http://localhost:3000`. Its liveness and readiness probes
are `GET /health/live` and `GET /health/ready`; readiness checks both PostgreSQL and Redis.
The same environment variables can be used to run the service outside Docker.

The identity schema is managed by versioned TypeORM migrations, which run at service
startup. Schema synchronization is disabled; add schema changes as new migrations.

## Conduite service

The mobile app can search for a place and calculate a route from manually selected
coordinates without requesting the device's current location. The API is documented in
`apps/conduite-service/docs/api/openapi.yaml` and runs on port `3002` with Docker Compose.
For local development without Docker, run `npm run build:conduite` and then
`node dist/apps/conduite-service/main.js`.

`GEOCODING_BASE_URL` and `ROUTING_BASE_URL` select the geocoding and routing providers.
The defaults are the public Photon and OSRM demo endpoints for low-volume development.
Configure self-hosted or contracted providers for production: the Photon public instance
can throttle heavy use and gives no availability guarantee, and the OSRM demo server has
no uptime guarantee. The service serializes geocoding requests per instance; provider URLs
can be changed without a mobile release.

Persistence adapters are registered in Nest using these domain ports:

| Injection token            | TypeORM implementation          | Domain interface         |
| -------------------------- | ------------------------------- | ------------------------ |
| `UTILISATEUR_REPOSITORY`   | `TypeOrmUtilisateurRepository`  | `UtilisateurRepository`  |
| `COMPTE_LIE_REPOSITORY`    | `TypeOrmCompteLieRepository`    | `CompteLieRepository`    |
| `REFRESH_TOKEN_REPOSITORY` | `TypeOrmRefreshTokenRepository` | `RefreshTokenRepository` |

P2 application services should inject a token with `@Inject(TOKEN)` rather than depend
on a TypeORM repository or adapter directly.

Run the PostgreSQL repository integration tests with Docker available:

```bash
npm run test:identite:integration
```

The integration command starts isolated PostgreSQL and Redis containers, applies the
initial migration to an empty database, checks unique indexes and concurrent refresh-token
reuse, exercises the Redis attempt limiter, and boots the full Nest module.

### Identity security configuration

The service signs access tokens with RS256 and requires an active signing key at startup.
Generate an RSA key pair locally, then set `JWT_ACTIVE_KID`, `JWT_PRIVATE_KEY_B64`
(base64-encoded PKCS#8 private PEM), and `JWT_PUBLIC_KEYS_B64` (a JSON object mapping
each `kid` to a base64-encoded public PEM). Do not commit the private key or `.env`.
`ATTEMPT_LIMIT_HASH_KEY` must be a separate random secret used to hash identifiers in
Redis limiter keys.

For example, after generating `private.pem` and `public.pem` with OpenSSL:

```powershell
$private = [Convert]::ToBase64String([IO.File]::ReadAllBytes("private.pem"))
$public = [Convert]::ToBase64String([IO.File]::ReadAllBytes("public.pem"))
$limiterKey = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Store those values in your local `.env` as `JWT_PRIVATE_KEY_B64`, the matching entry
in `JWT_PUBLIC_KEYS_B64` (for example `{"lightway-2026-01":"<public-base64>"}`), and
`ATTEMPT_LIMIT_HASH_KEY`. The JWKS endpoint publishes all configured public keys; for
rotation, publish the new public key alongside the old one before switching the active
`kid`, then retain the old public key until access tokens and JWKS caches have expired.

Access tokens contain `sub`, `role`, `iss`, `aud`, `iat`, `exp`, and `jti`; the issuer
and audience default to `lightway-identite` and `lightway-api`, and the lifetime is
15 minutes. `SessionService` rotates 32-byte opaque refresh tokens for 30 days and
revokes a family when it detects reuse. Web clients use the HttpOnly `refresh_token`
cookie; mobile clients send and receive the token in JSON.

P2 login handlers should use `@SecurityAttempts({ identifiantChamp, successEvent,
failureEvent })`. The global guard calls `LimiteurTentatives.verifier(...)` before the
handler and the global interceptor records failures, HMACed identifier/IP counters,
and allow-listed security-journal events. The limiter stores HMACed identifier/IP
keys in Redis for 15 minutes. Pass only the
allow-listed `EntreeJournalSecurite` fields to `JournalSecuriteService`; it has no
password, OTP, or token fields. The global validation pipe and exception filter emit
`application/problem+json`; the filter logs the trace ID without request bodies.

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
