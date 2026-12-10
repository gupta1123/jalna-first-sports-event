import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  // With mock data there is no sign-in: the pretend backend answers every call.
  if (process.env.NEXT_PUBLIC_CARNIVAL_MOCK !== "1" && !request.cookies.get("ss_token")?.value) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/events/:path*", "/sports-fest/my-registrations/:path*"],
};
