import { isPublicIpAddress } from '../lib/safe-media-fetch';

describe('isPublicIpAddress', () => {
  it('allows globally routable IPv4 and IPv6 addresses', () => {
    expect(isPublicIpAddress('8.8.8.8')).toBe(true);
    expect(isPublicIpAddress('1.1.1.1')).toBe(true);
    expect(isPublicIpAddress('2606:4700:4700::1111')).toBe(true);
    expect(isPublicIpAddress('2001:4860:4860::8888')).toBe(true);
  });

  it('rejects private, local, link-local, multicast, and reserved IPv4 addresses', () => {
    for (const address of [
      '0.0.0.0',
      '10.0.0.1',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.169.254',
      '172.16.0.1',
      '192.0.2.1',
      '192.168.1.1',
      '198.18.0.1',
      '198.51.100.1',
      '203.0.113.1',
      '224.0.0.1',
      '255.255.255.255'
    ]) {
      expect(isPublicIpAddress(address)).toBe(false);
    }
  });

  it('rejects loopback, private, mapped-private, documentation, and tunnelled IPv6', () => {
    for (const address of [
      '::',
      '::1',
      'fe80::1',
      'fc00::1',
      'fd12:3456::1',
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.1',
      '2001:db8::1',
      '2002:0808:0808::1',
      'ff02::1'
    ]) {
      expect(isPublicIpAddress(address)).toBe(false);
    }
  });

  it('rejects malformed addresses', () => {
    expect(isPublicIpAddress('example.com')).toBe(false);
    expect(isPublicIpAddress('999.1.1.1')).toBe(false);
    expect(isPublicIpAddress('2001:::1')).toBe(false);
  });
});
