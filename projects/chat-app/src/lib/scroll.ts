type ScrollMetrics = { scrollTop: number; scrollHeight: number; clientHeight: number };

/** True when the view is at (or within a few pixels of) the bottom. */
export function isNearBottom(el: ScrollMetrics, threshold = 24): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
}
