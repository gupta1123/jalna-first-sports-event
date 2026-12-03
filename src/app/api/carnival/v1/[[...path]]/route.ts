import { forwardCarnivalRequest } from "@/lib/carnival/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(
  request: Request,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path = [] } = await context.params;
  const baseURL =
    process.env.CARNIVAL_API_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    "https://jalnafirst-d1c348495722.herokuapp.com";
  return forwardCarnivalRequest(request, path, baseURL);
}

export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as PUT,
  handle as DELETE,
};
