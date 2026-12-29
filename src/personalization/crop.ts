export interface CropState {
  image: HTMLImageElement | null;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (/^https?:\/\//i.test(url)) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("face load failed"));
    image.src = url;
  });
}

export function drawCroppedFace(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  cx: number,
  cy: number,
  radius: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  rotation = 0,
): void {
  const minSide = Math.min(image.width, image.height);
  const scale = ((radius * 2) / minSide) * zoom;
  const dw = image.width * scale;
  const dh = image.height * scale;
  if (!rotation) {
    const dx = cx - dw / 2 + offsetX;
    const dy = cy - dh / 2 + offsetY;
    ctx.drawImage(image, dx, dy, dw, dh);
    return;
  }
  ctx.save();
  ctx.translate(cx + offsetX, cy + offsetY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

/** Bake the crop (zoom, offsets, rotation) into a square PNG data URL so the saved avatar carries the rotation. */
export function bakeCroppedFace(
  image: HTMLImageElement,
  zoom: number,
  offsetX: number,
  offsetY: number,
  rotation: number,
  size = 256,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  drawCroppedFace(ctx, image, size / 2, size / 2, size / 2, zoom, offsetX * (size / 112), offsetY * (size / 112), rotation);
  return canvas.toDataURL("image/png");
}

export async function exportCroppedFace(
  image: HTMLImageElement,
  zoom: number,
  offsetX: number,
  offsetY: number,
  size = 256,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  drawCroppedFace(ctx, image, size / 2, size / 2, size / 2, zoom, offsetX * (size / 92), offsetY * (size / 92));
  ctx.restore();
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("export failed"))), "image/png");
  });
}

export function compressFaceDataUrl(
  image: HTMLImageElement,
  zoom: number,
  offsetX: number,
  offsetY: number,
  size = 96,
  quality = 0.62,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f3c7a4";
  ctx.fillRect(0, 0, size, size);
  drawCroppedFace(ctx, image, size / 2, size / 2, size / 2, zoom, offsetX * (size / 92), offsetY * (size / 92));
  return canvas.toDataURL("image/jpeg", quality);
}

export function readFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("invalid image"));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
}
