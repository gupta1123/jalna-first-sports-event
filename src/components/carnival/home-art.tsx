import type { ReactNode, SVGProps } from "react";

/*
 * Drawings made for the organizer home page. Lines take the text colour; `data-fill` shapes take the
 * accent of the card they sit in (see home-cards.module.css).
 */
function Art({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

const SPORTS: Record<string, ReactNode> = {
  cricket: (
    <>
      <path data-fill d="M30 5l8 8-17 20-8-8z" />
      <path d="M13 25l8 8-4 4-8-8zM13 33l-7 7" />
      <circle data-fill cx="36" cy="35" r="7" />
      <path d="M32 30c4 3 6 7 5 11" />
    </>
  ),
  football: (
    <>
      <circle cx="24" cy="24" r="18" />
      <path data-fill d="M24 16l8 6-3 9H19l-3-9z" />
      <path d="M24 16V6M32 22l9-4M29 31l6 8M19 31l-6 8M16 22l-9-4" />
    </>
  ),
  basketball: (
    <>
      <circle data-fill cx="24" cy="24" r="18" />
      <path d="M24 6v36M6 24h36M11 11c9 7 9 19 0 26M37 11c-9 7-9 19 0 26" />
    </>
  ),
  tennis: (
    <>
      <ellipse cx="19" cy="18" rx="11" ry="14" transform="rotate(-40 19 18)" />
      <path d="M13 12l12 13M19 9l10 11M9 18l11 11M12 24L27 11M17 29l12-11M27 27l5 4 10 11" />
      <circle data-fill cx="38" cy="12" r="6" />
      <path d="M34 8c1 4 4 7 8 7" />
    </>
  ),
  kho: (
    <>
      <path data-fill d="M7 6h5v36H7z" />
      <path d="M4 42h40" />
      <circle data-fill cx="33" cy="10" r="4.5" />
      <path d="M30 18l-7 11 9 4-2 9M23 29l-4 7-7 1M30 18l-9-1-5 6M30 18l5 7 8 1" />
    </>
  ),
  chess: (
    <>
      <path data-fill d="M17 37c0-8 9-9 9-16l-9 4-4-5 10-9 1-5 5 5c7 3 10 10 6 26z" />
      <path d="M12 43h26M15 37h22v6M27 17h.5" />
    </>
  ),
  archery: (
    <>
      <circle cx="21" cy="27" r="17" />
      <circle cx="21" cy="27" r="10" />
      <circle data-fill cx="21" cy="27" r="4" />
      <path d="M21 27L40 8M34 8h2V3M40 8v6h5M36 12V5l4-4M36 12h7l4-4" />
    </>
  ),
  tt: (
    <>
      <path data-fill d="M28 30c-6 5-15 3-19-3S6 12 13 8s17-1 20 7 0 12-5 15z" />
      <path d="M26 31l9 12 7-5-9-12" />
      <circle cx="40" cy="12" r="4" />
    </>
  ),
  badminton: (
    <>
      <path d="M14 30L8 8M20 28L24 6M26 31L40 14M8 8l16-2 16 8M12 19l22-2" />
      <path data-fill d="M12 32l14-4 4 6c-2 9-14 12-18-2z" />
    </>
  ),
  volleyball: (
    <>
      <circle data-fill cx="24" cy="24" r="18" />
      <path d="M24 24c-2-8 2-15 9-17M24 24c8-2 15 2 17 9M24 24c-5 7-12 9-18 6" />
    </>
  ),
  kabaddi: (
    <>
      <circle data-fill cx="14" cy="11" r="4.5" />
      <circle cx="35" cy="11" r="4.5" />
      <path d="M12 20l8 8 9-4M20 28l-6 14M20 28l7 7v8M37 20l-8 4-1 9M37 20l5 10-5 13" />
    </>
  ),
};

const FALLBACK = (
  <>
    <path data-fill d="M15 7h18v10a9 9 0 01-18 0z" />
    <path d="M15 11H8c0 6 3 9 8 9M33 11h7c0 6-3 9-8 9M24 26v10M16 42h16M18 36h12v6" />
  </>
);

export function SportArt({ icon, ...props }: SVGProps<SVGSVGElement> & { icon?: string }) {
  return <Art {...props}>{SPORTS[icon?.toLowerCase() ?? ""] ?? FALLBACK}</Art>;
}

/** Entry slips waiting for a stamp. */
export function CheckArt(props: SVGProps<SVGSVGElement>) {
  return (
    <Art {...props}>
      <path d="M13 9l-6 2 8 30 5-1" />
      <path d="M16 5h22v34H16z" />
      <path d="M21 13h12M21 19h12M21 25h6" />
      <circle data-fill cx="34" cy="34" r="10" />
      <path d="M30 34l3 3 6-6" />
    </Art>
  );
}

/** A form with its attachment still to come. */
export function DocumentArt(props: SVGProps<SVGSVGElement>) {
  return (
    <Art {...props}>
      <path d="M10 5h19l9 9v29H10zM29 5v9h9" />
      <path data-fill d="M16 23h16v13H16z" strokeDasharray="3 3" />
      <path d="M24 26v7M20.500 29.500h7" />
    </Art>
  );
}

/** A stack of coins with the rupee on top. */
export function FeeArt(props: SVGProps<SVGSVGElement>) {
  return (
    <Art {...props}>
      <path d="M6 30v5c0 3 6 5 12 5s12-2 12-5v-5M6 35v5c0 3 6 5 12 5s12-2 12-5v-5" />
      <ellipse cx="18" cy="30" rx="12" ry="5" />
      <circle data-fill cx="31" cy="17" r="13" />
      <path d="M26 11h10M26 15h10M28 11c7 0 7 8 0 8l6 6" />
    </Art>
  );
}
