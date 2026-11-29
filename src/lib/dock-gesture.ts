/** Fractional position lets the glass lens follow the pointer between tabs. */
export function dockPosition(clientX: number, left: number, width: number): number {
  if (width <= 0) return 0;
  return Math.min(3, Math.max(0, ((clientX - left) / width) * 4 - 0.5));
}

export function dockSelection(position: number): number {
  return Math.min(3, Math.max(0, Math.round(position)));
}