import { validateEnvironment } from './validate-environment';

describe('validateEnvironment', () => {
  it('uses local development defaults', () => {
    expect(validateEnvironment({})).toEqual({
      nodeEnv: 'development',
      port: 3001,
      database: {
        host: 'localhost',
        port: 5432,
        username: 'postgres',
        password: 'postgres',
        name: 'lightway_identity',
        migrationsRun: true,
      },
      redis: {
        host: 'localhost',
        port: 6379,
        password: undefined,
      },
      jwt: {
        keysDir: undefined,
        activeKid: undefined,
        issuer: 'lightway-identite',
        audience: 'lightway-api',
      },
      googleClientIds: [],
      webOrigins: [],
      webAdminUrl: 'http://localhost:4200',
      notification: 'console',
      smtp: {
        host: undefined,
        port: 587,
        user: undefined,
        password: undefined,
        from: undefined,
      },
      sms: { apiUrl: undefined, apiToken: undefined, sender: 'LightWay' },
    });
  });

  it('passes the SMTP settings on to the email adapter', () => {
    expect(
      validateEnvironment({
        SMTP_HOST: 'smtp.example.org',
        SMTP_PORT: '465',
        SMTP_USER: 'expediteur@example.org',
        SMTP_PASSWORD: 'secret',
        SMTP_FROM: 'LightWay <expediteur@example.org>',
      }).smtp,
    ).toEqual({
      host: 'smtp.example.org',
      port: 465,
      user: 'expediteur@example.org',
      password: 'secret',
      from: 'LightWay <expediteur@example.org>',
    });
  });

  it('converts configured ports to numbers and reads lists', () => {
    expect(
      validateEnvironment({
        PORT: '3100',
        DATABASE_PORT: '5433',
        REDIS_PORT: '6380',
        GOOGLE_CLIENT_IDS:
          'web.apps.googleusercontent.com, android.apps.googleusercontent.com',
      }),
    ).toMatchObject({
      port: 3100,
      database: { port: 5433 },
      redis: { port: 6380 },
      googleClientIds: [
        'web.apps.googleusercontent.com',
        'android.apps.googleusercontent.com',
      ],
    });
  });

  it('rejects invalid ports and blank required values', () => {
    expect(() => validateEnvironment({ DATABASE_PORT: '0' })).toThrow(
      'DATABASE_PORT must be an integer between 1 and 65535',
    );
    expect(() => validateEnvironment({ DATABASE_HOST: ' ' })).toThrow(
      'DATABASE_HOST must be a non-empty string',
    );
  });

  it('refuses insecure settings in production', () => {
    expect(() => validateEnvironment({ NODE_ENV: 'production' })).toThrow(
      'JWT_KEYS_DIR is required',
    );
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'production',
        JWT_KEYS_DIR: '/run/secrets/jwt',
        NOTIFICATION_ADAPTER: 'console',
      }),
    ).toThrow('NOTIFICATION_ADAPTER=console is not allowed');
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'production',
        JWT_KEYS_DIR: '/run/secrets/jwt',
        WEB_ADMIN_URL: 'http://admin.lightway.cm',
      }),
    ).toThrow('WEB_ADMIN_URL must use https in production');
  });

  it('refuses an admin URL that is not http(s)', () => {
    expect(() =>
      validateEnvironment({ WEB_ADMIN_URL: 'javascript:alert(1)' }),
    ).toThrow('WEB_ADMIN_URL must be an http(s) URL');
  });
});
