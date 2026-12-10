const API_ROOT = "/api/carnival/v1";
const actions = new Set([
  "register",
  "createPaymentOrder",
  "verifyPayment",
  "refreshPayment",
  "adminData",
  "settings",
  "categoryRules",
  "reviewDocument",
  "reviewRegistration",
  "editRoster",
  "withdraw",
  "auditLogs",
  "draw",
  "schedule",
  "result",
  "publish",
  "clearDraw",
  "redraw",
  "swapEntrants",
  "matchTime",
  "eventStage",
  "eventSchedule",
  "sportSave",
  "categorySave",
  "tournamentSettings",
]);
const protectedRoots = new Set([
  "me",
  "contact-relationships",
  "registration-policy",
  "athletes",
  "photos",
  "age-proofs",
  "guardian-consents",
]);
const MAX_BODY_BYTES = 12 * 1024 * 1024;

function jsonError(error: string, status: number) {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function forwardCarnivalRequest(
  request: Request,
  path: string[],
  baseURL: string,
): Promise<Response> {
  if (
    path.some(
      (part) =>
        !part ||
        part.includes("/") ||
        part.includes("\\") ||
        part === "." ||
        part === "..",
    )
  )
    return jsonError("Something went wrong with that request. Please refresh and try again.", 400);
  if (path.length && !protectedRoots.has(path[0]) && path[0] !== "sports")
    return jsonError("That page or item could not be found.", 404);
  const incoming = new URL(request.url);
  const isRead = request.method === "GET" || request.method === "HEAD";
  const origin = request.headers.get("origin");
  // Next can canonicalize request.url to localhost even for 127.0.0.1.
  // Match the browser Origin to the actual request Host, not the internal URL.
  const host = request.headers.get("host") ?? incoming.host;
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    .trim();
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? `${forwardedProtocol}:`
      : incoming.protocol;
  let expectedOrigin = incoming.origin;
  try {
    expectedOrigin = new URL(`${protocol}//${host}`).origin;
  } catch {
    return jsonError("Something went wrong with that request. Please refresh and try again.", 400);
  }
  if (!isRead && origin && origin !== expectedOrigin)
    return jsonError("Something went wrong with that request. Please refresh and try again.", 403);
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("ss_token="));
  let token = "";
  try {
    token = cookie ? decodeURIComponent(cookie.slice("ss_token=".length)) : "";
  } catch {
    return jsonError("Please sign in again.", 401);
  }
  const needsAuth =
    !isRead ||
    protectedRoots.has(path[0]) ||
    incoming.searchParams.has("document") ||
    incoming.searchParams.has("photo");
  if (needsAuth && !token)
    return jsonError("Sign in with your My Jalna account to continue.", 401);
  const headers = new Headers({
    Accept: request.headers.get("accept") ?? "application/json",
  });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body: ArrayBuffer | undefined;
  if (!isRead) {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_BODY_BYTES)
      return jsonError("Upload must be smaller than 12 MB.", 413);
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES)
      return jsonError("Upload must be smaller than 12 MB.", 413);
    const contentType =
      request.headers.get("content-type") ?? "application/json";
    if (
      !contentType.startsWith("application/json") &&
      !contentType.startsWith("multipart/form-data;")
    )
      return jsonError("Something went wrong with that request. Please refresh and try again.", 415);
    headers.set("Content-Type", contentType);
    if (!path.length && contentType.startsWith("application/json")) {
      try {
        const data = JSON.parse(new TextDecoder().decode(body));
        if (!actions.has(data.action))
          return jsonError("Something went wrong with that request. Please refresh and try again.", 400);
      } catch {
        return jsonError("Something went wrong with that request. Please refresh and try again.", 400);
      }
    }
  }
  let target: URL;
  try {
    target = new URL(
      `${baseURL.replace(/\/$/, "")}${API_ROOT}${path.length ? "/" + path.map(encodeURIComponent).join("/") : ""}`,
    );
    target.search = incoming.search;
    if (!["http:", "https:"].includes(target.protocol))
      return jsonError("Sports Fest isn't available right now. Please try again shortly.", 503);
  } catch {
    return jsonError("Sports Fest isn't available right now. Please try again shortly.", 503);
  }
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(45_000),
    });
    const responseHeaders = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of ["content-type", "content-disposition"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get("location");
      if (!location || !location.startsWith("https://"))
        return jsonError("That file could not be opened. Please try again.", 502);
      responseHeaders.set("Location", location);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return jsonError(
      "The Sports Fest service could not be reached. Your changes have not been confirmed; refresh before retrying.",
      502,
    );
  }
}
