export interface FullscreenCapabilityDocument {
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
}

export interface FullscreenCapabilityRoot {
  requestFullscreen?: unknown;
  webkitRequestFullscreen?: unknown;
}

export function supportsFullscreen(doc: FullscreenCapabilityDocument, root: FullscreenCapabilityRoot): boolean {
  return (
    (doc.fullscreenEnabled === true || doc.webkitFullscreenEnabled === true) &&
    Boolean(root.requestFullscreen || root.webkitRequestFullscreen)
  );
}

export function isIosDevice(
  nav: { userAgent: string; maxTouchPoints?: number } = navigator,
): boolean {
  return (
    /iPhone|iPad|iPod/i.test(nav.userAgent) ||
    (/Macintosh/i.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1)
  );
}

export function shouldShowFullscreenButton(supported: boolean, ios: boolean, installed: boolean): boolean {
  return !installed && (supported || ios);
}
