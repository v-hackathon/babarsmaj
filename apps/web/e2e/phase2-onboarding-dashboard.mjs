import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import crypto from 'crypto';

function readLatestDevOtp(email) {
  const outboxDir = path.resolve(process.cwd(), 'storage/private/dev-outbox');
  const sanitized = email.replace(/[^a-zA-Z0-9]/g, '_');
  const files = fs
    .readdirSync(outboxDir)
    .filter((f) => f.includes(sanitized))
    .sort();
  if (files.length === 0) {
    throw new Error(`No dev-outbox email found for ${email}`);
  }
  const latest = JSON.parse(
    fs.readFileSync(path.join(outboxDir, files[files.length - 1]), 'utf8'),
  );
  const match = String(latest.text || '').match(/\b([0-9]{6})\b/);
  if (!match) {
    throw new Error(`No 6-digit OTP found in ${files[files.length - 1]}`);
  }
  return match[1];
}

async function waitPath(page, targetPath, timeout = 12000) {
  await page.waitForFunction(
    (p) => window.location.pathname === p,
    targetPath,
    { timeout },
  );
}

const require = createRequire(import.meta.url);
const { chromium } = require(
  path.resolve(process.cwd(), 'apps/api/node_modules/playwright-core'),
);
const { PrismaClient } = require(
  path.resolve(process.cwd(), 'node_modules/@prisma/client'),
);
const argon2 = require(
  path.resolve(process.cwd(), 'apps/api/node_modules/argon2'),
);

const BASE_URL = 'http://127.0.0.1:3100';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR = path.resolve(
  'C:/Users/Vaibhav/.gemini/antigravity/brain/b628e08b-a890-4e8a-a288-a5a3ca2e2647',
);
const LOCAL_DB_URL =
  'postgresql://babar_ci:babar_ci_password@127.0.0.1:5432/babar_ci_test?schema=public';
const DEMO_PASS = process.env.SEED_DEMO_PASSWORD || 'CiDemoPassword@2026';

