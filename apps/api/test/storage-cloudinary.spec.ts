import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassThrough } from 'stream';
import { v2 as cloudinary } from 'cloudinary';
import { StorageService } from '../src/storage/storage.module';

function makeConfig(overrides: Record<string, string | undefined>): ConfigService {
  const base: Record<string, string | undefined> = {
    STORAGE_DRIVER: 'cloudinary',
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: '111222333444555',
    CLOUDINARY_API_SECRET: 'synthetic-api-secret-value',
    SIGNED_URL_SECRET: 'test-signed-url-secret-minimum-24-chars',
    ...overrides,
  };
  return {
    get: (key: string) => base[key],
    getOrThrow: (key: string) => {
      if (!base[key]) throw new Error(`Missing config ${key}`);
      return base[key] as string;
    },
  } as unknown as ConfigService;
}

describe('StorageService Cloudinary & S3 Storage Adapters', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('fails closed when STORAGE_DRIVER=cloudinary is missing credentials', () => {
    expect(
      () => new StorageService(makeConfig({ CLOUDINARY_API_SECRET: '' })),
    ).toThrow(/CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET/);
  });

  it('uploads public community/profile/event media via public delivery and never leaks API secret', async () => {
    const capturedOpts: any[] = [];
    jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(((
      options: any,
      cb: any,
    ) => {
      capturedOpts.push(options);
      const pt = new PassThrough();
      pt.on('finish', () => cb(null, { public_id: options.public_id }));
      return pt as any;
    }) as any);

    const storage = new StorageService(makeConfig({}));
    const folders = [
      'members/m1/photo',
      'gallery/media',
      'cms/events',
      'community-share/m1',
      'website-admins/wa1',
      'employers/e1/logo',
    ];

    for (const folder of folders) {
      const uploaded = await storage.uploadPrivate(folder, {
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        mimetype: 'image/png',
        originalname: 'photo.png',
        size: 8,
      });
      expect(uploaded.storageKey).toMatch(new RegExp(`^${folder}/.+\\.png$`));

      const url = await storage.getSignedDownloadUrl(uploaded.storageKey, 3600);
      expect(url).toContain('https://res.cloudinary.com/test-cloud/image/upload/');
      expect(url).not.toContain('synthetic-api-secret-value');
    }

    expect(capturedOpts).toHaveLength(folders.length);
    for (const opts of capturedOpts) {
      expect(opts.type).toBe('upload');
      expect(opts.resource_type).toBe('image');
    }
  });

  it('keeps resumes, certificates, identity docs, welfare, and matrimonial uploads private with signed URLs', async () => {
    const capturedOpts: any[] = [];
    jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(((
      options: any,
      cb: any,
    ) => {
      capturedOpts.push(options);
      const pt = new PassThrough();
      pt.on('finish', () => cb(null, { public_id: options.public_id }));
      return pt as any;
    }) as any);

    const storage = new StorageService(makeConfig({}));
    const sensitiveCases = [
      { folder: 'resumes/m1', mime: 'application/pdf', name: 'cv.pdf', expectedResType: 'raw' },
      {
        folder: 'job-docs/m1',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        name: 'cover.docx',
        expectedResType: 'raw',
      },
      { folder: 'scholarships/m1', mime: 'application/pdf', name: 'marksheet.pdf', expectedResType: 'raw' },
      { folder: 'welfare/w1', mime: 'application/pdf', name: 'bill.pdf', expectedResType: 'raw' },
      { folder: 'members/m1/docs', mime: 'application/pdf', name: 'id-card.pdf', expectedResType: 'raw' },
      { folder: 'employers/e1/docs', mime: 'application/pdf', name: 'gst.pdf', expectedResType: 'raw' },
      { folder: 'matrimonial/p1', mime: 'image/jpeg', name: 'biodata.jpg', expectedResType: 'image' },
      { folder: 'unclassified/temp', mime: 'application/pdf', name: 'misc.pdf', expectedResType: 'raw' },
    ];

    for (const item of sensitiveCases) {
      const uploaded = await storage.uploadPrivate(item.folder, {
        buffer: Buffer.from('%PDF-1.4\n%%EOF'),
        mimetype: item.mime,
        originalname: item.name,
        size: 16,
      });

      const signedUrl = await storage.getSignedDownloadUrl(uploaded.storageKey, 900);
      expect(signedUrl).toContain('https://api.cloudinary.com/v1_1/test-cloud/');
      expect(signedUrl).toContain('/download?');
      expect(signedUrl).toContain('expires_at=');
      expect(signedUrl).toContain('signature=');
      expect(signedUrl).not.toContain('/upload/');
      expect(signedUrl).not.toContain('synthetic-api-secret-value');
    }

    sensitiveCases.forEach((item, idx) => {
      expect(capturedOpts[idx].type).toBe('private');
      expect(capturedOpts[idx].resource_type).toBe(item.expectedResType);
    });
  });

  it('retrieves object buffers, checks existence, and deletes assets using matching resource_type & delivery type', async () => {
    const destroySpy = jest
      .spyOn(cloudinary.uploader, 'destroy')
      .mockResolvedValue({ result: 'ok' } as any);

    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () => Uint8Array.from([1, 2, 3, 4]).buffer,
      } as any)
      .mockResolvedValueOnce({ ok: false, status: 404 } as any);

    const storage = new StorageService(makeConfig({}));
    expect(await storage.objectExists('resumes/m1/doc.pdf')).toBe(true);
    expect(await storage.objectExists('')).toBe(false);

    const buf = await storage.getObjectBuffer('resumes/m1/doc.pdf');
    expect(buf).toEqual(Buffer.from([1, 2, 3, 4]));
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const missingBuf = await storage.getObjectBuffer('resumes/m1/missing.pdf');
    expect(missingBuf).toBeNull();

    await storage.deleteObject('resumes/m1/doc.pdf');
    expect(destroySpy).toHaveBeenCalledWith(
      'resumes/m1/doc.pdf',
      expect.objectContaining({
        resource_type: 'raw',
        type: 'private',
        invalidate: true,
      }),
    );

    await storage.deleteObject('gallery/media/banner.jpg');
    expect(destroySpy).toHaveBeenCalledWith(
      'gallery/media/banner',
      expect.objectContaining({
        resource_type: 'image',
        type: 'upload',
        invalidate: true,
      }),
    );

    destroySpy.mockRejectedValueOnce(new Error('network error'));
    await expect(storage.deleteObject('gallery/media/banner.jpg')).resolves.toBeUndefined();
  });

  it('enforces MIME validation, size limits, and surfaces clean upload failure errors', async () => {
    jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(((
      _options: any,
      cb: any,
    ) => {
      const pt = new PassThrough();
      pt.on('finish', () => cb(new Error('Upstream Cloudinary timeout'), undefined));
      return pt as any;
    }) as any);

    const storage = new StorageService(makeConfig({}));

    expect(() =>
      storage.validateUpload({
        mimetype: 'application/x-msdownload',
        size: 100,
        originalname: 'evil.exe',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      storage.validateUpload({
        mimetype: 'application/pdf',
        size: 11 * 1024 * 1024,
        originalname: 'huge.pdf',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      storage.validateUpload({
        mimetype: 'video/mp4',
        size: 51 * 1024 * 1024,
        originalname: 'huge.mp4',
      }),
    ).toThrow(BadRequestException);

    await expect(
      storage.uploadPrivate('cms/banners', {
        buffer: Buffer.from([1, 2, 3, 4]),
        mimetype: 'image/png',
        originalname: 'banner.png',
        size: 4,
      }),
    ).rejects.toThrow(/Cloudinary upload failed: Upstream Cloudinary timeout/);
  });

  it('preserves existing S3 adapter selection when STORAGE_DRIVER=s3', () => {
    const s3Storage = new StorageService(
      makeConfig({
        STORAGE_DRIVER: 's3',
        S3_BUCKET: 'babar-private',
        S3_ACCESS_KEY_ID: 's3-key',
        S3_SECRET_ACCESS_KEY: 's3-secret',
      }),
    );
    expect((s3Storage as any).driver).toBe('s3');
  });
});
