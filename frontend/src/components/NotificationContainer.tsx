/**
 * NotificationContainer.tsx
 *
 * Purpose:
 * Displays floating notifications for newly received Beacon messages.
 *
 * Responsibilities:
 * - Display incoming message notifications.
 * - Keep the newest notification at the top.
 * - Automatically dismiss notifications after the configured duration.
 * - Allow individual notifications to be dismissed.
 * - Allow all floating notifications to be cleared.
 * - Open the associated message when a notification is selected.
 * - Apply the notification position and duration from Dashboard Settings.
 *
 * Notes:
 * - Dismissing a notification does not mark its message as seen.
 * - Notification visibility and message seen status are managed separately.
 */

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { useDashboardSettings } from '../Context/DashboardSettingsContext';

import './NotificationContainer.css';

// =========================================
// INTERFACES AND TYPES
// =========================================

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

interface NotificationCardProps {
  notification: NotificationItem;
  duration: number;
  onDismiss: (messageUid: string) => void;
  onOpen: (notification: NotificationItem) => void;
}

// =========================================
// CONSTANTS
// =========================================

const FADE_DURATION_MS = 400;

// =========================================
// NOTIFICATION POSITION SETTINGS
// =========================================

/**
 * Defines the four possible screen positions for the notification stack.
 * The selected position comes from Dashboard Settings.
 */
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

// =========================================
// FORMATTING HELPERS
// =========================================

/**
 * Converts a notification timestamp into a readable local time.
 */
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

// =========================================
// NOTIFICATION CARD
// =========================================

/**
 * Displays an individual floating notification.
 *
 * Each notification:
 * - Can be opened to view its associated message.
 * - Can be dismissed independently.
 * - Automatically fades and dismisses after the configured duration.
 *
 * Dismissing the card does not mark the underlying message as seen.
 */
function NotificationCard({
  notification,
  duration,
  onDismiss,
  onOpen,
}: NotificationCardProps) {
  const [isFading, setIsFading] = useState(false);

  const onDismissRef = useRef(onDismiss);

  const beaconName =
    notification.beaconAlias || notification.beaconUid;

  // Keep the latest dismissal callback available to the timer.
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  // Manage the notification's automatic fade and dismissal timers.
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

    // Clean up timers if the card is removed or its settings change.
    return () => {
      window.clearTimeout(fadeTimeout);
      window.clearTimeout(dismissTimeout);
    };
  }, [duration, notification.messageUid]);

  // Apply the fading animation to the notification card.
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
      style={cardStyle}
    >
      {/* Clickable notification content. */}
      <button
        type="button"
        className="notification-card__open"
        onClick={() => onOpen(notification)}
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
      </button>

      {/* Dismiss only removes the floating notification. */}
      <button
        type="button"
        className="notification-card__dismiss"
        aria-label={`Dismiss notification from Beacon ${beaconName}`}
        onClick={() => onDismiss(notification.messageUid)}
      >
        ×
      </button>
    </div>
  );
}

// =========================================
// NOTIFICATION CONTAINER
// =========================================

/**
 * Displays and manages the stack of floating notifications.
 *
 * Notification settings are read from DashboardSettingsContext.
 * Notifications are sorted newest-first before being rendered.
 */
function NotificationContainer({
  notifications,
  onDismiss,
  onClearAll,
  onOpen,
}: NotificationContainerProps) {
  const { settings } = useDashboardSettings();

  const duration = settings.notifications.duration;
  const position = settings.notifications.position;

  // Sort notifications so the newest message always appears first.
  const sortedNotifications = [...notifications].sort((a, b) => {
    const firstDate = new Date(a.createdAt).getTime();
    const secondDate = new Date(b.createdAt).getTime();

    if (
      Number.isNaN(firstDate) ||
      Number.isNaN(secondDate)
    ) {
      return 0;
    }

    return secondDate - firstDate;
  });

  // Do not render the notification container when there is nothing to show.
  if (notifications.length === 0) {
    return null;
  }

  return (
    <div
      className="notification-container"
      style={POSITION_STYLES[position] ?? POSITION_STYLES['top-right']}
      role="region"
      aria-label="Incoming message notifications"
    >
      {/* Notification stack header. */}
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
          aria-label="Clear all floating notifications"
        >
          Clear All
        </button>
      </div>

      {/* Notification cards, with the newest notification at the top. */}
      <div
        className="notification-container__list"
        aria-live="polite"
        aria-relevant="additions"
      >
        {sortedNotifications.map((notification) => (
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