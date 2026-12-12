# Dried Dust UI

Angular storefront and admin UI. This folder is an independent Git repository root for deploying the static site to Vercel.

## Local development

Requirements: Node.js 20.19+ (or 22.12+) and npm.

```powershell
npm ci
npm start
```

Open `http://localhost:4200`. The local `public/app-config.js` points to the development API at `http://localhost:8080/api`.

Run the production build and MSG91 integration checks with:

```powershell
npm run build
npm run test:msg91
```

## Deploy to Vercel

1. Create a Vercel project from the `dried-dust-ui` repository. The included `vercel.json` selects the Angular build, static output directory, and SPA fallback routing.
2. Set the project environment variable `API_BASE_URL` to the Render API URL ending in `/api`, for example `https://dried-dust-api.onrender.com/api`.
3. Deploy. The Vercel build writes that public API URL into the built `app-config.js`; do not put secrets in this variable or in the browser app.
4. In the Render API settings, set `CORS_ORIGIN` and `FRONTEND_URL` to the exact deployed Vercel origin, such as `https://dried-dust-ui.vercel.app` (no trailing slash), then redeploy the API.

For OTP sign-in, choose **Sign in → Continue with OTP**, select mobile or email, enter the destination, and send verification. The code field appears on the next step and is focused automatically; if the widget is configured for a Magic Link, follow that link instead. Email/password registration uses SMTP email verification links, which is separate from MSG91 OTP sign-in.

The public MSG91 widget ID and widget token are client-side configuration by design. The MSG91 account authkey, database credentials, admin password, and JWT secret belong only in the API environment.

## MSG91 integration updates

The version marker is in `.msg91/otp-widget.json`. From this folder, check for a newer published integration version with:

```powershell
Invoke-WebRequest -Uri "https://verify.msg91.com/skill/check-version.js" -OutFile "check-version.mjs"
node check-version.mjs
```
