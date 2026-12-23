export declare const ANTHROPIC_CIDRS: readonly string[];
export declare const ANTHROPIC_UA_PATTERN: RegExp;

export declare function parseIPv4(ip: string): number | null;
export declare function parseIPv6(ip: string): bigint | null;
export declare function isAnthropicIp(
  rawIp: string | null | undefined
): boolean;
export declare function isAnthropicUserAgent(
  userAgent: string | null | undefined
): boolean;
export declare function isAnthropicRequest(
  ip: string | null | undefined,
  userAgent: string | null | undefined
): boolean;
export declare function extractClientIp(headers: Headers): string | null;
export declare function createBlockedResponse(): Response;
