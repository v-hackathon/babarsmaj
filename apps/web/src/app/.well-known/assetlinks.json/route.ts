import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const DEFAULT_MEMBER_RELEASE_FINGERPRINT =
  '14:1B:42:CD:5E:BD:58:3E:F7:63:C8:51:B4:D6:AA:CE:BA:4B:B4:84:53:42:D8:43:FA:A5:D2:3C:22:F6:39:43';
const DEFAULT_ADMIN_RELEASE_FINGERPRINT =
  '8D:CA:7B:41:91:C3:DB:C0:7F:69:49:CD:C5:E3:A2:08:39:DD:7E:37:DF:47:86:B2:BE:A2:49:DF:AD:40:83:E9';

function parseFingerprints(raw?: string): string[] {
  return (raw || '')
    .split(',')
    .map((fp) => fp.trim().toUpperCase())
    .filter(Boolean);
}

/**
 * Digital Asset Links endpoint for Member & Admin Android Trusted Web Activity (TWA) apps.
 * Supports independent production signing fingerprints for both application IDs:
 * - ANDROID_MEMBER_PACKAGE_NAME / ANDROID_MEMBER_SHA256_FINGERPRINTS
 * - ANDROID_ADMIN_PACKAGE_NAME / ANDROID_ADMIN_SHA256_FINGERPRINTS
 */
export async function GET() {
  const legacyPkg = process.env.ANDROID_PACKAGE_NAME?.trim();
  const legacyFps = parseFingerprints(process.env.ANDROID_SHA256_FINGERPRINTS);

  const memberPkg =
    process.env.ANDROID_MEMBER_PACKAGE_NAME?.trim() || 'org.babarcommunity.member';
  const memberFps = parseFingerprints(process.env.ANDROID_MEMBER_SHA256_FINGERPRINTS);

  const adminPkg =
    process.env.ANDROID_ADMIN_PACKAGE_NAME?.trim() || 'org.babarcommunity.admin';
  const adminFps = parseFingerprints(process.env.ANDROID_ADMIN_SHA256_FINGERPRINTS);

  const statements = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: memberPkg,
        sha256_cert_fingerprints:
          memberFps.length > 0
            ? memberFps
            : legacyFps.length > 0
              ? legacyFps
              : [DEFAULT_MEMBER_RELEASE_FINGERPRINT],
      },
    },
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: adminPkg,
        sha256_cert_fingerprints:
          adminFps.length > 0
            ? adminFps
            : legacyFps.length > 0
              ? legacyFps
              : [DEFAULT_ADMIN_RELEASE_FINGERPRINT],
      },
    },
  ];

  if (legacyPkg && legacyPkg !== memberPkg && legacyPkg !== adminPkg && legacyFps.length > 0) {
    statements.push({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: legacyPkg,
        sha256_cert_fingerprints: legacyFps,
      },
    });
  }

  return NextResponse.json(statements, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
