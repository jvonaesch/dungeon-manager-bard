import { useEffect, type RefObject } from 'react';

/**
 * Sets `--banner-covered` (px) on `ref`: how much of it has scrolled above the top of the tab (like the host's
 * stat sheet banner), so the narrow layout can keep the picture in the part still visible.
 */
export function useBannerCovered(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const banner = ref.current;
    const area = banner?.closest<HTMLElement>('.bard-tab');
    if (!banner || !area) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const covered = Math.round(area.getBoundingClientRect().top - banner.getBoundingClientRect().top);
      banner.style.setProperty('--banner-covered', `${Math.min(banner.offsetHeight, Math.max(0, covered))}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    area.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      area.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [ref]);
}
