import { STRINGS, type Lang } from "../i18n";

export function mountFullscreenHint(root: HTMLElement, returnFocus: HTMLElement) {
  const backdrop = document.createElement("div");
  backdrop.id = "ios-fullscreen-hint";
  backdrop.className = "ios-fs-backdrop";
  backdrop.innerHTML = `
    <div class="ios-fs-dialog" role="dialog" aria-modal="true" aria-labelledby="ios-fs-title" aria-describedby="ios-fs-steps ios-fs-note">
      <h2 id="ios-fs-title"></h2>
      <p id="ios-fs-steps"></p>
      <p id="ios-fs-note"></p>
      <button type="button" class="ios-fs-close"></button>
    </div>
  `;
  root.appendChild(backdrop);

  const title = backdrop.querySelector<HTMLElement>("#ios-fs-title")!;
  const steps = backdrop.querySelector<HTMLElement>("#ios-fs-steps")!;
  const note = backdrop.querySelector<HTMLElement>("#ios-fs-note")!;
  const closeButton = backdrop.querySelector<HTMLButtonElement>(".ios-fs-close")!;
  const isOpen = (): boolean => backdrop.classList.contains("open");

  const close = (): void => {
    backdrop.classList.remove("open");
    returnFocus.focus({ preventScroll: true });
  };

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop || event.target === closeButton) close();
  });

  window.addEventListener(
    "keydown",
    (event) => {
      if (!isOpen()) return;
      // Keep keyboard input inside the dialog while it is open.
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Tab") {
        event.preventDefault();
        closeButton.focus({ preventScroll: true });
      } else if (event.key === " " || event.key === "Enter") {
        if (event.target === closeButton) {
          event.preventDefault();
          close();
        }
      }
      event.stopImmediatePropagation();
    },
    true,
  );

  return {
    open: (lang: Lang): void => {
      setLang(lang);
      backdrop.classList.add("open");
      closeButton.focus({ preventScroll: true });
    },
    setLang,
  };

  function setLang(lang: Lang): void {
    const tr = STRINGS[lang];
    title.textContent = tr.iosFsTitle;
    steps.textContent = tr.iosFsSteps;
    note.textContent = tr.iosFsNote;
    closeButton.textContent = tr.iosFsClose;
  }
}
