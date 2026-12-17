import React, { useState } from 'react';
import type { MessageStatus } from '../lib/messageStatus';
import styles from './MessageStatusTicks.module.css';

const TICK_1 = 'M1 6.5 L4.5 10 L10.5 2';
const TICK_2 = 'M6 6.5 L9.5 10 L15.5 2';

export interface MessageStatusTicksProps {
  status: MessageStatus;
  /** Current user-facing label override (defaults to the status word). */
  'aria-label'?: string;
  /** Tooltip text. Defaults to the status word (+ group read counts). */
  tooltip?: string;
  isGroup?: boolean;
  readCount?: number;
  recipientCount?: number;
  /** When provided, the failed state renders as a Retry button. */
  onRetry?: () => void;
  /** Escape hatch used by tests/callers; CSS media query also honours reduced motion. */
  reducedMotion?: boolean;
}

const STATUS_LABEL: Record<MessageStatus, string> = {
  sending: 'Sending',
  failed: 'Failed to send, retry',
  sent: 'Sent',
  delivered: 'Delivered',
  read: 'Read',
};

type TickAnimation = 'slide' | 'pop' | null;

/**
 * Fixed 18x12 SVG ticks shown next to the time on own messages.
 * Animations trigger only on a real status transition (never on first
 * render of an old message): sent->delivered slides the second tick in,
 * delivered->read pops once while the colour transitions to blue.
 */
export const MessageStatusTicks: React.FC<MessageStatusTicksProps> = ({
  status,
  'aria-label': ariaLabelProp,
  tooltip,
  isGroup = false,
  readCount,
  recipientCount,
  onRetry,
  reducedMotion = false,
}) => {
  const [prevStatus, setPrevStatus] = useState<MessageStatus>(status);
  const [animation, setAnimation] = useState<TickAnimation>(null);

  if (status !== prevStatus) {
    // Adjust during render (React-endorsed pattern) so the animation
    // class is present on the very paint where the status changed.
    setPrevStatus(status);
    if (reducedMotion) {
      setAnimation(null);
    } else if (prevStatus === 'sent' && status === 'delivered') {
      setAnimation('slide');
    } else if (prevStatus === 'delivered' && status === 'read') {
      setAnimation('pop');
    } else if (prevStatus === 'sent' && status === 'read') {
      setAnimation('pop');
    } else {
      setAnimation(null);
    }
  }

  const label = ariaLabelProp ?? STATUS_LABEL[status];
  const groupSuffix =
    isGroup && readCount !== undefined && recipientCount !== undefined
      ? `Read by ${readCount} of ${recipientCount}`
      : isGroup && readCount !== undefined
        ? `Read by ${readCount}`
        : null;
  const titleText = tooltip ?? (groupSuffix ? `${STATUS_LABEL[status]} · ${groupSuffix}` : STATUS_LABEL[status]);

  const strokeProps = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  const svg = (
    <svg
      viewBox="0 0 18 12"
      width={18}
      height={12}
      className={`${styles.svg} ${animation === 'pop' ? styles.ticksPop : ''}`}
      role="img"
      aria-label={label}
      onAnimationEnd={() => setAnimation(null)}
    >
      <title>{titleText}</title>
      {status === 'sending' && (
        <g {...strokeProps}>
          <circle cx={9} cy={6} r={4} />
          <path d="M9 3.8 V6 L10.8 7.2" />
        </g>
      )}
      {status === 'failed' && (
        <g {...strokeProps}>
          <path d="M9 2.2 V7.4" />
          <circle cx={9} cy={9.8} r={0.4} fill="currentColor" stroke="none" />
        </g>
      )}
      {(status === 'sent' || status === 'delivered' || status === 'read') && (
        <g {...strokeProps}>
          <path d={TICK_1} />
          {(status === 'delivered' || status === 'read') && (
            <path
              d={TICK_2}
              className={animation === 'slide' ? styles.tickEnter : undefined}
            />
          )}
        </g>
      )}
    </svg>
  );

  const containerClass = [
    styles.ticks,
    status === 'read' ? styles.ticksRead : '',
    status === 'failed' ? styles.ticksFailed : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (status === 'failed' && onRetry) {
    return (
      <button
        type="button"
        className={styles.retryButton}
        onClick={onRetry}
        aria-label="Failed to send, retry"
        title={titleText}
      >
        <span className={containerClass} aria-hidden="true">
          {svg}
        </span>
        <span className={styles.retryLabel}>Retry</span>
      </button>
    );
  }

  return (
    <span className={containerClass} title={titleText} style={{ display: 'inline-flex' }}>
      {svg}
    </span>
  );
};

export default MessageStatusTicks;
