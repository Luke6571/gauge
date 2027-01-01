/** Is someone writing here? Then plain keys belong to that box or the note. */
export function typing(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  return !!el.closest?.('[contenteditable="true"]');
}
