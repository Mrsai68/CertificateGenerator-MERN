# CertiVerify deployment guide

This repository is a monorepo with one React/Vite frontend, one Node/Express API, and two optional Python AI services. Deploy them as independent services. The current repository is prepared for Vercel frontend + Vercel Node API; the Python services need their own Python-capable hosting.

## 1. Frontend — Vercel project

Create a Vercel project from this repository and use these settings:

- **Root Directory:** repository root (./)
- **Framework Preset:** Vite (or Other if Vercel does not detect it)
- **Build Command:** use the committed root vercel.json setting
- **Output Directory:** frontend/dist
- **Production Branch:** feature/fix-existing-project while this work remains on the feature branch; do not deploy or merge to master without approval.

Add this environment variable in Vercel (Production, Preview and Development as needed):

- VITE_API_BASE_URL: the public origin of the separately deployed Node API, e.g. https://your-api-domain.vercel.app. Do not add /api/v1 to the end; frontend API calls already include their route paths.

The VITE_ prefix means the value is public and bundled into browser JavaScript. Never put database credentials, JWT secrets, RSA private keys or AI service keys in frontend variables.

## 2. Node/Express API — separate Vercel project

Create a second Vercel project using the same Git repository:

- **Root Directory:** backend
- **Framework Preset:** Other
- **Build/Output overrides:** keep defaults unless Vercel requests a Node build configuration; backend/vercel.json routes requests to the exported Express app in server.js.
- **Production Branch:** feature/fix-existing-project during this feature-branch validation.

Set these server-side environment variables in the backend Vercel project:

- NODE_ENV=production
- MONGODB_URI — production MongoDB connection string; use a dedicated database/user with least privilege and allow the hosting network as required by your MongoDB provider.
- JWT_SECRET — long, unique random secret (32+ bytes); changing it invalidates existing tokens.
- JWT_EXPIRE=24h (or the institution's chosen lifetime)
- CORS_ORIGINS — comma-separated exact frontend origins, including scheme, e.g. https://your-frontend.vercel.app. Add Preview origins only if needed. No wildcard.
- CERTIFICATE_SIGNING_PRIVATE_KEY and CERTIFICATE_SIGNING_PUBLIC_KEY — matching RSA PEM contents. Keep the private key only in the backend secret store; never commit it or expose it to the frontend.
- FRONTEND_URL — frontend origin used in generated links/mail flows.

Optional AI variables (only after private services are deployed):

- FRAUD_AI_URL, FRAUD_AI_API_KEY
- IMAGE_TAMPER_AI_URL, IMAGE_TAMPER_API_KEY

Use the exact variable names in backend/.env.example. Never paste production secrets into GitHub issues, source files or chat. Set them directly in the hosting dashboard.

After deployment, open https://your-api-domain.vercel.app/api/health. Expected healthy response includes status: UP and database: connected. A 503 means the database is not ready; do not proceed with user testing until it is fixed.

## 3. Python AI services — deploy separately and privately

The two Python services are not part of the Node Vercel function deployment:

- ai-fraud-service — FastAPI + scikit-learn. It returns 503 until a model is trained from institution-reviewed labeled data and placed at the configured model path. No trained model or fabricated training data is included.
- ai-image-tamper-service — FastAPI + OpenCV heuristics. It provides advisory image-review signals, not proof of tampering.

Deploy each from its own directory on a Python-capable host (or another suitable container platform). Bind to the platform-provided port. Configure its API key there and configure the matching URL/key in the Node backend. Restrict network access to the Node backend where possible. Do not expose either service without authentication. Keep both services advisory: neither can independently authenticate, reject or revoke certificates.

## 4. End-to-end smoke-test sequence

Use a non-production/test institution account and test database first.

1. Open the backend /api/health; verify database is connected.
2. Open the frontend and confirm browser requests target the configured API origin (not an old hard-coded URL).
3. Register/login using test accounts; verify invalid credentials are rejected.
4. Submit a test bonafide request and attach a small valid PDF/JPEG/PNG. Verify upload metadata and authorized download; test that another student cannot access it.
5. Approve a test request as an authorized HOD/Admin with RSA keys configured. Verify a PDF is issued and includes certificate ID/hash/signature metadata.
6. Verify the certificate through the public verification route/QR. Confirm that altered snapshot/hash/signature cases fail verification in a controlled test environment.
7. Check role/department access boundaries for Student, HOD and Admin.
8. If the fraud model is trained and deployed, run advisory analysis; otherwise expect service-unavailable and do not label that as a passing ML test.
9. If the OpenCV service is deployed, analyze a supported JPEG/PNG and review its advisory output. PDF image analysis is not supported.
10. Check Vercel function logs and Python service logs for errors. Record the tested deployment URLs, test account roles and outcomes without recording passwords or tokens.

## 5. Important deployment limitations

- GitHub Actions currently validates frontend build, backend JavaScript syntax and Python compilation; it does not perform live database, authentication, file-upload, signature, ML/OpenCV or production end-to-end tests.
- A successful health endpoint is necessary but not sufficient for a complete deployment test.
- The ML service needs reviewed labeled data and a trained model before inference is available.
- RSA key rotation/history support is not implemented for previously issued certificates. Preserve the active key pair securely.
- Previously committed credentials may remain in Git history even after removing the tracked environment file. Rotate any credentials that were ever committed.
- Deployments and secrets are controlled by the account owner in the hosting dashboard; this guide does not claim that a live deployment has been created.
