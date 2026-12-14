import { afterEach, describe, expect, it } from 'vitest';
import { GET } from '../app/.well-known/assetlinks.json/route';

describe('Digital Asset Links endpoint', () => {
  const prevEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it('publishes independent statements for both org.babarcommunity.member and org.babarcommunity.admin', async () => {
    process.env.ANDROID_MEMBER_PACKAGE_NAME = 'org.babarcommunity.member';
    process.env.ANDROID_MEMBER_SHA256_FINGERPRINTS =
      'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
    process.env.ANDROID_ADMIN_PACKAGE_NAME = 'org.babarcommunity.admin';
    process.env.ANDROID_ADMIN_SHA256_FINGERPRINTS =
      '11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00';

    const res = await GET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as Array<{
      relation: string[];
      target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
    }>;

    expect(json).toHaveLength(2);
    expect(json[0].target).toEqual({
      namespace: 'android_app',
      package_name: 'org.babarcommunity.member',
      sha256_cert_fingerprints: [process.env.ANDROID_MEMBER_SHA256_FINGERPRINTS],
    });
    expect(json[1].target).toEqual({
      namespace: 'android_app',
      package_name: 'org.babarcommunity.admin',
      sha256_cert_fingerprints: [process.env.ANDROID_ADMIN_SHA256_FINGERPRINTS],
    });
  });

  it('defaults to the verified Member and Admin release fingerprints when env overrides are unset', async () => {
    delete process.env.ANDROID_MEMBER_SHA256_FINGERPRINTS;
    delete process.env.ANDROID_ADMIN_SHA256_FINGERPRINTS;
    delete process.env.ANDROID_SHA256_FINGERPRINTS;

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    const json = (await res.json()) as Array<{
      relation: string[];
      target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
    }>;

    expect(json).toHaveLength(2);
    expect(json[0].target.package_name).toBe('org.babarcommunity.member');
    expect(json[0].target.sha256_cert_fingerprints).toEqual([
      '14:1B:42:CD:5E:BD:58:3E:F7:63:C8:51:B4:D6:AA:CE:BA:4B:B4:84:53:42:D8:43:FA:A5:D2:3C:22:F6:39:43',
    ]);
    expect(json[1].target.package_name).toBe('org.babarcommunity.admin');
    expect(json[1].target.sha256_cert_fingerprints).toEqual([
      '8D:CA:7B:41:91:C3:DB:C0:7F:69:49:CD:C5:E3:A2:08:39:DD:7E:37:DF:47:86:B2:BE:A2:49:DF:AD:40:83:E9',
    ]);
  });
});
