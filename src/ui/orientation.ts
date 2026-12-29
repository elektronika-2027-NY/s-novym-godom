export function needsRotatePrompt(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false;
  if (height <= width) return false;
  if (width <= 900) return true;
  // Tall narrow windows cannot fit the landscape handheld at a usable size.
  return width < 1100;
}
