# Admin Development Setup and Auth Walkthrough

This document guides developers through setting up the local admin environment, creating the initial administrator, enrolling in Multi-Factor Authentication (MFA), and recovering from lost tokens or authenticators.

---

## 1. Environment Configuration

The Admin Single Page Application (SPA) runs on Vite at `http://localhost:5173`.
The API runs at `http://localhost:4000`.

To allow credentials (cookies) and cross-origin preflight requests during development:

1. In `apps/api/.env`, ensure:
   ```env
   ADMIN_ORIGIN="http://localhost:5173"
   ```
2. In `apps/admin/.env` (or `.env.local`):
   ```env
   VITE_API_URL="/api/v1"
   ```
   *Note: In development, Vite proxies `/api` requests to `http://localhost:4000`, matching `ADMIN_ORIGIN` headers.*

---

## 2. Creating the First Administrator

Initial admin creation requires interactive terminal access (TTY) to avoid credential leakage:

```bash
pnpm admin:create
```

1. Enter the administrator's **Email address**, **Full name**, and a strong **Password** (minimum 12 characters).
2. The CLI securely hashes the password with Argon2id and generates a one-time MFA enrollment token.
3. The terminal displays the token:
   ```text
   ================================================================
   MFA ENROLLMENT TOKEN (VALID FOR 1 HOUR):
   <token>
   ================================================================
   ```
4. Copy this token.

---

## 3. Initial MFA Enrollment

Navigate to the Admin SPA in your browser:

1. **Access Enrollment**:
   - Go to `http://localhost:5173/enroll`
   - Or direct link: `http://localhost:5173/enroll?token=<token>` (the token is immediately stripped from the address bar via `history.replaceState` for security).
2. **Initiate Setup**:
   - Enter your email, password, and the enrollment token.
   - Click **Verify and Continue**.
3. **Scan QR Code & Enter TOTP**:
   - The setup screen displays an `otpauth://` QR code rendered purely in the browser (SVG, zero network calls) and a monospace secret fallback with a Copy button.
   - Scan the QR code using an authenticator app (e.g. 1Password, Google Authenticator, Aegis).
   - Enter the current 6-digit TOTP verification code.
   - Click **Confirm and Activate**.
4. **Save Recovery Codes**:
   - The confirmation response returns 10 one-time recovery codes (16-character Crockford Base32).
   - Click **Copy All** or **Download as .txt**.
   - Check the mandatory acknowledgement checkbox: `"I have saved these recovery codes in a secure location"`.
   - Click **Continue to Dashboard**.
   - Your session is now fully authenticated.

---

## 4. Signing In

For subsequent sessions:

1. Navigate to `http://localhost:5173/login`.
2. Enter your email and password.
3. Enter either:
   - Your current 6-digit TOTP code from your authenticator app, OR
   - One of your 16-character backup recovery codes (formatted as `xxxx-xxxx-xxxx-xxxx` or 16 continuous characters).
4. Upon successful verification, you are redirected to `/dashboard`.

---

## 5. Troubleshooting & Recovery Procedures

### Lost Enrollment Token
If the 1-hour enrollment token expired or was lost before completing enrollment:

```bash
pnpm admin:reissue-enrollment
```

1. Enter the admin email address in the interactive prompt.
2. A new 1-hour enrollment token is generated and printed to the terminal.
3. Visit `/enroll` to complete initial setup.

### Account Lockout / Reset Lock Counters
If an account is locked due to repeated incorrect password or MFA attempts (SEC-006):

```bash
pnpm admin:unlock
```

1. Enter the administrator's email.
2. The CLI clears all `LoginThrottle` records, resets `failedLoginCount`, and clears `lockedUntil`.

### Lost Authenticator Device / Recovery Codes
- **If an active admin session exists**: An administrator can reset MFA for another user in the admin panel or via `POST /api/v1/admin/users/:id/reset-mfa`.
- **In an emergency**: Connect to MongoDB and clear the user's `mfa` object or run `pnpm admin:unlock`, followed by `pnpm admin:reissue-enrollment` to issue a fresh enrollment token.
