const MM_PER_PX = 25.4 / 96;

/**
 * The `@page` rule for one sheet of roll paper. CSS has no "80mm wide, as long as needed": a browser throws
 * `80mm auto` away and prints on the printer's default sheet. So the sheet is measured and the length given.
 * A page wider than it is long would be turned sideways, so a short kitchen ticket is padded to just over square.
 */
export function rollPageRule(widthMm: number, heightPx: number): string {
  const length = Math.max(Math.ceil(heightPx * MM_PER_PX) + 2, widthMm + 5);
  return `@page { size: ${widthMm}mm ${length}mm; margin: 0; }`;
}
