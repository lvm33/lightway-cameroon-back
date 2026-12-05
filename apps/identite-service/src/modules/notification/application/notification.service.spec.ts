import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { NotificationService } from './notification.service';
import type { NotificationPort } from '../domain/notification.port';
import type { NotificationCode } from '../domain/notification.types';

describe('NotificationService', () => {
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
    'reel',
  );
  const serviceConsole = new NotificationService(
    consoleAdapter,
    emailAdapter,
    smsAdapter,
    'console',
  );

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('utilise la console si NOTIFICATION_ADAPTER=console', async () => {
    await serviceConsole.envoyerCode(notification);

    expect(consoleAdapter.envoyerCode).toHaveBeenCalledWith(notification);
    expect(emailAdapter.envoyerCode).not.toHaveBeenCalled();
    expect(smsAdapter.envoyerCode).not.toHaveBeenCalled();
  });

  it('utilise EmailAdapter en mode réel pour un email', async () => {
    await service.envoyerCode(notification);

    expect(emailAdapter.envoyerCode).toHaveBeenCalledWith(notification);
    expect(consoleAdapter.envoyerCode).not.toHaveBeenCalled();
  });

  it('utilise SmsAdapter en mode réel pour un SMS', async () => {
    await service.envoyerCode({
      ...notification,
      canal: 'SMS',
      destinataire: '+237600000000',
    });

    expect(smsAdapter.envoyerCode).toHaveBeenCalled();
    expect(consoleAdapter.envoyerCode).not.toHaveBeenCalled();
  });
});
