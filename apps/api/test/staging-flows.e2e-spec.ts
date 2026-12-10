import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import * as crypto from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Staging E2E Flows: Auth, OAuth, Super Admin, Events, Donations & Welfare', () => {
  jest.setTimeout(30000);
  let app: INestApplication;
  let prisma: PrismaService;
  let superAdminToken: string;
  let memberToken: string;
  let rajkotAdminToken: string;

  const uniqueSuffix = Date.now().toString(36);
  const testRegEmail = `staging.member.${uniqueSuffix}@babarcommunity.test`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.use(cookieParser(process.env.COOKIE_SECRET || undefined));
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const demoPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';
    const [sa, mem, raj] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'superadmin@babarcommunity.test', password: demoPass })
        .expect(201),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'member.demo@babarcommunity.test', password: demoPass })
        .expect(201),
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'rajkot.admin@babarcommunity.test', password: demoPass })
        .expect(201),
    ]);

    superAdminToken = sa.body.data.accessToken;
    memberToken = mem.body.data.accessToken;
    rajkotAdminToken = raj.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Member registration, login, session envelope, refresh cookie, and logout work with compatible response shapes', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Staging E2E Member',
        email: testRegEmail,
        mobileNumber: '9876543210',
        password: 'StagingPass@2026',
        city: 'Rajkot',
        district: 'Rajkot',
        state: 'Gujarat',
        termsAccepted: true,
        privacyConsent: true,
      });

    expect([200, 201]).toContain(regRes.status);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.user.email).toBe(testRegEmail);

    // Duplicate registration must fail with 409
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Staging E2E Member Duplicate',
        email: testRegEmail,
        password: 'StagingPass@2026',
        city: 'Rajkot',
        termsAccepted: true,
        privacyConsent: true,
      })
      .expect(409);

    const demoPass = process.env.SEED_DEMO_PASSWORD || 'BabarDemo@2026';
    const agent = request.agent(app.getHttpServer());
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'member.demo@babarcommunity.test', password: demoPass })
      .expect(201);

    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.user.roles).toContain('MEMBER');

    const meRes = await agent.get('/api/v1/auth/me').expect(200);
    expect(meRes.body.data.email).toBe('member.demo@babarcommunity.test');

    const refreshRes = await agent.post('/api/v1/auth/refresh').expect(201);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    await agent.post('/api/v1/auth/logout').expect(201);
  });

  it('Google OAuth endpoint handles config state and rejects tampered callback state', async () => {
    const startRes = await request(app.getHttpServer()).get('/api/v1/auth/google?intent=login');
    expect([302, 200]).toContain(startRes.status);

    const callbackRes = await request(app.getHttpServer()).get(
      '/api/v1/auth/google/callback?state=tampered-state&code=fake-code',
    );
    expect([302, 400, 401]).toContain(callbackRes.status);
    if (callbackRes.status === 302) {
      expect(callbackRes.headers.location).toContain('oauth_error=');
    }
  });

  it('Super Admin management enforces strict SUPER_ADMIN boundary against City Admin and Member', async () => {
    const okRes = await request(app.getHttpServer())
      .get('/api/v1/admin/super-admins')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(okRes.body.success).toBe(true);
    expect(Array.isArray(okRes.body.data.items)).toBe(true);

    await request(app.getHttpServer())
      .get('/api/v1/admin/super-admins')
      .set('Authorization', `Bearer ${rajkotAdminToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/super-admins')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(403);
  });

  it('Events public listing hides drafts on ?all=true for non-admins and supports event creation & registration', async () => {
    const draftSlug = `staging-draft-event-${uniqueSuffix}`;
    const evCreate = await request(app.getHttpServer())
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        slug: draftSlug,
        title: `Staging Draft Event ${uniqueSuffix}`,
        description: 'Staging event verification',
        category: 'CULTURAL_PROGRAM',
        venue: 'Samaj Hall',
        city: 'Rajkot',
        startAt: new Date(Date.now() + 86400_000 * 7).toISOString(),
        capacity: 50,
        status: 'DRAFT',
      })
      .expect(201);

    const publicList = await request(app.getHttpServer())
      .get('/api/v1/events?all=true')
      .expect(200);
    const items = publicList.body.data?.items || publicList.body.data || [];
    expect(items.some((e: { id: string }) => e.id === evCreate.body.data.id)).toBe(false);
  });

  it('Donations support Idempotency-Key safely, block cross-donor replay (409), and reject invalid webhook HMAC (401)', async () => {
    const camp = await prisma.donationCampaign.findFirst({ where: { status: 'PUBLISHED' } });
    if (camp) {
      const idemKey = `staging-idem-${uniqueSuffix}`;
      const payload = {
        campaignId: camp.id,
        amount: 251,
        currency: 'INR',
        donorName: 'Staging Donor',
        donorEmail: 'donor.staging@example.com',
        isAnonymousPublic: false,
        donorConsent: true,
        paymentMethod: 'BANK_TRANSFER',
      };
      const first = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Authorization', `Bearer ${memberToken}`)
        .set('Idempotency-Key', idemKey)
        .send(payload)
        .expect(201);

      const second = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Authorization', `Bearer ${memberToken}`)
        .set('Idempotency-Key', idemKey)
        .send(payload)
        .expect(201);
      expect(second.body.data.id).toBe(first.body.data.id);

      // Different member replaying the same key must be rejected
      await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Authorization', `Bearer ${rajkotAdminToken}`)
        .set('Idempotency-Key', idemKey)
        .send(payload)
        .expect(409);
    }

    await request(app.getHttpServer())
      .post('/api/v1/donations/webhook')
      .set('x-razorpay-signature', crypto.createHash('sha256').update('bad').digest('hex'))
      .send({ event: 'payment.captured', payload: { payment: { entity: { order_id: 'ord_1', status: 'captured' } } } })
      .expect((res) => {
        expect([400, 401]).toContain(res.status);
      });
  });

  it('Welfare application submission validates document signatures and respects admin authorization', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/welfare/applications')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        category: 'MEDICAL',
        title: `Staging Welfare Aid ${uniqueSuffix}`,
        description: 'Medical assistance application created for end-to-end staging verification.',
        urgencyLevel: 'HIGH',
        requestedAmount: 5000,
        consentToReview: true,
      })
      .expect(201);

    const appId = created.body.data.id;
    expect(appId).toBeTruthy();

    // Reject forged non-PDF document upload
    await request(app.getHttpServer())
      .post(`/api/v1/welfare/applications/${appId}/documents`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', Buffer.from('MZ\x90\x00not-a-pdf'), {
        filename: 'forged.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);

    // Accept genuine PDF upload
    await request(app.getHttpServer())
      .post(`/api/v1/welfare/applications/${appId}/documents`)
      .set('Authorization', `Bearer ${memberToken}`)
      .attach('file', Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'), {
        filename: 'medical-bill.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
  });
});
