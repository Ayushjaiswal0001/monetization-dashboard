import { lookup } from 'node:dns/promises';
import type { IncomingMessage } from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import type { LookupAddress } from 'node:dns';
import type { LookupFunction } from 'node:net';
import { validatePublicMediaUrl } from './media-format';

function ipv4IsPublic(address: string): boolean {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || b === 168)) return false;
  if (a === 192 && b === 0 && c === 2) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a === 255) return false;
  return true;
}

function ipv6Groups(address: string): number[] | null {
  let value = address.toLowerCase().split('%')[0];
  if (value.includes('.')) {
    const lastColon = value.lastIndexOf(':');
    if (lastColon < 0 || !ipv4IsValid(value.slice(lastColon + 1))) return null;
    const octets = value.slice(lastColon + 1).split('.').map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    value = `${value.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = value.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const parse = (group: string) => /^[0-9a-f]{1,4}$/.test(group) ? Number.parseInt(group, 16) : null;
  const leftGroups = left.map(parse);
  const rightGroups = right.map(parse);
  if (leftGroups.includes(null) || rightGroups.includes(null)) return null;

  let groups: Array<number | null>;
  if (halves.length === 1) {
    if (leftGroups.length !== 8) return null;
    groups = leftGroups;
  } else {
    const zeros = 8 - leftGroups.length - rightGroups.length;
    if (zeros < 1) return null;
    groups = [...leftGroups, ...Array(zeros).fill(0), ...rightGroups];
  }
  return groups.length === 8 ? groups as number[] : null;
}

function ipv4IsValid(address: string): boolean {
  return isIP(address) === 4;
}

/** Returns true only for globally routable unicast IPv4/IPv6 addresses. */
export function isPublicIpAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return ipv4IsPublic(address);
  if (family !== 6) return false;

  const groups = ipv6Groups(address);
  if (!groups) return false;
  // IPv4-mapped IPv6 addresses inherit the embedded IPv4 classification.
  if (groups.slice(0, 5).every(group => group === 0) && groups[5] === 0xffff) {
    const a = groups[6] >> 8;
    const b = groups[6] & 0xff;
    const c = groups[7] >> 8;
    const d = groups[7] & 0xff;
    return ipv4IsPublic(`${a}.${b}.${c}.${d}`);
  }

  // Accept only global-unicast 2000::/3; reject documentation and tunnel ranges.
  if ((groups[0] & 0xe000) !== 0x2000) return false;
  if (groups[0] === 0x2001 && (groups[1] <= 0x01ff || groups[1] === 0x0db8)) return false;
  if (groups[0] === 0x2002) return false; // 6to4 embeds an IPv4 destination.
  if (groups[0] === 0x3fff && groups[1] <= 0x0fff) return false; // IPv6 documentation range.
  return true;
}

async function resolvePublicAddresses(hostname: string, timeoutMs: number): Promise<LookupAddress[]> {
  if (isIP(hostname)) throw new Error('IP literal media hosts are not allowed.');
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const records = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Media host DNS lookup timed out.')), timeoutMs);
      })
    ]);
    if (records.length === 0 || records.some(record => !isPublicIpAddress(record.address))) {
      throw new Error('Media host does not resolve exclusively to public IP addresses.');
    }
    return records;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

/**
 * Opens a direct HTTPS connection to a pre-resolved public IP. Redirects are
 * not followed, and the TLS SNI/Host remain the validated hostname. This
 * prevents DNS rebinding and redirect-based SSRF when the publisher fetches
 * media from the schedule database.
 */
export async function requestPublicMedia(
  value: unknown,
  timeoutMs = 60_000
): Promise<IncomingMessage> {
  const check = validatePublicMediaUrl(value);
  if (!check.ok || !check.url) throw new Error(`Invalid public media URL (${check.reason || 'invalid_url'}).`);
  const url = check.url;
  if (url.port && url.port !== '443') throw new Error('Non-standard HTTPS ports are not allowed for media URLs.');
  const addresses = await resolvePublicAddresses(url.hostname, timeoutMs);

  return new Promise((resolve, reject) => {
    let settled = false;
    const pinnedLookup = ((
      _hostname: string,
      options: { all?: boolean },
      callback: (...args: any[]) => void
    ) => {
      if (options?.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    }) as LookupFunction;

    const request = https.request({
      protocol: 'https:',
      hostname: url.hostname,
      port: url.port ? Number(url.port) : 443,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      agent: false,
      servername: url.hostname,
      lookup: pinnedLookup
    }, response => {
      settled = true;
      resolve(response);
    });

    request.setTimeout(timeoutMs, () => request.destroy(new Error('Media request timed out.')));
    request.once('error', error => {
      if (!settled) reject(error);
    });
    request.end();
  });
}
