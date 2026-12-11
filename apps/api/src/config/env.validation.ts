const PLACEHOLDER_PATTERNS = ['change-me', 'dev-signed-url-secret', 'example', 'your-domain'];

function hasPlaceholder(val: string): boolean {
  const lower = val.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((p) => lower.includes(p));
}

export function validateEnvironment(config: Record<string, unknown>): Record<string, unknown> {
  const nodeEnv = String(config.NODE_ENV || process.env.NODE_ENV || 'development').trim();
  if (nodeEnv !== 'production') {
    return config;
  }

  const errors: string[] = [];
  const getStr = (k: string): string => String(config[k] ?? process.env[k] ?? '').trim();

  const dbUrl = getStr('DATABASE_URL');
  if (!dbUrl || (!dbUrl.startsWith('postgresql://') && !dbUrl.startsWith('postgres://'))) {
    errors.push('DATABASE_URL must be a valid PostgreSQL connection string in production.');
  }

  const jwtAccess = getStr('JWT_ACCESS_SECRET');
  const jwtRefresh = getStr('JWT_REFRESH_SECRET');
  if (jwtAccess.length < 32 || hasPlaceholder(jwtAccess)) {
    errors.push('JWT_ACCESS_SECRET must be at least 32 characters and non-placeholder in production.');
  }
  if (jwtRefresh.length < 32 || hasPlaceholder(jwtRefresh)) {
    errors.push('JWT_REFRESH_SECRET must be at least 32 characters and non-placeholder in production.');
  }
  if (jwtAccess && jwtRefresh && jwtAccess === jwtRefresh) {
    errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct.');
  }

  const signedSecret = getStr('SIGNED_URL_SECRET');
  if (signedSecret.length < 24 || hasPlaceholder(signedSecret)) {
    errors.push('SIGNED_URL_SECRET must be at least 24 characters and non-default in production.');
  }

  const allowHttp = getStr('ALLOW_HTTP_IN_PROD') === 'true';
  const appUrl = getStr('APP_URL_PRODUCTION') || getStr('APP_URL');
  const apiUrl = getStr('API_URL_PRODUCTION') || getStr('API_URL');
  if (!appUrl || (!allowHttp && !appUrl.startsWith('https://'))) {
    errors.push('APP_URL (or APP_URL_PRODUCTION) must be an https:// origin in production.');
  }
  if (!apiUrl || (!allowHttp && !apiUrl.startsWith('https://'))) {
    errors.push('API_URL (or API_URL_PRODUCTION) must be an https:// origin in production.');
  }

  const corsOrigins = getStr('CORS_ORIGINS');
  if (!corsOrigins || corsOrigins.split(',').some((o) => o.trim() === '*')) {
    errors.push('CORS_ORIGINS must specify explicit allowed origins (no wildcard *) in production.');
  }

  const allowDevOutbox = getStr('ALLOW_DEV_OUTBOX') === 'true';
  if (!allowDevOutbox) {
    if (!getStr('SMTP_HOST') || !getStr('SMTP_USER') || !getStr('SMTP_PASS')) {
      errors.push('SMTP_HOST, SMTP_USER, and SMTP_PASS are required in production.');
    }
  }

  const allowLocalStorage = getStr('ALLOW_LOCAL_STORAGE_IN_PROD') === 'true';
  if (!allowLocalStorage) {
    const storageDriver = getStr('STORAGE_DRIVER').toLowerCase();
    if (storageDriver === 'cloudinary') {
      const cloudName = getStr('CLOUDINARY_CLOUD_NAME');
      const apiKey = getStr('CLOUDINARY_API_KEY');
      const apiSecret = getStr('CLOUDINARY_API_SECRET');
      if (
        !cloudName ||
        !apiKey ||
        !apiSecret ||
        hasPlaceholder(cloudName) ||
        hasPlaceholder(apiKey) ||
        hasPlaceholder(apiSecret)
      ) {
        errors.push(
          'STORAGE_DRIVER=cloudinary with non-placeholder CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET is required in production.',
        );
      }
    } else if (storageDriver === 's3') {
      if (
        !getStr('S3_BUCKET') ||
        !getStr('S3_ACCESS_KEY_ID') ||
        !getStr('S3_SECRET_ACCESS_KEY')
      ) {
        errors.push(
          'STORAGE_DRIVER=s3 with S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY is required in production.',
        );
      }
    } else {
      errors.push(
        'STORAGE_DRIVER must be "cloudinary" or "s3" with valid provider credentials in production (local disk storage is disabled).',
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid production environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return config;
}
