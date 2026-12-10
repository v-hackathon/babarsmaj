# Babar Community — API Documentation

- Base URL: `/api/v1`
- Interactive OpenAPI / Swagger UI: `/api/docs`
- Health Check: `GET /api/v1/health`

## Key Endpoint Groups
- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/password/reset`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/sessions`, `GET /auth/me/export`, `POST /auth/me/deactivate`
- **Members & Families**: `GET/PATCH /members/me`, `POST /members/me/photo`, `POST /members/me/documents`, `GET /members/me/id-card`, `GET /members/directory`, `PATCH /members/:id/status`, `GET/POST /families`, `POST /families/:id/members`, `PATCH /families/members/:id/consent`
- **Matrimonial**: `GET /matrimonial/me`, `GET/POST /matrimonial/profiles`, `GET /matrimonial/profiles/:id`, `GET /matrimonial/profiles/:id/biodata-pdf?locale=gu|hi|en`, `POST /matrimonial/interests`, `PATCH /matrimonial/interests/:id`, `PATCH /matrimonial/admin/profiles/:id/moderate`
- **Education & Careers**: `GET/POST /students/me`, `GET/POST /scholarships`, `POST /scholarships/apply`, `GET/POST /jobs`, `POST /jobs/:id/apply`, `PATCH /jobs/admin/:id/moderate`
- **Events & Conventions**: `GET/POST /conventions`, `GET/POST /events`, `POST /events/:id/register`, `POST /events/admin/check-in`, `GET /events/registrations/:id/certificate`
- **Welfare & Blood Donors**: `POST /welfare/applications`, `PATCH /welfare/admin/applications/:id/transition`, `GET /blood-donors/summary`, `POST /blood-donors/register`, `POST /blood-donors/emergency-request`
- **Finance**: `GET/POST /donations/campaigns`, `POST /donations`, `POST /donations/admin/:id/confirm`, `GET /donations/:id/receipt-pdf`, `POST /donations/webhook`, `POST /expenses`, `PATCH /expenses/admin/:id/approve`
- **CMS & Admin**: `GET /cms/homepage`, `GET /cms/pages/:slug`, `GET/POST /cms/announcements`, `GET /admin/dashboard`, `GET /admin/reports`, `GET /admin/reports/export-csv`, `GET /admin/reports/export-pdf`, `GET/POST /admin/roles`, `GET /admin/audit-logs`
