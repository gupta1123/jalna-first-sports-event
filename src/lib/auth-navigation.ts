const APP_ORIGIN = "https://sports.local";

/** Resume a sports page after login, or open the workspace for this account. */
export function loginDestination(nextPath: string | null, role?: string): string {
  if (
    nextPath?.startsWith("/") &&
    !nextPath.startsWith("//") &&
    !nextPath.includes("\\") &&
    !/[\u0000-\u0020\u007f]/.test(nextPath)
  ) {
    try {
      const url = new URL(nextPath, APP_ORIGIN);
      const isSportsPage = ["/sports-fest", "/events"].some(
        (root) => url.pathname === root || url.pathname.startsWith(`${root}/`),
      );
      if (url.origin === APP_ORIGIN && isSportsPage) {
        return url.pathname + url.search + url.hash;
      }
    } catch {
      // A malformed return address should not interrupt a successful login.
    }
  }

  return ["admin", "superadmin", "owner"].includes(role ?? "")
    ? "/events"
    : "/sports-fest";
}
