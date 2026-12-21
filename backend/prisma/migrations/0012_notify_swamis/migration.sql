-- Notifications for Swamis: new events, and answers to join requests.
ALTER TYPE "NotificationType" ADD VALUE 'EVENT_POSTED';
ALTER TYPE "NotificationType" ADD VALUE 'JOIN_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE 'JOIN_DECLINED';
