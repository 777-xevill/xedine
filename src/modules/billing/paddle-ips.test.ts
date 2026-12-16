import { describe, expect, it } from 'vitest';
import { callerIp, ipInCidrs } from './paddle-ips';

describe('ipInCidrs', () => {
  const list = ['34.237.3.244/32', '35.155.119.135/32'];

  it('matches an exact /32 address and nothing next to it', () => {
    expect(ipInCidrs('34.237.3.244', list)).toBe(true);
    expect(ipInCidrs('34.237.3.245', list)).toBe(false);
    expect(ipInCidrs('34.237.3.243', list)).toBe(false);
  });

  it('matches inside a wider block and counts a bare address as /32', () => {
    expect(ipInCidrs('10.1.2.200', ['10.1.2.0/24'])).toBe(true);
    expect(ipInCidrs('10.1.3.1', ['10.1.2.0/24'])).toBe(false);
    expect(ipInCidrs('1.2.3.4', ['1.2.3.4'])).toBe(true);
  });

  it('refuses anything that is not a plain IPv4 address or a sane block', () => {
    expect(ipInCidrs('', list)).toBe(false);
    expect(ipInCidrs('2001:db8::1', list)).toBe(false);
    expect(ipInCidrs('999.1.1.1', list)).toBe(false);
    expect(ipInCidrs('34.237.3.244', ['34.237.3.244/40'])).toBe(false);
    expect(ipInCidrs('34.237.3.244', [])).toBe(false);
  });
});

describe('callerIp', () => {
  it('prefers Cloudflare’s header, then the first forwarded address, else nothing', () => {
    expect(callerIp(new Headers({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe(
      '1.1.1.1',
    );
    expect(callerIp(new Headers({ 'x-forwarded-for': '2.2.2.2, 3.3.3.3' }))).toBe('2.2.2.2');
    expect(callerIp(new Headers())).toBeNull();
  });
});
