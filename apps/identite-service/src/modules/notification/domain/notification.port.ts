import type { NotificationCode } from './notification.types';

export interface NotificationPort {
  envoyerCode(notification: NotificationCode): Promise<void>;
}
