import { NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

export const dynamic = 'force-dynamic';

let cachedServerBuildId: string | null = null;

function readServerBuildId(): string {
  if (cachedServerBuildId) return cachedServerBuildId;

  const envDeploymentId =
    process.env.VERCEL_DEPLOYMENT_ID?.trim() ||
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.RENDER_GIT_COMMIT?.trim();
  if (envDeploymentId) {
    cachedServerBuildId = envDeploymentId;
    return cachedServerBuildId;
  }

  try {
    const buildIdPath = path.join(process.cwd(), '.next', 'BUILD_ID');
    if (fs.existsSync(buildIdPath)) {
      const content = fs.readFileSync(buildIdPath, 'utf8').trim();
      if (content) {
        cachedServerBuildId = content;
        return cachedServerBuildId;
      }
    }
  } catch {
    // Fallback below if BUILD_ID file is unavailable
  }

  cachedServerBuildId = process.env.NEXT_PUBLIC_APP_VERSION?.trim() || 'dev';
  return cachedServerBuildId;
}

export async function GET() {
  const buildId = readServerBuildId();
  const version = process.env.NEXT_PUBLIC_APP_VERSION?.trim() || '1.0.0';

  return NextResponse.json(
    {
      buildId,
      version,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      },
    },
  );
}
