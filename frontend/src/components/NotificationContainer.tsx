
import './NotificationContainer.css';

export interface NotificationItem {
  messageUid: string;
  beaconUid: string;
  beaconAlias: string | null;
  createdAt: string;
}

interface NotificationContainerProps {
  notifications: NotificationItem[];
  onDismiss: (messageUid: string) => void;
  onClearAll: () => void;
  onOpen: (notification: NotificationItem) => void;
}

function formatNotificationTime(dateString: string): string {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function NotificationContainer({
  notifications,
  onDismiss,
  onClearAll,
  onOpen,
}: NotificationContainerProps) {
  if (notifications.length === 0) {
    return null;
  }

  return (
    <div
      className="notification-container"
      aria-label="Incoming message notifications"
    >
      <div className="notification-container__header">
        <span className="notification-container__heading">
          Notifications
          <span className="notification-container__count">
            {notifications.length}
          </span>
        </span>

        <button
          type="button"
          className="notification-container__clear"
          onClick={onClearAll}
        >
          Clear All
        </button>
      </div>

      <div className="notification-container__list">
        {notifications.map((notification) => {
          const beaconName =
            notification.beaconAlias || notification.beaconUid;

          return (
            <div
              key={notification.messageUid}
              className="notification-card"
              role="button"
              tabIndex={0}
              onClick={() => onOpen(notification)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' ||
                  event.key === ' '
                ) {
                  event.preventDefault();
                  onOpen(notification);
                }
              }}
              aria-label={`Open incoming message from Beacon ${beaconName}`}
            >
              <div className="notification-card__indicator">
                <span />
              </div>

              <div className="notification-card__content">
                <div className="notification-card__title">
                  Incoming satellite message
                </div>

                <div className="notification-card__description">
                  A new message has been received from Beacon{' '}
                  <strong>{beaconName}</strong>.
                </div>

                <div className="notification-card__time">
                  {formatNotificationTime(
                    notification.createdAt
                  )}
                </div>
              </div>

              <button
                type="button"
                className="notification-card__dismiss"
                aria-label={`Dismiss notification from Beacon ${beaconName}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onDismiss(notification.messageUid);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default NotificationContainer;
