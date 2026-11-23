/**
 * Small decorative motif from the Prodisenyo logo: a grid of window blocks.
 * Uses currentColor so it can be tinted. Hidden from screen readers.
 */
export function BrandGrid({ className }: { className?: string }) {
  const cells: [number, number][] = [];
  const heights = [3, 4, 5, 6, 5, 4];
  heights.forEach((height, column) => {
    for (let row = 0; row < height; row += 1) cells.push([column, 6 - row]);
  });
  return (
    <svg viewBox="0 0 24 28" className={className} aria-hidden focusable="false">
      {cells.map(([column, row]) => (
        <rect key={`${column}-${row}`} x={column * 4} y={row * 4} width={3.2} height={3.2} rx={0.4} fill="currentColor" />
      ))}
    </svg>
  );
}
