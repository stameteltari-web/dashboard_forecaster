# Security Rollout Checklist

## 1. Environment

- Rotate every secret that was previously stored in source/config.
- Set required backend env values: `JWT_SECRET`, `DATABASE_URL`, `POSTGRES_PASSWORD`, `N8N_SECRET_KEY`, `CORS_ORIGINS`, `N8N_WEBHOOK_URL`, `GAS_WEBAPP_URL`, `GAS_TEMPLATE_ID_HARIAN`, `GAS_TEMPLATE_ID_MINGGUAN`.
- Set initial admin env only during setup or reset: `INITIAL_ADMIN_USER`, `INITIAL_ADMIN_PASSWORD`.
- Set `ASSET_PROXY_ALLOWED_HOSTS` to the approved image source domains before production.

## 2. Database

- Run from `server`: `npm run db:migrate`.
- Confirm `audit_logs` exists.
- For a fresh install, run `npm run db:setup` with `INITIAL_ADMIN_USER` and `INITIAL_ADMIN_PASSWORD` present.

## 3. n8n Callback Update

- For `/api/sosmed/callback` and `/api/sosmed/finalize`, send either:
  - header `x-webhook-secret: <N8N_SECRET_KEY>`, or
  - body field `key: <N8N_SECRET_KEY>`.
- Keep forwarding the existing payload fields such as `tglId`, `type`, `previews`, `resumeUrl`, and `status`.

## 4. Smoke Test

- Start backend normally.
- From `server`, run public security checks:
  `npm run smoke:security`.
- For authenticated checks, run:
  `SMOKE_ADMIN_USER=<user> SMOKE_ADMIN_PASSWORD=<password> npm run smoke:security`.

Expected results:

- Public health check returns `200`.
- Mutating endpoints without login return `401`.
- Authenticated mutation without CSRF returns `403`.
- Local/private asset proxy target is rejected.
- Unsigned sosmed webhook callback/finalize is rejected.

## 5. Manual Regression

- Login/logout and `/api/auth/me`.
- Save and recall harian, mingguan, and bandara.
- QC pass/update.
- Generate PDF and convert PNG.
- Send sosmed and WhatsApp after n8n callback secret is configured.
- Confirm audit log rows are created for save, QC, PDF, sosmed, admin config, and delete history actions.