async function run() {
  const prisma = new PrismaClient({ datasources: { db: { url: LOCAL_DB_URL } } });
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const createdUserIds = [];
  const results = [];
  const suffix = Date.now().toString(36);

  try {
    // Prepare pre-existing incomplete member & incomplete scoped city admin in local test DB
    const memberRole = await prisma.role.findUniqueOrThrow({ where: { code: 'MEMBER' } });
    const scopedRole = await prisma.role.findUniqueOrThrow({ where: { code: 'MODERATOR' } });

    const incompleteEmail = `incomplete.pw.${suffix}@babarcommunity.test`;
    const incompleteUser = await prisma.user.create({
      data: {
        email: incompleteEmail,
        fullName: 'Incomplete PW Member',
        passwordHash: await argon2.hash('TestPass@123', { type: argon2.argon2id }),
        emailVerified: true,
        privacyConsentAt: null,
        termsAcceptedAt: null,
        preferredLanguage: 'en',
        userRoles: { create: { roleId: memberRole.id } },
        memberProfile: {
          create: {
            memberNumber: `BC-PWI-${suffix}`,
            fullName: 'Incomplete PW Member',
            city: 'Surat',
            profileCompleted: false,
            onboardingStep: 1,
          },
        },
      },
    });
    createdUserIds.push(incompleteUser.id);

    const completeEmail = `complete.pw.${suffix}@babarcommunity.test`;
    const completeUser = await prisma.user.create({
      data: {
        email: completeEmail,
        fullName: 'Complete PW Member',
        passwordHash: await argon2.hash('TestPass@123', { type: argon2.argon2id }),
        emailVerified: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        preferredLanguage: 'en',
        userRoles: { create: { roleId: memberRole.id } },
        memberProfile: {
          create: {
            memberNumber: `BC-PWC-${suffix}`,
            fullName: 'Complete PW Member',
            dateOfBirth: new Date('1991-06-15'),
            city: 'Rajkot',
            profileCompleted: true,
            onboardingStep: 5,
            profileCompletedAt: new Date(),
          },
        },
      },
    });
    createdUserIds.push(completeUser.id);

    const linkUserEmail = `googlelink.pw.${suffix}@babarcommunity.test`;
    const linkUser = await prisma.user.create({
      data: {
        email: linkUserEmail,
        fullName: 'Link Target User',
        passwordHash: await argon2.hash('LinkPass@123', { type: argon2.argon2id }),
        emailVerified: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        preferredLanguage: 'en',
        userRoles: { create: { roleId: memberRole.id } },
        memberProfile: {
          create: {
            memberNumber: `BC-PWL-${suffix}`,
            fullName: 'Link Target User',
            dateOfBirth: new Date('1994-06-15'),
            city: 'Vadodara',
            profileCompleted: true,
            onboardingStep: 5,
          },
        },
      },
    });
    createdUserIds.push(linkUser.id);

    const rawLinkToken = `pw-link-${crypto.randomBytes(20).toString('hex')}`;
    await prisma.oAuthPendingLink.create({
      data: {
        userId: linkUser.id,
        provider: 'google',
        providerSubject: `gsub-pw-${suffix}`,
        providerEmail: linkUserEmail,
        tokenHash: crypto.createHash('sha256').update(rawLinkToken).digest('hex'),
        appTarget: 'member',
        returnTo: '/dashboard',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const scopedAdminEmail = `modadmin.pw.${suffix}@babarcommunity.test`;
    const scopedAdmin = await prisma.user.create({
      data: {
        email: scopedAdminEmail,
        fullName: 'Moderator Officer PW',
        passwordHash: await argon2.hash('AdminPass@123', { type: argon2.argon2id }),
        emailVerified: true,
        privacyConsentAt: new Date(),
        termsAcceptedAt: new Date(),
        preferredLanguage: 'en',
        userRoles: { create: { roleId: scopedRole.id } },
        websiteAdminProfiles: {
          create: {
            tier: 'CITY_ADMIN',
            roleCode: 'MODERATOR',
            fullName: 'Education Officer PW',
            designationEn: 'Education Coordinator',
            designationGu: 'શિક્ષણ સંયોજક',
            designationHi: 'शिक्षा समन्वयक',
            onboardingCompleted: false,
            isActive: true,
          },
        },
      },
    });
    createdUserIds.push(scopedAdmin.id);

    // 1. New Registration -> Email OTP / Direct Onboarding Wizard + Resume + Complete
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addCookies([{ name: 'bc_locale', value: 'en', url: BASE_URL }]);
      const page = await ctx.newPage();

      // Dismiss welcome intro if needed
      await page.addInitScript(() => {
        window.sessionStorage.setItem('bc_welcome_tab_shown', '1');
      });

      const regEmail = `newreg.pw.${suffix}@babarcommunity.test`;
      await page.goto(`${BASE_URL}/register`, { waitUntil: 'load' });
      await page.locator('input[name="fullName"]').fill('New Playwright Member');
      await page.locator('input[name="email"]').fill(regEmail);
      await page.locator('input[name="password"]').fill('NewUser@123');
      await page.locator('input[name="privacyConsent"]').check();
      await page.locator('input[name="termsAccepted"]').check();

      await page.locator('button[type="submit"]').click();
      // Handle Email Verification OTP step when emailVerificationRequired=true
      const otpPrompt = page.getByText(/Verification code sent to/i);
      await otpPrompt.waitFor({ state: 'visible', timeout: 8000 }).catch(() => undefined);
      if (await otpPrompt.isVisible()) {
        await page.waitForTimeout(300);
        const otp = readLatestDevOtp(regEmail);
        await page.locator('input[maxlength="6"]').fill(otp);
        await page.locator('button[type="submit"]').click();
      }
      await waitPath(page, '/onboarding/profile');
      await page.getByTestId('member-onboarding-wizard').waitFor({ state: 'visible', timeout: 6000 });

      const newUserRec = await prisma.user.findUnique({ where: { email: regEmail } });
      if (newUserRec) createdUserIds.push(newUserRec.id);

      await page.getByTestId('onboarding-dob').fill('1996-04-12');
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2-onboarding-desktop.png') });

      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-city').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('onboarding-city').fill('Rajkot');
      await page.getByTestId('onboarding-save-progress').click();
      await page.waitForTimeout(400);

      // Reload verifies interrupted onboarding resumes from backend state with saved City
      await page.reload({ waitUntil: 'load' });
      await page.getByTestId('onboarding-city').waitFor({ state: 'visible', timeout: 6000 });
      assert.strictEqual(await page.getByTestId('onboarding-city').inputValue(), 'Rajkot');

      // Step 2 -> Step 3 -> Step 4 -> Step 5 -> Complete
      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-mobile').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-village').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-complete-submit').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('onboarding-complete-submit').click();

      await waitPath(page, '/dashboard');

      // Refresh must keep complete member on /dashboard
      await page.reload({ waitUntil: 'load' });
      await page.getByTestId('easy-member-dashboard').waitFor({ state: 'visible', timeout: 6000 });
      assert(new URL(page.url()).pathname === '/dashboard');

      results.push({ test: '1. New Registration + Email OTP + Save/Resume Onboarding + Dashboard', passed: true });
      await ctx.close();
    }

    // 2. Existing Incomplete Member Login (missing DOB & unconsented) -> completes only missing items
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addCookies([{ name: 'bc_locale', value: 'en', url: BASE_URL }]);
      const page = await ctx.newPage();

      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
      await page.locator('input[type="email"]').fill(incompleteEmail);
      await page.locator('input[type="password"]').fill('TestPass@123');
      await page.locator('button[type="submit"]').click();

      await waitPath(page, '/onboarding/profile');
      await page.getByTestId('onboarding-dob').waitFor({ state: 'visible', timeout: 6000 });
      await page.getByTestId('onboarding-dob').fill('1993-09-09');
      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-city').waitFor({ state: 'visible', timeout: 5000 });
      assert.strictEqual(await page.getByTestId('onboarding-city').inputValue(), 'Surat');

      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-mobile').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('onboarding-next').click();
      await page.getByTestId('onboarding-village').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('onboarding-next').click();

      // Explicitly check consent (MUST be unchecked before clicking)
      const privacyCb = page.getByTestId('onboarding-privacy-checkbox');
      const termsCb = page.getByTestId('onboarding-terms-checkbox');
      assert.strictEqual(await privacyCb.isChecked(), false, 'Consent must NOT be pre-checked');
      assert.strictEqual(await termsCb.isChecked(), false, 'Terms must NOT be pre-checked');
      await privacyCb.check();
      await termsCb.check();

      await page.getByTestId('onboarding-complete-submit').click();
      await waitPath(page, '/dashboard');

      results.push({ test: '2. Incomplete Member Pre-Fill + Unchecked Explicit Consent', passed: true });
      await ctx.close();
    }

    // 3. Google Account Link Confirmation UI (Password + Replay Guard)
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addCookies([{ name: 'bc_locale', value: 'en', url: BASE_URL }]);
      const page = await ctx.newPage();

      await page.goto(`${BASE_URL}/login?oauth_link=${encodeURIComponent(rawLinkToken)}`, {
        waitUntil: 'load',
      });
      await page.locator('input[type="password"]').waitFor({ state: 'visible', timeout: 6000 });
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2-oauth-link-desktop.png') });

      await page.locator('input[type="password"]').fill('LinkPass@123');
      await page.locator('button[type="submit"]').click();
      await waitPath(page, '/dashboard');

      // Visiting consumed token again displays expired notice
      await page.goto(`${BASE_URL}/login?oauth_link=${encodeURIComponent(rawLinkToken)}`, {
        waitUntil: 'load',
      });
      await page.getByRole('button', { name: /Back to Sign In/i }).waitFor({ state: 'visible', timeout: 6000 });

      results.push({ test: '3. Google Account Link UI Confirmation + Expiry Check', passed: true });
      await ctx.close();
    }

    // 4. Existing Complete Member Login -> Direct /dashboard + Search + Security App Updates Card + Admin Block
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addCookies([{ name: 'bc_locale', value: 'en', url: BASE_URL }]);
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        window.sessionStorage.setItem('bc_welcome_tab_shown', '1');
      });

      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
      await page.locator('input[type="email"]').fill(completeEmail);
      await page.locator('input[type="password"]').fill('TestPass@123');
      await page.locator('button[type="submit"]').click();

      await waitPath(page, '/dashboard');
      await page.getByTestId('easy-member-dashboard').waitFor({ state: 'visible', timeout: 6000 });

      // Service search & empty search state
      const searchInput = page.getByTestId('dashboard-service-search');
      await searchInput.fill('Matrimonial');
      await page.waitForTimeout(150);
      await searchInput.fill('xyznonexistentservice');
      await page.getByTestId('dashboard-search-empty').waitFor({ state: 'visible', timeout: 3000 });
      await page.getByRole('button', { name: /Clear Search/i }).click();

      // App version card on /account/security
      await page.goto(`${BASE_URL}/account/security`, { waitUntil: 'load' });
      await page.getByTestId('app-version-card-member').waitFor({ state: 'visible', timeout: 6000 });

      // Member attempting /admin is blocked
      await page.goto(`${BASE_URL}/admin`, { waitUntil: 'load' });
      await page.waitForTimeout(600);
      assert.strictEqual(await page.getByTestId('admin-sidebar').count(), 0);

      // Member attempting /admin/login sees member notice
      await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
      await page.getByTestId('admin-login-member-blocked').waitFor({ state: 'visible', timeout: 6000 });

      results.push({ test: '4. Existing Member Dashboard + Version Card + Member/Admin Isolation', passed: true });
      await ctx.close();
    }

    // 5. Dedicated /admin/login (No Public Signup) + Scoped Admin Onboarding + Super Admin App Releases
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addCookies([{ name: 'bc_locale', value: 'en', url: BASE_URL }]);
      const page = await ctx.newPage();

      await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
      await page.getByTestId('admin-no-public-reg-notice').waitFor({ state: 'visible', timeout: 6000 });
      assert.strictEqual(await page.locator('a[href="/register"]').count(), 0, 'Public signup link must NOT appear on /admin/login');
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2-admin-login-desktop.png') });

      // Sign in as incomplete scoped EDUCATION_ADMIN -> /admin/onboarding -> /admin scoped workspace
      await page.getByTestId('admin-login-email').fill(scopedAdminEmail);
      await page.getByTestId('admin-login-password').fill('AdminPass@123');
      await page.getByTestId('admin-login-submit').click();

      await waitPath(page, '/admin/onboarding');
      await page.locator('button[type="submit"]').click();
      await waitPath(page, '/admin');
      await page.getByTestId('scoped-admin-modules').waitFor({ state: 'visible', timeout: 6000 });

      // Non-Super-Admin blocked on /admin/settings/app-releases
      await page.goto(`${BASE_URL}/admin/settings/app-releases`, { waitUntil: 'load' });
      await page.getByText(/Unauthorized|Access Denied|Insufficient/i).first().waitFor({ state: 'visible', timeout: 6000 });

      // Clear session and log in as Super Admin -> verifies APK release management UI
      await ctx.clearCookies();
      await page.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
      await page.getByTestId('admin-login-email').fill('superadmin@babarcommunity.test');
      await page.getByTestId('admin-login-password').fill(DEMO_PASS);
      await page.getByTestId('admin-login-submit').click();
      await waitPath(page, '/admin');

      await page.goto(`${BASE_URL}/admin/settings/app-releases`, { waitUntil: 'load' });
      await page.getByText(/Publish New Android Release/i).waitFor({ state: 'visible', timeout: 6000 });

      results.push({ test: '5. Dedicated /admin/login + Admin Onboarding + Super Admin App Releases', passed: true });
      await ctx.close();
    }

    // 6. Mobile Dashboard Navigation (390x844) + Multilingual Checks (EN, GU, HI)
    {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      await ctx.addCookies([{ name: 'bc_locale', value: 'en', url: BASE_URL }]);
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        window.sessionStorage.setItem('bc_welcome_tab_shown', '1');
      });

      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
      await page.locator('input[type="email"]').fill(completeEmail);
      await page.locator('input[type="password"]').fill('TestPass@123');
      await page.locator('button[type="submit"]').click();
      await waitPath(page, '/dashboard');

      await page.getByTestId('app-bottom-nav').waitFor({ state: 'visible', timeout: 6000 });
      const mobileLayout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > 390,
        bottomNavHeight:
          document.querySelector('[data-testid="app-bottom-nav"]')?.getBoundingClientRect().height || 0,
      }));
      assert(!mobileLayout.overflow, 'Mobile dashboard horizontal overflow detected');
      assert(mobileLayout.bottomNavHeight >= 48, 'Bottom nav height too small');

      // Verify exact 5 universal bottom nav tabs (Home, Community, Directory, Events, Profile)
      for (const tabKey of ['home', 'community', 'directory', 'events', 'profile']) {
        await page.getByTestId(`bottom-nav-${tabKey}`).waitFor({ state: 'visible', timeout: 4000 });
      }

      // Switch languages EN -> GU -> HI right inside Mobile Easy Dashboard
      const dash = page.getByTestId('easy-member-dashboard');
      await dash.getByRole('button', { name: 'ગુજરાતી' }).click();
      await page.waitForFunction(() => document.body.textContent?.includes('વારંવાર વપરાતી સેવાઓ'), {
        timeout: 4000,
      });

      await dash.getByRole('button', { name: 'हिन्दी' }).click();
      await page.waitForFunction(() => document.body.textContent?.includes('अक्सर उपयोग की जाने वाली सेवाएं'), {
        timeout: 4000,
      });

      await dash.getByRole('button', { name: 'English' }).click();
      await page.waitForFunction(() => document.body.textContent?.includes('Frequently Used Services'), {
        timeout: 4000,
      });

      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'phase2-easy-dashboard-mobile.png') });

      results.push({ test: '6. Mobile Easy Dashboard + Universal Bottom Nav + EN/GU/HI', passed: true });
      await ctx.close();
    }

    console.log(JSON.stringify({ allPassed: true, results }, null, 2));
  } finally {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => undefined);
    }
    await prisma.user
      .deleteMany({ where: { email: { contains: '.pw.' } } })
      .catch(() => undefined);
    await prisma.$disconnect();
    await browser.close();
  }
}

run().catch((err) => {
  console.error('PHASE 2 PLAYWRIGHT FAILED:', err);
  process.exit(1);
});
