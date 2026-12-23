import {
  createBlockedResponse,
  extractClientIp,
  isAnthropicRequest,
} from "./edge/block-anthropic.ts";

// Skip static assets and /robots.txt to minimize edge invocations and let crawlers read robots.txt
export const config = {
  matcher: [
    "/((?!assets/|robots\\.txt$|manifest\\.json$|heartbeat\\.png$|favicon\\.ico$|.*\\.(?:css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)$).*)",
  ],
};

export default function middleware(request: Request): Response {
  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent");

  if (isAnthropicRequest(ip, userAgent)) {
    return createBlockedResponse();
  }

  // Instruct Vercel's routing layer to continue to the underlying static asset
  return new Response(null, {
    headers: { "x-middleware-next": "1" },
  });
}
