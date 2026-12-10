import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Digital Asset Links endpoint for Android Trusted Web Activity (TWA).
 * Configure ANDROID_PACKAGE_NAME and ANDROID_SHA256_FINGERPRINTS in production env.
 */
export async function GET() {
  const packageName = process.env.ANDROID_PACKAGE_NAME || 'org.babarcommunity.app';
  const fingerprintsRaw =
    process.env.ANDROID_SHA256_FINGERPRINTS ||
    '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';

  const fingerprints = fingerprintsRaw
    .split(',')
    .map((fp) => fp.trim())
    .filter(Boolean);

  return NextResponse.json(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  );
}
