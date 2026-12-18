/**
 * After a focused input closes on iOS Safari, the page can stay visually
 * zoomed. Blur the field and briefly pin maximum-scale to snap back.
 */
export function resetIosViewportAfterKeyboard() {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const active = document.activeElement;
  if (active instanceof HTMLElement) active.blur();

  const scale = window.visualViewport?.scale ?? 1;
  if (scale <= 1.01) {
    // Still nudge layout so fixed chrome / globe resize correctly after keyboard.
    window.dispatchEvent(new Event("resize"));
    return;
  }

  const meta = document.querySelector('meta[name="viewport"]');
  if (!(meta instanceof HTMLMetaElement)) return;

  const previous = meta.content;
  meta.content =
    "width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover";

  window.setTimeout(() => {
    meta.content =
      previous ||
      "width=device-width, initial-scale=1.0, viewport-fit=cover";
    window.dispatchEvent(new Event("resize"));
  }, 50);
}
