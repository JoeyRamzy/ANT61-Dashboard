
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { useDashboardSettings } from '../Context/DashboardSettingsContext';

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

const FADE_DURATION_MS = 400;

const POSITION_STYLES: Record<string, CSSProperties> = {
  'top-right': {
    top: 24,
    right: 24,
    bottom: 'auto',
    left: 'auto',
  },
  'top-left': {
    top: 24,
    left: 24,
    bottom: 'auto',
    right: 'auto',
  },
  'bottom-right': {
    bottom: 24,
    right: 24,
    top: 'auto',
    left: 'auto',
  },
  'bottom-left': {
    bottom: 24,
    left: 24,
    top: 'auto',
    right: 'auto',
  },
};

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

function NotificationCard({
  notification,
  duration,
  onDismiss,
  onOpen,
}: {
  notification: NotificationItem;
  duration: number;
  onDismiss: (messageUid: string) => void;
  onOpen: (notification: NotificationItem) => void;
}) {
  const [isFading, setIsFading] = useState(false);

  const onDismissRef = useRef(onDismiss);

  const beaconName =
    notification.beaconAlias || notification.beaconUid;

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    setIsFading(false);

    // A duration of 0 or less disables automatic dismissal.
    if (duration <= 0) {
      return;
    }

    const totalDuration = duration * 1000;
    const fadeDuration = Math.min(
      FADE_DURATION_MS,
      totalDuration
    );

    const fadeTimeout = window.setTimeout(() => {
      setIsFading(true);
    }, Math.max(0, totalDuration - fadeDuration));

    const dismissTimeout = window.setTimeout(() => {
      onDismissRef.current(notification.messageUid);
    }, totalDuration);

    return () => {
      window.clearTimeout(fadeTimeout);
      window.clearTimeout(dismissTimeout);
    };
  }, [duration, notification.messageUid]);

  const cardStyle: CSSProperties = {
    opacity: isFading ? 0 : 1,
    transform: isFading
      ? 'translateX(12px)'
      : 'translateX(0)',
    transition: `opacity ${FADE_DURATION_MS}ms ease, transform ${FADE_DURATION_MS}ms ease`,
  };

  return (
    <div
      className="notification-card"
      role="button"
      tabIndex={0}
      style={cardStyle}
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
          {formatNotificationTime(notification.createdAt)}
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
}

function NotificationContainer({
  notifications,
  onDismiss,
  onClearAll,
  onOpen,
}: NotificationContainerProps) {
  const { settings } = useDashboardSettings();

  const duration = settings.notifications.duration;
  const position = settings.notifications.position;

  if (notifications.length === 0) {
    return null;
  }

  return (
    <div
      className="notification-container"
      style={POSITION_STYLES[position] ?? POSITION_STYLES['top-right']}
      aria-label="Incoming message notifications"
      aria-live="polite"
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
        {notifications.map((notification) => (
          <NotificationCard
            key={notification.messageUid}
            notification={notification}
            duration={duration}
            onDismiss={onDismiss}
            onOpen={onOpen}
          />
        ))}
      </div>
    </div>
  );
}

export default NotificationContainer;
