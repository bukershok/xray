import { describe, expect, it } from 'vitest';
import { isPrivateHost, isPrivateIp } from './private-address';

const hostOf = (url: string) => new URL(url).hostname;

describe('isPrivateHost', () => {
  it.each([
    'http://localhost:4100/',
    'http://localhost./',
    'http://app.localhost/',
    'http://printer.local/',
    'http://127.0.0.1/',
    'http://127.1/', // the URL parser turns this into 127.0.0.1
    'http://0x7f.1/',
    'http://2130706433/',
    'http://0.0.0.0/',
    'http://[::1]/',
    'http://[::]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:10.0.0.1]/',
    'http://[fd12:3456::1]/',
    'http://[fe80::1]/',
    'http://10.1.2.3/',
    'http://172.16.0.1/',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data',
    'http://100.64.0.1/',
    'http://db.internal/',
  ])('blocks %s', (url) => {
    expect(isPrivateHost(hostOf(url))).toBe(true);
  });

  it.each([
    'https://example.com/',
    'https://8.8.8.8/',
    'https://172.32.0.1/',
    'https://192.169.0.1/',
    'https://100.128.0.1/',
    'https://[2606:4700::1111]/',
    'https://[::ffff:8.8.8.8]/',
    'https://localhost.example.com/',
  ])('allows %s', (url) => {
    expect(isPrivateHost(hostOf(url))).toBe(false);
  });
});

describe('isPrivateIp', () => {
  it('judges resolved addresses, so a public name that points inside is caught', () => {
    expect(isPrivateIp('10.0.0.5')).toBe(true);
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('93.184.216.34')).toBe(false);
    expect(isPrivateIp('not an ip')).toBe(false);
  });
});
