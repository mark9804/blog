import {
  createBlockedResponse,
  isAnthropicRequest,
} from "../../edge/block-anthropic.ts";

interface NetlifyEdgeContext {
  ip?: string;
  next: () => Promise<Response>;
}

export default function handler(
  request: Request,
  context: NetlifyEdgeContext
): Response | Promise<Response> {
  const ip = context.ip ?? null;
  const userAgent = request.headers.get("user-agent");

  if (isAnthropicRequest(ip, userAgent)) {
    return createBlockedResponse();
  }

  return context.next();
}
