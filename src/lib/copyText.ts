/**
 * Copy text in the same user-gesture turn (needed before opening another app).
 * iOS Safari often blocks navigator.clipboard, so fall back to execCommand.
 */
export function copyTextSync(text: string): boolean {
  const value = text.trim();
  if (!value || typeof document === "undefined") return false;

  const ta = document.createElement("textarea");
  ta.value = value;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.width = "1px";
  ta.style.height = "1px";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

export async function copyText(text: string): Promise<boolean> {
  const value = text.trim();
  if (!value) return false;
  if (copyTextSync(value)) return true;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
