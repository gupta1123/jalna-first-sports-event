import { NextResponse } from "next/server";

export async function POST() {
  const res = new NextResponse(null, {
    status: 303,
    headers: { Location: "/login" },
  });
  // Clear auth cookie
  res.cookies.set("ss_token", "", { maxAge: 0, path: "/" });
  return res;
}
