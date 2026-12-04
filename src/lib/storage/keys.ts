/** `${ownerId}/${uuid}.ext` — never derived from the raw filename beyond a sanitised extension. */
export function makeObjectKey(ownerId: string, originalName: string): string {
  const base = originalName.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) : "";
  return `${ownerId}/${crypto.randomUUID()}${ext ? `.${ext}` : ""}`;
}
