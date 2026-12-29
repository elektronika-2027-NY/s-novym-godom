import { formatGreeting, STRINGS, type Lang } from "../i18n";
import { bakeCroppedFace, loadImage, readFileAsImage } from "../personalization/crop";
import { sanitizeTitle, type ResolvedProfile } from "../personalization/profile";
import { saveCustomization, type LocalCustomization } from "../personalization/storage";
import { drawCharacterPreview, santaHatReady, type FaceDrawState } from "../render/lcd";

export interface GiftModalApi {
  open: () => void;
  close: () => void;
  syncFromProfile: (profile: ResolvedProfile, image: HTMLImageElement | null) => void;
  setLang: (lang: Lang) => void;
}

export function titleForName(name: string, lang: Lang = "ru"): string {
  return sanitizeTitle(formatGreeting(name.replace(/\s+/g, " ").trim(), lang));
}

export function mountGiftModal(
  root: HTMLElement,
  face: FaceDrawState,
  onChange: (profile: ResolvedProfile, image: HTMLImageElement | null) => void,
): GiftModalApi {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal modal-simple" role="dialog" aria-modal="true" aria-labelledby="gift-title">
      <button type="button" class="modal-x" data-act="close" aria-label="Закрыть">×</button>
      <h2 id="gift-title">Фото и имя</h2>
      <div class="modal-grid">
        <div class="crop-col">
          <canvas id="crop-editor" width="220" height="220" aria-label="Выделение лица"></canvas>
          <canvas id="preview" width="150" height="170"></canvas>
        </div>
        <div class="modal-fields">
          <div class="field"><label for="gift-name">Имя</label><input id="gift-name" type="text" maxlength="24" placeholder="Вася" autocomplete="off" /></div>
          <div class="field"><label for="gift-file">Фото</label><input id="gift-file" type="file" accept="image/*" /></div>
          <div class="field"><label for="gift-zoom">Масштаб</label><input id="gift-zoom" type="range" min="0.6" max="2.6" step="0.01" /></div>
          <div class="field"><label for="gift-rotate">Поворот</label>
            <div class="rotate-row">
              <button type="button" class="rotate-btn" data-act="rot-left" aria-label="Повернуть на 90° влево">↺ 90°</button>
              <input id="gift-rotate" type="range" min="-180" max="180" step="1" aria-label="Поворот" />
              <button type="button" class="rotate-btn" data-act="rot-right" aria-label="Повернуть на 90° вправо">↻ 90°</button>
            </div>
          </div>
          <p class="hint">Перетащите фото внутри рамки, чтобы выделить лицо.</p>
          <button type="button" class="save-btn" data-act="save">Сохранить</button>
          <p class="privacy-note">Фото остаётся только в вашем браузере и никуда не отправляется</p>
        </div>
      </div>
    </div>
  `;
  root.appendChild(backdrop);

  const preview = backdrop.querySelector<HTMLCanvasElement>("#preview")!;
  const previewCtx = preview.getContext("2d")!;
  const cropCanvas = backdrop.querySelector<HTMLCanvasElement>("#crop-editor")!;
  const cropCtx = cropCanvas.getContext("2d")!;
  const fileInput = backdrop.querySelector<HTMLInputElement>("#gift-file")!;
  const nameInput = backdrop.querySelector<HTMLInputElement>("#gift-name")!;
  const zoomInput = backdrop.querySelector<HTMLInputElement>("#gift-zoom")!;
  const rotateInput = backdrop.querySelector<HTMLInputElement>("#gift-rotate")!;

  let base: ResolvedProfile = face.profile;
  let workingImage: HTMLImageElement | null = face.image;
  let workingFaceUrl: string | null = face.profile.faceUrl;
  let zoom = face.profile.zoom;
  let offsetX = face.profile.offsetX;
  let offsetY = face.profile.offsetY;
  // Source photo as uploaded; the saved avatar is baked from it with zoom/offset/rotation.
  let sourceImage: HTMLImageElement | null = face.image;
  let sourceUrl: string | null = face.profile.faceUrl;
  let rotation = face.profile.rotation ?? 0;
  let currentLang: Lang = "ru";
  let drag: { x: number; y: number; ox: number; oy: number } | null = null;

  const workingProfile = (): ResolvedProfile => ({
    ...base,
    name: nameInput.value.trim(),
    faceUrl: workingFaceUrl,
    zoom,
    offsetX,
    offsetY,
    rotation,
  });

  const drawCropEditor = (): void => {
    const w = cropCanvas.width;
    const h = cropCanvas.height;
    cropCtx.clearRect(0, 0, w, h);
    cropCtx.fillStyle = "#2b3128";
    cropCtx.fillRect(0, 0, w, h);
    if (workingImage) {
      const minSide = Math.min(workingImage.width, workingImage.height);
      const scale = ((w * 0.72) / minSide) * zoom;
      const dw = workingImage.width * scale;
      const dh = workingImage.height * scale;
      cropCtx.save();
      cropCtx.translate(w / 2 + offsetX * (w / 220), h / 2 + offsetY * (h / 220));
      cropCtx.rotate((rotation * Math.PI) / 180);
      cropCtx.drawImage(workingImage, -dw / 2, -dh / 2, dw, dh);
      cropCtx.restore();
    }
    cropCtx.fillStyle = "rgba(10, 12, 10, 0.55)";
    cropCtx.beginPath();
    cropCtx.rect(0, 0, w, h);
    cropCtx.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2, true);
    cropCtx.fill();
    cropCtx.strokeStyle = "#f4f1ea";
    cropCtx.lineWidth = 3;
    cropCtx.beginPath();
    cropCtx.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2);
    cropCtx.stroke();
    cropCtx.strokeStyle = "rgba(208, 24, 40, 0.9)";
    cropCtx.lineWidth = 2;
    cropCtx.strokeRect(w * 0.14, h * 0.14, w * 0.72, h * 0.72);
  };

  const refreshPreview = (): void => {
    drawCropEditor();
    drawCharacterPreview(previewCtx, preview.width, preview.height, { profile: workingProfile(), image: workingImage });
  };

  void santaHatReady.then(() => {
    if (backdrop.classList.contains("open")) refreshPreview();
  });

  const fill = (profile: ResolvedProfile, image: HTMLImageElement | null): void => {
    base = profile;
    workingImage = image;
    workingFaceUrl = profile.faceUrl;
    nameInput.value = profile.name;
    zoom = profile.zoom;
    offsetX = profile.offsetX;
    offsetY = profile.offsetY;
    rotation = profile.rotation ?? 0;
    sourceImage = image;
    sourceUrl = profile.faceUrl;
    zoomInput.value = String(zoom);
    rotateInput.value = String(rotation);
    refreshPreview();
  };

  const close = (): void => {
    backdrop.classList.remove("open");
    // Discard unsaved edits in the live preview.
    onChange(face.profile, face.image);
  };

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    workingImage = await readFileAsImage(file);
    workingFaceUrl = workingImage.src;
    sourceImage = workingImage;
    sourceUrl = workingFaceUrl;
    offsetX = 0;
    offsetY = 0;
    zoom = 1.15;
    rotation = 0;
    zoomInput.value = String(zoom);
    rotateInput.value = "0";
    refreshPreview();
  });

  cropCanvas.addEventListener("pointerdown", (event) => {
    if (!workingImage) return;
    cropCanvas.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, ox: offsetX, oy: offsetY };
  });
  cropCanvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const rect = cropCanvas.getBoundingClientRect();
    const sx = cropCanvas.width / rect.width;
    const sy = cropCanvas.height / rect.height;
    offsetX = Math.max(-80, Math.min(80, drag.ox + ((event.clientX - drag.x) * sx * 220) / cropCanvas.width));
    offsetY = Math.max(-80, Math.min(80, drag.oy + ((event.clientY - drag.y) * sy * 220) / cropCanvas.height));
    refreshPreview();
  });
  const endDrag = (): void => {
    drag = null;
  };
  cropCanvas.addEventListener("pointerup", endDrag);
  cropCanvas.addEventListener("pointercancel", endDrag);
  cropCanvas.addEventListener(
    "wheel",
    (event) => {
      if (!workingImage) return;
      event.preventDefault();
      zoom = Math.min(2.6, Math.max(0.6, zoom + (event.deltaY < 0 ? 0.06 : -0.06)));
      refreshPreview();
    },
    { passive: false },
  );

  zoomInput.addEventListener("input", () => {
    zoom = Number(zoomInput.value);
    refreshPreview();
  });
  rotateInput.addEventListener("input", () => {
    rotation = Number(rotateInput.value);
    refreshPreview();
  });

  backdrop.addEventListener("click", async (event) => {
    const target = event.target as HTMLElement;
    if (target === backdrop) {
      close();
      return;
    }
    const action = target.closest<HTMLElement>("[data-act]")?.dataset.act;
    if (action === "close") close();
    if (action === "rot-left" || action === "rot-right") {
      rotation += action === "rot-left" ? -90 : 90;
      if (rotation > 180) rotation -= 360;
      if (rotation < -180) rotation += 360;
      rotateInput.value = String(rotation);
      refreshPreview();
    }
    if (action === "save") {
      const name = nameInput.value.trim();
      const title = titleForName(name, currentLang);
      const profile: ResolvedProfile = {
        ...workingProfile(),
        source: "local",
        giftMode: false,
        id: "local",
        title,
      };
      // Bake zoom/offset/rotation into the saved avatar data URL; keep the source photo
      // so reopening the editor still allows adjusting the original.
      let bakedUrl: string | null = sourceUrl;
      let bakedImage: HTMLImageElement | null = sourceImage;
      if (sourceImage) {
        try {
          bakedUrl = bakeCroppedFace(sourceImage, zoom, offsetX, offsetY, rotation);
          bakedImage = await loadImage(bakedUrl);
        } catch {
          bakedUrl = sourceUrl;
          bakedImage = sourceImage;
        }
      }
      const payload: LocalCustomization = {
        faceDataUrl: bakedUrl,
        title,
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        slug: "",
        name,
      };
      try {
        saveCustomization(payload);
      } catch {
        // Storage may be full or blocked; still apply for this session.
      }
      const applied: ResolvedProfile = { ...profile, faceUrl: bakedUrl, zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
      base = applied;
      workingImage = bakedImage;
      workingFaceUrl = bakedUrl;
      onChange(applied, bakedImage);
      backdrop.classList.remove("open");
    }
  });

  const setLang = (lang: Lang): void => {
    currentLang = lang;
    const tr = STRINGS[lang];
    const titleEl = backdrop.querySelector<HTMLElement>("#gift-title");
    if (titleEl) titleEl.textContent = tr.modalTitle;
    const closeBtn = backdrop.querySelector<HTMLButtonElement>(".modal-x");
    if (closeBtn) closeBtn.setAttribute("aria-label", tr.modalClose);
    const lblName = backdrop.querySelector<HTMLLabelElement>('label[for="gift-name"]');
    if (lblName) lblName.textContent = tr.modalName;
    nameInput.placeholder = tr.modalNamePlaceholder;
    const lblFile = backdrop.querySelector<HTMLLabelElement>('label[for="gift-file"]');
    if (lblFile) lblFile.textContent = tr.modalPhoto;
    const lblZoom = backdrop.querySelector<HTMLLabelElement>('label[for="gift-zoom"]');
    if (lblZoom) lblZoom.textContent = tr.modalZoom;
    const lblRot = backdrop.querySelector<HTMLLabelElement>('label[for="gift-rotate"]');
    if (lblRot) lblRot.textContent = tr.modalRotate;
    const hintEl = backdrop.querySelector<HTMLElement>(".hint");
    if (hintEl) hintEl.textContent = tr.modalHint;
    const saveBtn = backdrop.querySelector<HTMLButtonElement>(".save-btn");
    if (saveBtn) saveBtn.textContent = tr.modalSave;
    const privEl = backdrop.querySelector<HTMLElement>(".privacy-note");
    if (privEl) privEl.textContent = tr.modalPrivacy;
  };

  return {
    open: () => {
      fill(face.profile, face.image);
      backdrop.classList.add("open");
    },
    close,
    syncFromProfile: fill,
    setLang,
  };
}
