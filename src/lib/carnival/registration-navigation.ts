const paths = {
  registrations: "/events/registrations",
  draws: "/events/draws",
  athletes: "/events/athletes",
} as const;

type ReviewSource = keyof typeof paths;
export type PageQuery = Record<string, string | string[] | undefined>;

export function queryText(query: PageQuery, key: string) {
  const value = query[key];
  return typeof value === "string" ? value : "";
}

export function queryPage(query: PageQuery) {
  const page = Number(queryText(query, "page"));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function organizerHref(source: ReviewSource, query: Record<string, string> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  return paths[source] + (params.size ? `?${params}` : "");
}

export function registrationReviewHref(id: string, back: string) {
  return `${paths.registrations}/${encodeURIComponent(id)}?${new URLSearchParams({ back })}`;
}

export function registrationReviewOrigin(back: string) {
  const [path] = back.split("?", 1);
  if (path === paths.draws) {
    // Older detail links skipped the list and only saved the selected draw category.
    const category = new URLSearchParams(back.slice(path.length + 1)).get("category") ?? "";
    return {
      source: "registrations",
      href: organizerHref("registrations", {
        drawCategory: category,
        sport: category.split("|")[0],
        category,
      }),
    } as const;
  }

  const source = path === paths.athletes ? "athletes" : "registrations";
  const params = new URLSearchParams(path === paths[source] ? back.slice(path.length + 1) : "");
  return {
    source,
    href: paths[source] + (params.size ? `?${params}` : ""),
  };
}

/**
 * Opens an entry to check, and keeps going through the entries still waiting after each decision.
 * `event` limits the run to one category; `done` is where to go when none are left (an organizer page).
 */
export function reviewQueueHref(id: string, options: { event?: string; done?: string } = {}) {
  const params = new URLSearchParams({ back: paths.registrations, queue: "1" });
  if (options.event) params.set("event", options.event);
  if (options.done?.startsWith("/events")) params.set("done", options.done);
  return `${paths.registrations}/${encodeURIComponent(id)}?${params}`;
}
