// Anthropic source network prefixes synced from https://github.com/mark9804/robotic/blob/main/data/ips.txt
// Snapshot date: 2026-12-20 (ASNs: 4167, 60808, 399358, 400243, 401551 + published crawlers & services)
export const ANTHROPIC_CIDRS = [
  "34.152.124.140/32",
  "34.153.21.190/32",
  "34.162.27.34/32",
  "34.162.86.102/32",
  "34.162.90.102/32",
  "34.162.111.78/32",
  "34.162.153.71/32",
  "34.162.191.81/32",
  "34.162.230.222/32",
  "34.162.244.71/32",
  "34.186.252.4/32",
  "136.79.143.251/32",
  "136.83.20.215/32",
  "153.61.208.0/20",
  "160.79.104.0/21",
  "209.249.57.0/24",
  "216.73.216.0/22",
  "2607:6bc0::/48",
  "2607:6bc0:11::/48",
] as const;

export const ANTHROPIC_UA_PATTERN =
  /\b(?:ClaudeBot|Claude-User|Claude-SearchBot|Claude-Web|anthropic-ai)\b/i;

interface IPv4Rule {
  readonly network: number;
  readonly mask: number;
}

interface IPv6Rule {
  readonly network: bigint;
  readonly mask: bigint;
}

const IPV4_OCTET_RE = /^\d{1,3}$/;
const IPV6_GROUP_RE = /^[0-9a-fA-F]{1,4}$/;
const IPV6_ALL_ONES = (1n << 128n) - 1n;
const IPV4_MAPPED_PREFIX = 0xffffn;

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim();
  if (!ip) return null;

  // Unwrap bracketed IPv6 literals such as "[2607:6bc0::1]" or "[2607:6bc0::1]:443"
  if (ip.startsWith("[")) {
    const closeIdx = ip.indexOf("]");
    if (closeIdx === -1) return null;
    ip = ip.slice(1, closeIdx);
  }

  // Strip IPv6 zone index if present (e.g. "fe80::1%eth0")
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }

  // Strip ":port" from IPv4 literals (pure IPv6 always has at least two colons)
  if (ip.includes(".")) {
    const firstColon = ip.indexOf(":");
    if (firstColon !== -1 && ip.indexOf(":", firstColon + 1) === -1) {
      ip = ip.slice(0, firstColon);
    }
  }

  return ip || null;
}

export function parseIPv4(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;

  let value = 0;
  for (const part of parts) {
    if (!IPV4_OCTET_RE.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

export function parseIPv6(ip: string): bigint | null {
  if (!ip) return null;

  // Convert IPv4-embedded suffix (e.g. "::ffff:216.73.216.5") into two 16-bit hex groups
  let normalized = ip;
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    if (lastColon === -1) return null;
    const v4 = parseIPv4(normalized.slice(lastColon + 1));
    if (v4 === null) return null;
    const hi = (v4 >>> 16).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return null;

  let groups: string[];
  if (halves.length === 2) {
    const left = halves[0] ? halves[0].split(":") : [];
    const right = halves[1] ? halves[1].split(":") : [];
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  } else {
    groups = normalized.split(":");
    if (groups.length !== 8) return null;
  }

  let value = 0n;
  for (const group of groups) {
    if (!IPV6_GROUP_RE.test(group)) return null;
    value = (value << 16n) | BigInt(parseInt(group, 16));
  }
  return value;
}

const IPV4_RULES: IPv4Rule[] = [];
const IPV6_RULES: IPv6Rule[] = [];

// Pre-parse CIDR prefixes once at module load for O(n) zero-allocation checks per request
for (const cidr of ANTHROPIC_CIDRS) {
  const slashIdx = cidr.indexOf("/");
  if (slashIdx === -1) {
    throw new Error(`Invalid CIDR entry (missing prefix length): ${cidr}`);
  }
  const addr = cidr.slice(0, slashIdx);
  const bits = Number(cidr.slice(slashIdx + 1));

  if (addr.includes(":")) {
    const parsed = parseIPv6(addr);
    if (parsed === null || !Number.isInteger(bits) || bits < 0 || bits > 128) {
      throw new Error(`Invalid IPv6 CIDR entry: ${cidr}`);
    }
    const mask =
      bits === 0 ? 0n : IPV6_ALL_ONES ^ ((1n << BigInt(128 - bits)) - 1n);
    IPV6_RULES.push({ network: parsed & mask, mask });
  } else {
    const parsed = parseIPv4(addr);
    if (parsed === null || !Number.isInteger(bits) || bits < 0 || bits > 32) {
      throw new Error(`Invalid IPv4 CIDR entry: ${cidr}`);
    }
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    IPV4_RULES.push({ network: (parsed & mask) >>> 0, mask });
  }
}

function matchesIPv4(ipInt: number): boolean {
  for (const rule of IPV4_RULES) {
    if ((ipInt & rule.mask) >>> 0 === rule.network) return true;
  }
  return false;
}

export function isAnthropicIp(rawIp: string | null | undefined): boolean {
  const ip = normalizeIp(rawIp);
  if (!ip) return false;

  const v4 = parseIPv4(ip);
  if (v4 !== null) {
    return matchesIPv4(v4);
  }

  const v6 = parseIPv6(ip);
  if (v6 === null) return false;

  for (const rule of IPV6_RULES) {
    if ((v6 & rule.mask) === rule.network) return true;
  }

  // Handle IPv4-mapped IPv6 addresses (::ffff:0:0/96)
  if (v6 >> 32n === IPV4_MAPPED_PREFIX) {
    return matchesIPv4(Number(v6 & 0xffffffffn));
  }

  return false;
}

export function isAnthropicUserAgent(
  userAgent: string | null | undefined
): boolean {
  return Boolean(userAgent && ANTHROPIC_UA_PATTERN.test(userAgent));
}

export function isAnthropicRequest(
  ip: string | null | undefined,
  userAgent: string | null | undefined
): boolean {
  return isAnthropicUserAgent(userAgent) || isAnthropicIp(ip);
}

export function extractClientIp(headers: Headers): string | null {
  const raw =
    headers.get("x-vercel-forwarded-for") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for");
  if (!raw) return null;
  return raw.split(",")[0]?.trim() || null;
}

export function createBlockedResponse(): Response {
  return new Response("Forbidden\n", {
    status: 403,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
