import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { NotificationService } from './notification.service';
import type { NotificationPort } from '../domain/notification.port';
import type { NotificationCode } from '../domain/notification.types';

describe('NotificationService', () => {
  const ancienneValeur = process.env.NODE_ENV;

  const notification: NotificationCode = {
    destinataire: 'test@example.com',
    canal: 'EMAIL',
    code: '123456',
    objet: 'VERIFICATION',
    langue: 'fr',
  };

  const consoleAdapter: NotificationPort = {
    envoyerCode: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };

  const emailAdapter: NotificationPort = {
    envoyerCode: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };

  const smsAdapter: NotificationPort = {
    envoyerCode: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };

  const service = new NotificationService(
    consoleAdapter,
    emailAdapter,
    smsAdapter,
  );

  afterEach(() => {
    if (ancienneValeur === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = ancienneValeur;
    }

    jest.clearAllMocks();
  });

  it('utilise la console en développement', async () => {
    process.env.NODE_ENV = 'development';

    await service.envoyerCode(notification);

    expect(consoleAdapter.envoyerCode).toHaveBeenCalledWith(notification);
    expect(emailAdapter.envoyerCode).not.toHaveBeenCalled();
    expect(smsAdapter.envoyerCode).not.toHaveBeenCalled();
  });

  it('utilise EmailAdapter en production pour un email', async () => {
    process.env.NODE_ENV = 'production';

    await service.envoyerCode(notification);

    expect(emailAdapter.envoyerCode).toHaveBeenCalledWith(notification);
    expect(consoleAdapter.envoyerCode).not.toHaveBeenCalled();
  });

  it('utilise SmsAdapter en production pour un SMS', async () => {
    process.env.NODE_ENV = 'production';

    await service.envoyerCode({
      ...notification,
      canal: 'SMS',
      destinataire: '+237600000000',
    });

    expect(smsAdapter.envoyerCode).toHaveBeenCalled();
    expect(consoleAdapter.envoyerCode).not.toHaveBeenCalled();
  });
});
