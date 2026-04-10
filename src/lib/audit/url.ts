export function normalizeStoreUrl(input: string): string {
  const raw = input.trim();
  if (!raw) {
    throw new Error("Store URL is required");
  }
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const u = new URL(withProto);
  if (!u.hostname) {
    throw new Error("Invalid store URL");
  }
  u.hash = "";
  let href = u.toString();
  if (href.endsWith("/") && u.pathname !== "/") {
    href = href.slice(0, -1);
  }
  return href;
}

export function urlsMatch(a: string, b: string): boolean {
  try {
    return normalizeStoreUrl(a) === normalizeStoreUrl(b);
  } catch {
    return false;
  }
}
