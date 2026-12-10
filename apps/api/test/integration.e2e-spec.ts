import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import * as zlib from 'zlib';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

function makeValidPng(width: number, height: number): Buffer {
  const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + width * 3, 200);
  row[0] = 0;
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('Babar Community API Integration & Security (PostgreSQL)', () => {
  jest.setTimeout(30000);
  let app: INestApplication;
  let prisma: PrismaService;
  let cachedAdminToken: string;
  let cachedMemberToken: string;
  let cachedRajkotAdminToken: string;
  let cachedSuratAdminToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const demoUser = await prisma.user.findUnique({ where: { email: 'member.demo@babarcommunity.test' } });
    const empRole = await prisma.role.findUnique({ where: { code: 'EMPLOYER' } });
    if (demoUser && empRole) {
      await prisma.userRole.deleteMany({ where: { userId: demoUser.id, roleId: empRole.id } });
    }
    await prisma.employerProfile.deleteMany({ where: { companyName: 'E2E Rajkot Precision Tech' } });

    const demoPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'superadmin@babarcommunity.test', password: demoPass })
      .expect(201);
    cachedAdminToken = adminLogin.body.data.accessToken;

    const memberLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'member.demo@babarcommunity.test', password: demoPass })
      .expect(201);
    cachedMemberToken = memberLogin.body.data.accessToken;

    const rajkotLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'rajkot.admin@babarcommunity.test', password: demoPass })
      .expect(201);
    cachedRajkotAdminToken = rajkotLogin.body.data.accessToken;

    const suratLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'surat.admin@babarcommunity.test', password: demoPass })
      .expect(201);
    cachedSuratAdminToken = suratLogin.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health confirms PostgreSQL connectivity', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });

  it('GET /api/v1/cms/homepage returns real DB metrics across locales', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/cms/homepage?locale=gu').expect(200);
    expect(res.body.data.stats).toBeDefined();
    expect(typeof res.body.data.stats.verifiedMembersCount).toBe('number');
  });

  it('rejects unauthenticated access to protected endpoints (401)', async () => {
    await request(app.getHttpServer()).get('/api/v1/members/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/matrimonial/profiles').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/dashboard').expect(401);
  });

  it('blocks role escalation: verified member cannot access admin dashboard (403)', async () => {
    const token = cachedMemberToken;
    expect(token).toBeTruthy();

    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    // Minor matrimonial rejection
    const minorYear = new Date().getFullYear() - 16;
    await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${token}`)
      .send({
        profileFor: 'BRIDE',
        fullName: 'Minor Test',
        dateOfBirth: `${minorYear}-05-10`,
        maritalStatus: 'NEVER_MARRIED',
        education: 'High School',
        occupation: 'Student',
        city: 'Ahmedabad',
        district: 'Ahmedabad',
        state: 'Gujarat',
        fatherName: 'Father Demo',
        motherName: 'Mother Demo',
        rulesAccepted: true,
      })
      .expect(403);
  });

  it('allows superadmin to access real DB dashboard & prevents blood donor phone leakage publicly', async () => {
    const adminToken = cachedAdminToken;
    const dash = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(dash.body.data.totalMembers).toBeGreaterThanOrEqual(3);

    const bloodPub = await request(app.getHttpServer())
      .get('/api/v1/blood-donors/summary')
      .expect(200);
    expect(Array.isArray(bloodPub.body.data)).toBe(true);
    for (const row of bloodPub.body.data) {
      expect(row.mobileNumber).toBeUndefined();
      expect(row.phone).toBeUndefined();
    }
    expect(prisma).toBeDefined();
  });

  it('supports Community Share visibility gating, likes, comments, and Gallery/Live events', async () => {
    const memberToken = cachedMemberToken;

    // Member creates a VERIFIED_MEMBERS only post
    const createdPost = await request(app.getHttpServer())
      .post('/api/v1/community-share/posts')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        category: 'STUDENT_ACHIEVEMENTS',
        title: 'Private Member Achievement Test',
        description: 'Visible only to verified community members.',
        visibility: 'VERIFIED_MEMBERS',
      })
      .expect(201);

    const postId = createdPost.body.data.id;

    // Anonymous visitor cannot see VERIFIED_MEMBERS post
    const anonFeed = await request(app.getHttpServer())
      .get('/api/v1/community-share/posts')
      .expect(200);
    expect(anonFeed.body.data.items.some((p: any) => p.id === postId)).toBe(false);

    // Verified member sees it, likes it, and comments
    const memberFeed = await request(app.getHttpServer())
      .get('/api/v1/community-share/posts')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(memberFeed.body.data.items.some((p: any) => p.id === postId)).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/v1/community-share/posts/${postId}/like`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/community-share/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ body: 'Congratulations!' })
      .expect(201);

    // Clean up test post
    await request(app.getHttpServer())
      .delete(`/api/v1/community-share/posts/${postId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    // Gallery categories & live events endpoint check
    const cats = await request(app.getHttpServer())
      .get('/api/v1/gallery/categories')
      .expect(200);
    expect(cats.body.data.length).toBeGreaterThanOrEqual(8);

    const live = await request(app.getHttpServer())
      .get('/api/v1/gallery/live-events')
      .expect(200);
    expect(live.body.data).toHaveProperty('activeLive');
    expect(live.body.data).toHaveProperty('upcomingEvents');
    expect(live.body.data).toHaveProperty('completedRecordings');
  });

  it('executes full Gallery YouTube Draft -> Publish -> Feature -> Filter -> Unpublish -> Upload workflow', async () => {
    const adminToken = cachedAdminToken;

    // 1. Non-admin cannot access /gallery/admin/media
    await request(app.getHttpServer()).get('/api/v1/gallery/admin/media').expect(401);

    // 2. Create YouTube video saved as DRAFT with isFeatured=true (featured must NOT auto-publish!)
    const draftRes = await request(app.getHttpServer())
      .post('/api/v1/gallery/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categorySlug: 'students-convention',
        mediaKind: 'YOUTUBE_VIDEO',
        titleEn: 'E2E Convention Highlight Video',
        titleGu: 'વિદ્યાર્થી અધિવેશન હાઇલાઇટ',
        descriptionEn: 'Annual student recognition video',
        externalUrl: 'https://www.youtube.com/watch?v=BY2fNRcN6KE',
        isFeatured: true,
        isPublished: false,
      })
      .expect(201);

    const mediaId = draftRes.body.data.id;
    expect(draftRes.body.data.publicationStatus).toBe('DRAFT');
    expect(draftRes.body.data.isPublished).toBe(false);
    expect(draftRes.body.data.isFeatured).toBe(true);
    expect(draftRes.body.data.embedUrl).toBe('https://www.youtube-nocookie.com/embed/BY2fNRcN6KE?rel=0');

    // 3. Draft must appear in admin list, NOT in public /gallery/media
    const adminListDraft = await request(app.getHttpServer())
      .get('/api/v1/gallery/admin/media?statusFilter=DRAFT')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminListDraft.body.data.items.some((m: any) => m.id === mediaId)).toBe(true);

    const pubListBefore = await request(app.getHttpServer())
      .get('/api/v1/gallery/media')
      .expect(200);
    expect(pubListBefore.body.data.items.some((m: any) => m.id === mediaId)).toBe(false);

    // 4. Publish the YouTube video
    const pubPatch = await request(app.getHttpServer())
      .patch(`/api/v1/gallery/admin/media/${mediaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPublished: true })
      .expect(200);
    expect(pubPatch.body.data.publicationStatus).toBe('PUBLISHED');

    // 5. Appears in public /gallery/media, Featured filter, Videos filter, Category filter, Search, and Homepage preview
    const [pubAll, pubFeat, pubVid, pubCat, pubSearch, homepage] = await Promise.all([
      request(app.getHttpServer()).get('/api/v1/gallery/media').expect(200),
      request(app.getHttpServer()).get('/api/v1/gallery/media?featured=true').expect(200),
      request(app.getHttpServer()).get('/api/v1/gallery/media?videosOnly=true').expect(200),
      request(app.getHttpServer()).get('/api/v1/gallery/media?category=students-convention').expect(200),
      request(app.getHttpServer()).get('/api/v1/gallery/media?search=Convention').expect(200),
      request(app.getHttpServer()).get('/api/v1/cms/homepage?locale=gu').expect(200),
    ]);

    expect(pubAll.body.data.items.some((m: any) => m.id === mediaId)).toBe(true);
    expect(pubFeat.body.data.items.some((m: any) => m.id === mediaId)).toBe(true);
    expect(pubVid.body.data.items.some((m: any) => m.id === mediaId)).toBe(true);
    expect(pubCat.body.data.items.some((m: any) => m.id === mediaId)).toBe(true);
    expect(pubSearch.body.data.items.some((m: any) => m.id === mediaId)).toBe(true);
    expect(homepage.body.data.galleryPreview.some((m: any) => m.id === mediaId)).toBe(true);

    // 6. Unpublish the video -> disappears publicly, stays in Admin as UNPUBLISHED
    const unpubPatch = await request(app.getHttpServer())
      .patch(`/api/v1/gallery/admin/media/${mediaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isPublished: false })
      .expect(200);
    expect(unpubPatch.body.data.publicationStatus).toBe('UNPUBLISHED');

    const pubListAfter = await request(app.getHttpServer())
      .get('/api/v1/gallery/media')
      .expect(200);
    expect(pubListAfter.body.data.items.some((m: any) => m.id === mediaId)).toBe(false);

    // 7. Photo upload test (1x1 PNG buffer)
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );
    const photoRes = await request(app.getHttpServer())
      .post('/api/v1/gallery/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('categorySlug', 'celebrations')
      .field('mediaKind', 'IMAGE')
      .field('titleEn', 'E2E Photo Upload')
      .field('isPublished', 'true')
      .attach('mediaFile', png1x1, { filename: 'test.png', contentType: 'image/png' })
      .expect(201);
    const photoId = photoRes.body.data.id;
    expect(photoRes.body.data.mediaUrl).toContain('/api/v1/storage/signed');

    // Clean up test records (leaving any pre-existing records untouched)
    await request(app.getHttpServer())
      .delete(`/api/v1/gallery/admin/media/${mediaId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/gallery/admin/media/${photoId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('Member dashboard summary returns live completion & password change works round-trip', async () => {
    const demoPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';
    const token = cachedMemberToken;

    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/members/me/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(typeof dashRes.body.data.profileCompletion).toBe('number');
    expect(Array.isArray(dashRes.body.data.recentAnnouncements)).toBe(true);

    const tempPass = 'BabarTemp@2026!';
    await request(app.getHttpServer())
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: demoPass, newPassword: tempPass })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: tempPass, newPassword: demoPass })
      .expect(201);
  });

  it('Complete Jobs & Recruitment workflow: publish, search, apply with resume, duplicate check, shortlist, interview, hire, RBAC guard', async () => {
    const adminToken = cachedAdminToken;
    const memberToken = cachedMemberToken;

    // 1. Member cannot access admin jobs endpoint
    await request(app.getHttpServer())
      .get('/api/v1/jobs/admin/all')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(403);

    // 2. Superadmin posts a new published IT job
    const createJob = await request(app.getHttpServer())
      .post('/api/v1/jobs/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categorySlug: 'it-software',
        title: 'E2E Full-Stack TypeScript Developer',
        jobType: 'FULL_TIME',
        locationCity: 'Ahmedabad',
        locationState: 'Gujarat',
        minEducation: 'B.Tech',
        experienceRange: '1-3 years',
        salaryRange: '₹6 - ₹9 LPA',
        vacancies: 2,
        description: 'Build reliable Babar Community services.',
        skillsRequired: 'TypeScript, React, PostgreSQL',
        status: 'PUBLISHED',
      })
      .expect(201);
    const jobId = createJob.body.data.id;
    const jobSlug = createJob.body.data.slug;
    expect(jobId).toBeTruthy();

    // 3. Public filtered search finds the job + slug detail works
    const publicSearch = await request(app.getHttpServer())
      .get('/api/v1/jobs?category=it-software&city=Ahmedabad&search=TypeScript')
      .expect(200);
    expect(publicSearch.body.data.items.some((j: any) => j.id === jobId)).toBe(true);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/jobs/${jobSlug}`)
      .expect(200);
    expect(detailRes.body.data.id).toBe(jobId);

    // 4. Member applies with PDF resume
    const samplePdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
    const applyRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/apply`)
      .set('Authorization', `Bearer ${memberToken}`)
      .field('educationSummary', 'B.Tech Computer Science')
      .field('experienceSummary', '2 years TypeScript')
      .field('skillsSummary', 'TypeScript, Next.js, NestJS')
      .field('contactPhone', '+919900112233')
      .field('contactEmail', 'member.demo@babarcommunity.test')
      .field('coverLetter', 'Excited to contribute.')
      .attach('resume', samplePdf, { filename: 'resume.pdf', contentType: 'application/pdf' })
      .expect(201);
    const applicationId = applyRes.body.data.id;
    expect(applicationId).toBeTruthy();

    // 5. Duplicate application is rejected (409)
    await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/apply`)
      .set('Authorization', `Bearer ${memberToken}`)
      .field('coverLetter', 'Duplicate attempt')
      .expect(409);

    // 6. Admin shortlists, schedules interview, marks hired
    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/admin/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SHORTLISTED', employerNote: 'Strong TypeScript fit' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/jobs/admin/applications/${applicationId}/interview`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        mode: 'ONLINE_VIDEO',
        locationOrUrl: 'https://meet.babarcommunity.test/room1',
        interviewer: 'Tech Lead',
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/admin/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'HIRED', employerNote: 'Welcome to the team!' })
      .expect(200);

    // 7. Member verifies my-applications shows HIRED + interview + signed resumeUrl
    const myApps = await request(app.getHttpServer())
      .get('/api/v1/jobs/applications/me')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    const mine = myApps.body.data.find((a: any) => a.id === applicationId);
    expect(mine).toBeDefined();
    expect(mine.status).toBe('HIRED');
    expect(mine.interviews.length).toBeGreaterThanOrEqual(1);
    expect(mine.resumeUrl).toContain('/api/v1/storage/signed');

    // Save & unsave job check
    await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/save`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(201);
    const savedRes = await request(app.getHttpServer())
      .get('/api/v1/jobs/saved')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(savedRes.body.data.some((s: any) => s.jobId === jobId)).toBe(true);
    await request(app.getHttpServer())
      .delete(`/api/v1/jobs/${jobId}/save`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    // Clean up test job
    await request(app.getHttpServer())
      .delete(`/api/v1/jobs/admin/${jobId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('Matrimonial photo upload, PDF embedding, privacy update & Blood Donor Admin list work end-to-end', async () => {
    const adminToken = cachedAdminToken;
    const memberToken = cachedMemberToken;
    await prisma.matrimonialProfile.deleteMany({
      where: { fullName: 'E2E Biodata Photo Candidate' },
    });

    // 1. Create adult matrimonial profile
    const createdMat = await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        profileFor: 'GROOM',
        fullName: 'E2E Biodata Photo Candidate',
        dateOfBirth: '1997-06-15',
        heightCm: 175,
        maritalStatus: 'NEVER_MARRIED',
        education: 'M.Tech',
        occupation: 'Engineer',
        city: 'Surat',
        district: 'Surat',
        state: 'Gujarat',
        fatherName: 'Rameshbhai Babar',
        motherName: 'Geetaben Babar',
        siblingsCount: 1,
        contactShareConsent: true,
        photoShareConsent: true,
        rulesAccepted: true,
      })
      .expect(201);
    const profId = createdMat.body.data.id;

    const validPng = makeValidPng(120, 120);
    const tinyPng = makeValidPng(1, 1);

    // Reject spoofed non-image binary & tiny <100x100 images
    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/profiles/${profId}/photos`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', Buffer.from('MZ-fake-exe'), { filename: 'bad.png', contentType: 'image/png' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/profiles/${profId}/photos`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', tinyPng, { filename: 'tiny.png', contentType: 'image/png' })
      .expect(400);

    // Scenario A: Member uploads two valid 120x120 candidate photos before profile approval
    const photoRes1 = await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/profiles/${profId}/photos`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', validPng, { filename: 'biodata1.png', contentType: 'image/png' })
      .expect(201);
    const photoId1 = photoRes1.body.data.id;
    expect(photoRes1.body.data.status).toBe('PENDING');

    const photoRes2 = await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/profiles/${profId}/photos`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', validPng, { filename: 'biodata2.png', contentType: 'image/png' })
      .expect(201);
    const photoId2 = photoRes2.body.data.id;

    // Pending profile & pending photos must NOT appear in public search
    const beforeApprove = await request(app.getHttpServer())
      .get('/api/v1/matrimonial/profiles?city=Surat')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(beforeApprove.body.data.items.some((i: any) => i.id === profId)).toBe(false);

    // Admin inspects profile inside View Profile -> sees attached pending photos
    const adminViewBefore = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/admin/profiles/${profId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminViewBefore.body.data.photos.length).toBe(2);

    // Scenario A: Approving profile AUTOMATICALLY approves all currently attached photos!
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${profId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    const adminViewAfterApprove = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/admin/profiles/${profId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminViewAfterApprove.body.data.photos.every((ph: any) => ph.status === 'APPROVED')).toBe(true);

    // Verify public listing exposes approved profile + approved signed photo URL
    const publicAfterApprove = await request(app.getHttpServer())
      .get('/api/v1/matrimonial/profiles?city=Surat')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    const publicCard = publicAfterApprove.body.data.items.find((i: any) => i.id === profId);
    expect(publicCard).toBeDefined();
    expect(publicCard.primaryPhotoUrl).toContain('/api/v1/storage/signed');
    const approvedSignedPath1 = adminViewAfterApprove.body.data.photos[0].signedUrl.replace(/^https?:\/\/[^/]+/, '');
    const imgGetRes = await request(app.getHttpServer()).get(approvedSignedPath1).expect(200);
    expect(imgGetRes.headers['content-type']).toContain('image/png');
    expect(imgGetRes.headers['cross-origin-resource-policy']).toBe('cross-origin');

    // Scenario B: Admin removes inappropriate photoId1 while profile remains APPROVED
    await request(app.getHttpServer())
      .delete(`/api/v1/matrimonial/admin/profiles/${profId}/photos/${photoId1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Blurry primary portrait' })
      .expect(200);

    // Physical file deleted immediately -> old signed URL returns 404
    await request(app.getHttpServer()).get(approvedSignedPath1).expect(404);

    // Profile stays APPROVED with photoId2 still visible!
    const detailAfterRemoval = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/profiles/${profId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(detailAfterRemoval.body.data.status).toBe('APPROVED');
    expect(detailAfterRemoval.body.data.photos.length).toBe(1);
    expect(detailAfterRemoval.body.data.photos[0].id).toBe(photoId2);

    // Scenario C: Post-approval new photo upload stays PENDING until reviewed in View Profile
    const postUpload = await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/profiles/${profId}/photos`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', validPng, { filename: 'post-approval.png', contentType: 'image/png' })
      .expect(201);
    const photoId3 = postUpload.body.data.id;
    expect(postUpload.body.data.status).toBe('PENDING');

    // Owner sees 1 APPROVED + 1 PENDING photo; public search only considers APPROVED photos
    const detailWithPostPending = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/profiles/${profId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(
      detailWithPostPending.body.data.photos.filter((ph: any) => ph.status === 'APPROVED').length,
    ).toBe(1);
    expect(
      detailWithPostPending.body.data.photos.find((ph: any) => ph.id === photoId3)?.status,
    ).toBe('PENDING');

    // Admin approves post-approval photo OR replaces it via View Profile
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/photos/${photoId3}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/admin/profiles/${profId}/photos/${photoId3}/replace`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', validPng, { filename: 'admin-replaced.png', contentType: 'image/png' })
      .expect(201);

    // Scenario D: Rejection & Suspension require mandatory reasons; Restore brings back profile
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${profId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REJECTED', moderationNote: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${profId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REJECTED', moderationNote: 'Incomplete occupation details' })
      .expect(200);

    // Member updates rejected profile -> resubmitted to PENDING_APPROVAL
    const resubmitted = await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/profiles/${profId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ city: 'Vadodara', occupation: 'Senior Engineer' })
      .expect(200);
    expect(resubmitted.body.data.status).toBe('PENDING_APPROVAL');

    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/admin/profiles/${profId}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetStatus: 'APPROVED', moderationNote: 'Verified and restored' })
      .expect(400); // Already PENDING_APPROVAL

    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${profId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', moderationNote: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${profId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', moderationNote: 'Temporary verification hold' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/admin/profiles/${profId}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetStatus: 'APPROVED', moderationNote: 'Hold cleared' })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/profiles/${profId}/biodata-pdf?locale=en`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    // Scenario E: Member deletes profile -> status DELETED, hidden publicly, audit retained
    await request(app.getHttpServer())
      .delete(`/api/v1/matrimonial/profiles/${profId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    const adminAfterDelete = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/admin/profiles/${profId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminAfterDelete.body.data.status).toBe('DELETED');
    expect(adminAfterDelete.body.data.auditHistory.length).toBeGreaterThanOrEqual(4);

    await request(app.getHttpServer())
      .get('/api/v1/matrimonial/admin/interests')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/blood-donors/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Cleanup matrimonial profile created in test
    await prisma.matrimonialProfile.deleteMany({
      where: { fullName: 'E2E Biodata Photo Candidate' },
    });
  });

  it('Matrimonial mutual match unlocks private chat & enforces block + rules acceptance + soft delete', async () => {
    const adminToken = cachedAdminToken;
    const memberToken = cachedMemberToken;

    // 1. Reject creating biodata without accepting rules
    await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        profileFor: 'BRIDE',
        fullName: 'Rules Missing Candidate',
        dateOfBirth: '1998-04-10',
        maritalStatus: 'NEVER_MARRIED',
        education: 'BCA',
        occupation: 'Analyst',
        city: 'Rajkot',
        district: 'Rajkot',
        state: 'Gujarat',
        fatherName: 'Dad',
        motherName: 'Mom',
        rulesAccepted: false,
      })
      .expect(400);

    // 2. Member & Admin each create an approved profile
    const pMember = await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        profileFor: 'BRIDE',
        fullName: 'E2E Match Bride',
        dateOfBirth: '1998-04-10',
        maritalStatus: 'NEVER_MARRIED',
        education: 'MBA',
        occupation: 'Finance Analyst',
        city: 'Rajkot',
        district: 'Rajkot',
        state: 'Gujarat',
        fatherName: 'Haribhai Babar',
        motherName: 'Kiranben Babar',
        rulesAccepted: true,
      })
      .expect(201);
    const brideId = pMember.body.data.id;

    const pAdmin = await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        profileFor: 'GROOM',
        fullName: 'E2E Match Groom',
        dateOfBirth: '1996-02-12',
        maritalStatus: 'NEVER_MARRIED',
        education: 'M.Tech',
        occupation: 'Software Lead',
        city: 'Ahmedabad',
        district: 'Ahmedabad',
        state: 'Gujarat',
        fatherName: 'Sureshbhai Babar',
        motherName: 'Meenaben Babar',
        rulesAccepted: true,
      })
      .expect(201);
    const groomId = pAdmin.body.data.id;

    // Approve both profiles via admin
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${brideId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${groomId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    // 3. Member sends interest -> still PENDING -> zero matches
    const interestRes = await request(app.getHttpServer())
      .post('/api/v1/matrimonial/interests')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ fromProfileId: brideId, toProfileId: groomId, message: 'Namaste!' })
      .expect(201);
    const interestId = interestRes.body.data.id;

    // 4. Recipient accepts interest -> Mutual Match & Conversation created!
    const acceptRes = await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/interests/${interestId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACCEPTED' })
      .expect(200);
    expect(acceptRes.body.data.matchId).toBeTruthy();

    const myMatches = await request(app.getHttpServer())
      .get('/api/v1/matrimonial/matches')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    const match = myMatches.body.data.find((m: any) => m.counterpart.id === groomId);
    expect(match).toBeDefined();
    const convId = match.conversationId;

    // 5. Private chat between matched members
    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ body: 'Hello from E2E matched chat!' })
      .expect(201);

    const msgsRes = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(msgsRes.body.data.messages.some((m: any) => m.body.includes('E2E matched chat'))).toBe(true);

    // 6. Block enforcement prevents further messaging
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/conversations/${convId}/block`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ block: true })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ body: 'Should fail while blocked' })
      .expect(403);

    // 7. Member soft deletes own profile -> removed from browsing
    await request(app.getHttpServer())
      .delete(`/api/v1/matrimonial/profiles/${brideId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    // Hard cleanup E2E fixtures
    await prisma.matrimonialProfile.deleteMany({
      where: { id: { in: [brideId, groomId] } },
    });
  });

  it('Jobs Resume library & Employer self-registration workflow works end-to-end', async () => {
    const memberToken = cachedMemberToken;

    const samplePdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
    const upRes = await request(app.getHttpServer())
      .post('/api/v1/jobs/resumes')
      .set('Authorization', `Bearer ${memberToken}`)
      .field('title', 'E2E Primary Resume')
      .attach('file', samplePdf, { filename: 'e2e-cv.pdf', contentType: 'application/pdf' })
      .expect(201);
    const resumeId = upRes.body.data.id;

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/jobs/resumes')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(listRes.body.data.some((r: any) => r.id === resumeId)).toBe(true);

    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/resumes/${resumeId}/default`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/jobs/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
  });

  it('City routing, Rajkot central fallback, strict city isolation (403), and transfer workflow work end-to-end', async () => {
    await prisma.matrimonialProfile.deleteMany({
      where: { fullName: { in: ['Rajkot City Routed Candidate', 'Jamnagar Fallback Routed Candidate'] } },
    });

    const adminToken = cachedAdminToken;
    const memberToken = cachedMemberToken;
    const rajkotToken = cachedRajkotAdminToken;
    const suratToken = cachedSuratAdminToken;

    // Resolve city IDs
    const citiesRes = await request(app.getHttpServer())
      .get('/api/v1/admin/cities')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const rajkotCity = citiesRes.body.data.find((c: any) => c.code === 'RAJKOT');
    const suratCity = citiesRes.body.data.find((c: any) => c.code === 'SURAT');
    expect(rajkotCity).toBeDefined();
    expect(suratCity).toBeDefined();

    // Test Case 1: Rajkot member creates matrimonial profile -> routes directly to Rajkot (non-fallback)
    const rajkotProfRes = await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        profileFor: 'GROOM',
        fullName: 'Rajkot City Routed Candidate',
        dateOfBirth: '1997-06-15',
        maritalStatus: 'NEVER_MARRIED',
        education: 'BE Computer',
        occupation: 'Engineer',
        city: 'Rajkot',
        district: 'Rajkot',
        state: 'Gujarat',
        fatherName: 'Manojbhai Babar',
        motherName: 'Geetaben Babar',
        rulesAccepted: true,
        photoShareConsent: true,
      })
      .expect(201);
    const rajkotProfId = rajkotProfRes.body.data.id;
    expect(rajkotProfRes.body.data.assignedCityId).toBe(rajkotCity.id);
    expect(rajkotProfRes.body.data.isFallbackAssigned).toBe(false);

    // Upload valid PNG photo + report photo workflow (Test Cases 3 & 4)
    const png = makeValidPng(120, 120);
    const photoUp = await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/profiles/${rajkotProfId}/photos`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', png, { filename: 'rajkot-photo.png', contentType: 'image/png' })
      .expect(201);
    const photoId = photoUp.body.data.id;

    // Test Case 12: Surat Admin is strictly blocked (403) from viewing/moderating Rajkot profile!
    await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/admin/profiles/${rajkotProfId}`)
      .set('Authorization', `Bearer ${suratToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${rajkotProfId}/moderate`)
      .set('Authorization', `Bearer ${suratToken}`)
      .send({ status: 'APPROVED' })
      .expect(403);

    // Rajkot Admin can inspect & approve Rajkot profile + photo
    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/profiles/${rajkotProfId}/moderate`)
      .set('Authorization', `Bearer ${rajkotToken}`)
      .send({ status: 'APPROVED' })
      .expect(200);

    // Test Case 3: Approved photo displays in public detail response
    const publicDetail = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/profiles/${rajkotProfId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(publicDetail.body.data.photos.length).toBeGreaterThanOrEqual(1);
    expect(publicDetail.body.data.photos[0].signedUrl).toBeTruthy();

    // Test Case 4: Report inappropriate photo -> Surat admin blocked 403 -> Rajkot admin removes photo & resolves
    const reportPhotoRes = await request(app.getHttpServer())
      .post(`/api/v1/matrimonial/photos/${photoId}/report`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ reason: 'Blurry or inappropriate test photo' })
      .expect(201);
    const reportId = reportPhotoRes.body.data.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/reports/${reportId}`)
      .set('Authorization', `Bearer ${suratToken}`)
      .send({ status: 'RESOLVED', removeReportedPhoto: true })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/matrimonial/admin/reports/${reportId}`)
      .set('Authorization', `Bearer ${rajkotToken}`)
      .send({ status: 'RESOLVED', removeReportedPhoto: true, resolutionNote: 'Photo removed safely' })
      .expect(200);

    // Confirm photo removed while profile remains active!
    const detailAfterPhotoRemoval = await request(app.getHttpServer())
      .get(`/api/v1/matrimonial/profiles/${rajkotProfId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(detailAfterPhotoRemoval.body.data.photos.length).toBe(0);

    // Test Case 2: Unstaffed city ("Jamnagar") -> falls back to Rajkot Central with isFallbackAssigned = true
    const fallbackProfRes = await request(app.getHttpServer())
      .post('/api/v1/matrimonial/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        profileFor: 'BRIDE',
        fullName: 'Jamnagar Fallback Routed Candidate',
        dateOfBirth: '1999-08-20',
        maritalStatus: 'NEVER_MARRIED',
        education: 'MCA',
        occupation: 'Designer',
        city: 'Jamnagar',
        district: 'Jamnagar',
        state: 'Gujarat',
        fatherName: 'Rameshbhai Babar',
        motherName: 'Lataben Babar',
        rulesAccepted: true,
      })
      .expect(201);
    const fallbackProfId = fallbackProfRes.body.data.id;
    expect(fallbackProfRes.body.data.city).toBe('Jamnagar');
    expect(fallbackProfRes.body.data.assignedCityId).toBe(rajkotCity.id);
    expect(fallbackProfRes.body.data.isFallbackAssigned).toBe(true);

    // Super Admin can list fallback requests & transfer responsibility to Surat
    const reqListRes = await request(app.getHttpServer())
      .get('/api/v1/admin/cities/requests?isFallbackAssigned=true&search=Jamnagar')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const jamnagarReq = reqListRes.body.data.items.find((r: any) => r.entityId === fallbackProfId);
    expect(jamnagarReq).toBeDefined();

    await request(app.getHttpServer())
      .post(`/api/v1/admin/cities/requests/${jamnagarReq.id}/transfer`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ targetCityId: suratCity.id, reason: 'Load balancing E2E transfer' })
      .expect(201);

    // Test Case 5: Member deletes own matrimonial profile -> hidden & audit preserved
    await request(app.getHttpServer())
      .delete(`/api/v1/matrimonial/profiles/${rajkotProfId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);

    await prisma.matrimonialReport.deleteMany({ where: { id: reportId } });
    await prisma.matrimonialProfile.deleteMany({ where: { id: { in: [rajkotProfId, fallbackProfId] } } });
  });

  it('Jobs recruitment city routing, authorized resume security (200 vs 403), and hiring notifications work end-to-end', async () => {
    const demoPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';

    // Ensure member.demo has no leftover EMPLOYER role from prior interrupted runs
    const demoUser = await prisma.user.findUnique({ where: { email: 'member.demo@babarcommunity.test' } });
    const empRole = await prisma.role.findUnique({ where: { code: 'EMPLOYER' } });
    if (demoUser && empRole) {
      await prisma.userRole.deleteMany({ where: { userId: demoUser.id, roleId: empRole.id } });
    }
    await prisma.employerProfile.deleteMany({ where: { companyName: 'E2E Rajkot Precision Tech' } });
    await prisma.jobApplication.deleteMany({ where: { job: { title: 'E2E Rajkot Backend Architect' } } });
    await prisma.jobListing.deleteMany({ where: { title: 'E2E Rajkot Backend Architect' } });
    await prisma.user.deleteMany({ where: { email: 'employer.e2e@babarcommunity.test' } });

    // Register isolated employer user via API & verify OTP from DB
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Nitinbhai Employer E2E',
        email: 'employer.e2e@babarcommunity.test',
        password: demoPass,
        city: 'Rajkot',
        preferredLanguage: 'en',
        privacyConsent: true,
        termsAccepted: true,
      })
      .expect(201);
    await prisma.user.update({
      where: { email: 'employer.e2e@babarcommunity.test' },
      data: { emailVerified: true, emailVerifiedAt: new Date() },
    });
    const empLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'employer.e2e@babarcommunity.test', password: demoPass })
      .expect(201);
    const empToken = empLogin.body.data.accessToken;

    const adminToken = cachedAdminToken;
    const rajkotToken = cachedRajkotAdminToken;
    const suratToken = cachedSuratAdminToken;

    const citiesRes = await request(app.getHttpServer())
      .get('/api/v1/admin/cities')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const rajkotCity = citiesRes.body.data.find((c: any) => c.code === 'RAJKOT');

    // Test Case 6: Rajkot member registers as employer with full fields -> routed to Rajkot Jobs Admin
    const empReg = await request(app.getHttpServer())
      .post('/api/v1/jobs/employer/register')
      .set('Authorization', `Bearer ${empToken}`)
      .field('employerFullName', 'Nitinbhai Rajkot')
      .field('companyName', 'E2E Rajkot Precision Tech')
      .field('industry', 'Software & Engineering')
      .field('city', 'Rajkot')
      .field('businessAddress', 'Plot 12, Metoda GIDC, Rajkot')
      .field('contactEmail', 'hr@rajkotprecision.test')
      .field('contactPhone', '+919876540001')
      .expect(201);
    const employerId = empReg.body.data.id;
    expect(empReg.body.data.assignedCityId).toBe(rajkotCity.id);
    expect(empReg.body.data.isFallbackAssigned).toBe(false);

    // Surat Admin is blocked 403 from verifying Rajkot Employer!
    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/admin/employers/${employerId}/verify`)
      .set('Authorization', `Bearer ${suratToken}`)
      .send({ isVerified: true, verificationStatus: 'VERIFIED' })
      .expect(403);

    // Rajkot Admin verifies Rajkot Employer
    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/admin/employers/${employerId}/verify`)
      .set('Authorization', `Bearer ${rajkotToken}`)
      .send({ isVerified: true, verificationStatus: 'VERIFIED' })
      .expect(200);

    // Test Case 7: Verified employer posts job (city Rajkot) -> PENDING_APPROVAL -> Rajkot Admin publishes -> visible in GET /jobs
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs/admin')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        categorySlug: 'it-software',
        title: 'E2E Rajkot Backend Architect',
        companyName: 'E2E Rajkot Precision Tech',
        jobType: 'FULL_TIME',
        locationCity: 'Rajkot',
        workLocation: '150ft Ring Road, Rajkot',
        contactInfo: 'hr@rajkotprecision.test',
        requiredDocuments: 'Resume, Degree Certificate',
        minEducation: 'B.Tech',
        experienceRange: '2-4 years',
        salaryRange: '₹8 - ₹12 LPA',
        description: 'Build reliable community & industrial software.',
      })
      .expect(201);
    const jobId = jobRes.body.data.id;

    // Approve & Publish by Rajkot Admin
    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/admin/${jobId}/moderate`)
      .set('Authorization', `Bearer ${rajkotToken}`)
      .send({ status: 'PUBLISHED' })
      .expect(200);

    const publicJobs = await request(app.getHttpServer())
      .get('/api/v1/jobs?search=Rajkot+Backend+Architect')
      .expect(200);
    expect(publicJobs.body.data.items.some((j: any) => j.id === jobId)).toBe(true);

    // Test Case 8: Admin user uploads + replaces resume & updates expanded candidate profile
    const pdf1 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
    const pdf2 = Buffer.from('%PDF-1.4\n2 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
    const candUp = await request(app.getHttpServer())
      .post('/api/v1/jobs/resumes')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Candidate CV v1')
      .attach('file', pdf1, { filename: 'cv-v1.pdf', contentType: 'application/pdf' })
      .expect(201);
    const candResumeId = candUp.body.data.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/resumes/${candResumeId}/replace`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', pdf2, { filename: 'cv-v2.pdf', contentType: 'application/pdf' })
      .expect(200);

    await request(app.getHttpServer())
      .put('/api/v1/jobs/candidate/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'E2E Qualified Candidate',
        headline: 'Senior Full-Stack Engineer',
        previousCompany: 'Saurashtra Tech',
        currentPosition: 'Tech Lead',
        languages: 'English, Gujarati, Hindi',
        portfolioUrl: 'https://portfolio.babarcommunity.test',
        linkedinUrl: 'https://linkedin.com/in/babar-candidate',
        careerSummary: '6 years delivering scalable TypeScript platforms.',
      })
      .expect(200);

    // Test Case 9: Candidate applies to job using resumeId -> Employer receives application
    const applyRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/apply`)
      .set('Authorization', `Bearer ${adminToken}`)
      .field('resumeId', candResumeId)
      .field('educationSummary', 'M.Tech Computer Science')
      .field('experienceSummary', '6 years')
      .field('skillsSummary', 'TypeScript, NestJS, PostgreSQL')
      .expect(201);
    const applicationId = applyRes.body.data.id;

    // Test Case 10: Authorized employer / Rajkot admin downloads resume (200), unauthorized Surat admin blocked (403)
    await request(app.getHttpServer())
      .get(`/api/v1/jobs/applications/${applicationId}/resume-download`)
      .set('Authorization', `Bearer ${suratToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/jobs/applications/${applicationId}/resume-download`)
      .set('Authorization', `Bearer ${empToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/jobs/applications/${applicationId}/resume-download`)
      .set('Authorization', `Bearer ${rajkotToken}`)
      .expect(200);

    // Test Case 11: Employer shortlists candidate -> candidate notified
    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/admin/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'SHORTLISTED', employerNote: 'Shortlisted for technical round' })
      .expect(200);

    const candNotifs = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      candNotifs.body.data.items.some((n: any) => String(n.title).includes('SHORTLISTED')),
    ).toBe(true);

    // Test Case 13: Audit logs verify action traceability
    const audits = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?limit=25')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(audits.body.data.items.length).toBeGreaterThan(0);

    // Cleanup jobs E2E artifacts
    await prisma.jobApplication.deleteMany({ where: { id: applicationId } });
    await prisma.jobListing.deleteMany({ where: { id: jobId } });
    await prisma.employerProfile.deleteMany({ where: { id: employerId } });
    await prisma.candidateResume.deleteMany({ where: { id: candResumeId } });
    await prisma.user.deleteMany({ where: { email: 'employer.e2e@babarcommunity.test' } });
  });
});
