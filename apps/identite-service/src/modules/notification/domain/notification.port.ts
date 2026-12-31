import type {
  NotificationCode,
  NotificationInvitation,
} from './notification.types';

export interface NotificationPort {
  envoyerCode(notification: NotificationCode): Promise<void>;
  envoyerInvitation(invitation: NotificationInvitation): Promise<void>;
}
