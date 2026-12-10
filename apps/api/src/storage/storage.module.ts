import {
  BadRequestException,
  Global,
  Injectable,
  Module,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB for images/docs
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB for approved videos

@Injectable()
export class StorageService {
  private readonly driver: 's3' | 'local';
  private readonly s3Client?: S3Client;
  private readonly bucket?: string;
  private readonly localRoot: string;
  private readonly signedUrlSecret: string;

  constructor(private readonly configService: ConfigService) {
    const s3Bucket = this.configService.get<string>('S3_BUCKET');
    const s3Endpoint = this.configService.get<string>('S3_ENDPOINT');
    this.driver =
      this.configService.get<string>('STORAGE_DRIVER') === 's3' && s3Bucket ? 's3' : 'local';
    if (
      process.env.NODE_ENV === 'production' &&
      this.driver !== 's3' &&
      process.env.ALLOW_LOCAL_STORAGE_IN_PROD !== 'true'
    ) {
      throw new Error(
        'STORAGE_DRIVER=s3 and S3_BUCKET are required in production. Local filesystem storage is disabled for private documents.',
      );
    }
    this.localRoot = path.resolve(
      this.configService.get<string>('LOCAL_STORAGE_PATH') || './storage/private',
    );
    const configuredSignedSecret = this.configService.get<string>('SIGNED_URL_SECRET')?.trim();
    if (
      process.env.NODE_ENV === 'production' &&
      (!configuredSignedSecret || configuredSignedSecret === 'dev-signed-url-secret')
    ) {
      throw new Error(
        'SIGNED_URL_SECRET must be set to a strong non-default secret in production.',
      );
    }
    this.signedUrlSecret = configuredSignedSecret || 'dev-signed-url-secret';

    if (this.driver === 's3' && s3Bucket) {
      this.bucket = s3Bucket;
      this.s3Client = new S3Client({
        region: this.configService.get<string>('S3_REGION') || 'ap-south-1',
        endpoint: s3Endpoint || undefined,
        forcePathStyle: this.configService.get<string>('S3_FORCE_PATH_STYLE') === 'true',
        credentials: {
          accessKeyId: this.configService.getOrThrow<string>('S3_ACCESS_KEY_ID'),
          secretAccessKey: this.configService.getOrThrow<string>('S3_SECRET_ACCESS_KEY'),
        },
      });
    }
  }

  validateUpload(file: { mimetype: string; size: number; originalname: string }): void {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Unsupported file type. Only JPEG, PNG, WebP, PDF, MP4, WebM, and MOV are allowed.',
      );
    }
    const maxLimit = file.mimetype.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_FILE_BYTES;
    if (file.size > maxLimit || file.size <= 0) {
      throw new BadRequestException(
        `File size must be between 1 byte and ${Math.round(maxLimit / (1024 * 1024))} MB.`,
      );
    }
  }

  inspectAndValidateImage(
    buffer: Buffer,
    declaredMime: string,
    opts: { minWidth?: number; minHeight?: number; maxWidth?: number; maxHeight?: number } = {},
  ): { format: 'jpeg' | 'png' | 'webp'; mimeType: string; width: number; height: number } {
    if (!buffer || buffer.length < 16) {
      throw new BadRequestException('Uploaded image is empty or corrupted.');
    }

    const minW = opts.minWidth ?? 1;
    const minH = opts.minHeight ?? 1;
    const maxW = opts.maxWidth ?? 8000;
    const maxH = opts.maxHeight ?? 8000;

    let format: 'jpeg' | 'png' | 'webp' | null = null;
    let width = 0;
    let height = 0;

    // 1. Check PNG magic signature: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer.length >= 24 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a &&
      buffer.toString('ascii', 12, 16) === 'IHDR'
    ) {
      format = 'png';
      width = buffer.readUInt32BE(16);
      height = buffer.readUInt32BE(20);
    }
    // 2. Check WebP magic signature: RIFF....WEBP
    else if (
      buffer.length >= 30 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      format = 'webp';
      const chunk = buffer.toString('ascii', 12, 16);
      if (chunk === 'VP8 ' && buffer.length >= 30) {
        width = buffer.readUInt16LE(26) & 0x3fff;
        height = buffer.readUInt16LE(28) & 0x3fff;
      } else if (chunk === 'VP8L' && buffer.length >= 25) {
        const b0 = buffer[21];
        const b1 = buffer[22];
        const b2 = buffer[23];
        const b3 = buffer[24];
        width = 1 + (((b1 & 0x3f) << 8) | b0);
        height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      } else if (chunk === 'VP8X' && buffer.length >= 30) {
        width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
        height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      }
    }
    // 3. Check JPEG magic signature: FF D8 FF
    else if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      format = 'jpeg';
      let offset = 2;
      while (offset + 4 < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buffer[offset + 1];
        if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
        if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
          offset += 2;
          continue;
        }
        const segLen = buffer.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof && offset + 9 < buffer.length) {
          height = buffer.readUInt16BE(offset + 5);
          width = buffer.readUInt16BE(offset + 7);
          break;
        }
        offset += 2 + segLen;
      }
    }

    if (!format) {
      throw new BadRequestException(
        'Invalid image file signature. Only authentic JPEG, PNG, and WebP images are permitted.',
      );
    }

    const expectedMime =
      format === 'jpeg' ? 'image/jpeg' : format === 'png' ? 'image/png' : 'image/webp';
    const normalizedDeclared = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
    if (normalizedDeclared !== expectedMime) {
      throw new BadRequestException(
        `File extension/MIME (${declaredMime}) does not match actual ${format.toUpperCase()} image content.`,
      );
    }

    if (!width || !height) {
      throw new BadRequestException('Could not verify image dimensions. File may be corrupted.');
    }
    if (width < minW || height < minH || width > maxW || height > maxH) {
      throw new BadRequestException(
        `Image dimensions (${width}×${height}) must be between ${minW}×${minH} and ${maxW}×${maxH} pixels.`,
      );
    }

    return { format, mimeType: expectedMime, width, height };
  }

  async uploadPrivate(
    folder: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ): Promise<{ storageKey: string; mimeType: string; sizeBytes: number; fileName: string }> {
    this.validateUpload(file);
    const normalizedMime = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
    const extByMimeMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'application/pdf': '.pdf',
      'video/mp4': '.mp4',
      'video/webm': '.webm',
      'video/quicktime': '.mov',
    };
    const safeExt = extByMimeMap[normalizedMime] || '.bin';
    const key = `${folder.replace(/[^a-zA-Z0-9/_-]/g, '')}/${crypto.randomUUID()}${safeExt}`;

    if (this.driver === 's3' && this.s3Client && this.bucket) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: normalizedMime,
        }),
      );
    } else {
      const targetPath = path.join(this.localRoot, key);
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, file.buffer);
    }

    return {
      storageKey: key,
      mimeType: normalizedMime,
      sizeBytes: file.size,
      fileName: path.basename(file.originalname),
    };
  }

  async getSignedDownloadUrl(storageKey: string, ttlSeconds = 3600): Promise<string> {
    if (this.driver === 's3' && this.s3Client && this.bucket) {
      return getSignedUrl(
        this.s3Client,
        new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
        { expiresIn: ttlSeconds },
      );
    }
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${storageKey}:${expires}`;
    const sig = crypto
      .createHmac('sha256', this.signedUrlSecret)
      .update(payload)
      .digest('hex');
    const apiBase = this.configService.get<string>('API_URL') || 'http://localhost:4000';
    return `${apiBase}/api/v1/storage/signed?key=${encodeURIComponent(storageKey)}&expires=${expires}&sig=${sig}`;
  }

  async refreshSignedUrlIfNeeded(rawUrlOrKey?: string | null, ttlSeconds = 3600): Promise<string> {
    if (!rawUrlOrKey || typeof rawUrlOrKey !== 'string') return '';
    const trimmed = rawUrlOrKey.trim();
    if (!trimmed) return '';
    if (trimmed.includes('/storage/signed')) {
      try {
        const parsed = new URL(trimmed, 'http://localhost:4000');
        const key = parsed.searchParams.get('key');
        if (key) {
          return this.getSignedDownloadUrl(key, ttlSeconds);
        }
      } catch {
        return trimmed;
      }
    }
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('/')) {
      return this.getSignedDownloadUrl(trimmed, ttlSeconds);
    }
    return trimmed;
  }

  private getLocalRoots(): string[] {
    const candidates = [
      this.localRoot,
      path.resolve(process.cwd(), 'apps/api/storage/private'),
      path.resolve(process.cwd(), 'storage/private'),
      path.resolve(__dirname, '../../../storage/private'),
    ];
    return Array.from(new Set(candidates));
  }

  private async resolveExistingLocalFile(storageKey: string): Promise<string | null> {
    for (const root of this.getLocalRoots()) {
      const resolved = path.resolve(root, storageKey);
      if (!resolved.startsWith(root + path.sep) && resolved !== root) continue;
      try {
        await fs.access(resolved);
        return resolved;
      } catch {
        // Check next candidate storage root
      }
    }
    return null;
  }

  async readSignedLocalFile(
    storageKey: string,
    expires: number,
    sig: string,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    if (!Number.isFinite(expires) || Date.now() / 1000 > expires) {
      throw new UnauthorizedException('Signed URL has expired');
    }
    const payload = `${storageKey}:${expires}`;
    const expectedSig = crypto
      .createHmac('sha256', this.signedUrlSecret)
      .update(payload)
      .digest('hex');

    if (
      sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      throw new UnauthorizedException('Invalid signed URL signature');
    }

    const resolved = await this.resolveExistingLocalFile(storageKey);
    if (!resolved) {
      throw new NotFoundException('File not found');
    }

    try {
      const buffer = await fs.readFile(resolved);
      return { buffer, fileName: path.basename(resolved) };
    } catch {
      throw new NotFoundException('File not found');
    }
  }

  async getObjectBuffer(storageKey: string): Promise<Buffer | null> {
    try {
      if (this.driver === 's3' && this.s3Client && this.bucket) {
        const res = await this.s3Client.send(
          new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
        );
        if (!res.Body) return null;
        const bytes = await res.Body.transformToByteArray();
        return Buffer.from(bytes);
      }
      const resolved = await this.resolveExistingLocalFile(storageKey);
      if (!resolved) return null;
      return await fs.readFile(resolved);
    } catch {
      return null;
    }
  }

  async objectExists(storageKey: string): Promise<boolean> {
    if (!storageKey) return false;
    if (this.driver === 's3' && this.s3Client && this.bucket) {
      return true;
    }
    const resolved = await this.resolveExistingLocalFile(storageKey);
    return Boolean(resolved);
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (!storageKey) return;
    try {
      if (this.driver === 's3' && this.s3Client && this.bucket) {
        await this.s3Client.send(
          new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }),
        );
        return;
      }
      const resolved = await this.resolveExistingLocalFile(storageKey);
      if (resolved) {
        await fs.unlink(resolved);
      }
    } catch {
      // Ignore already-deleted or missing storage files
    }
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
