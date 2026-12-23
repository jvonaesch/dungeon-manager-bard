import type { CSSProperties } from 'react';
import { AppIcon } from './icons';

/**
 * The area a swiped thing uncovers at its side: the mana gradient (like the play button) with the action's icon, which
 * grows in as the swipe goes towards counting. `dx` is how far the thing has moved (the area is as wide), `progress`
 * 0 to 1.
 */
export function SwipeReveal({
  dx,
  progress,
  icon,
  size,
}: {
  dx: number;
  progress: number;
  icon: string;
  size?: number;
}) {
  return (
    <span
      className={`bard-swipe bard-swipe--${dx > 0 ? 'right' : 'left'}`}
      aria-hidden="true"
      style={{ '--swipe': progress, '--dx': `${Math.abs(dx)}px` } as CSSProperties}
    >
      <span className="bard-swipe__icon">
        <AppIcon name={icon} size={size} />
      </span>
    </span>
  );
}
