# Deploying Vichitra Ink to AWS

There is no database and no server. The deploy creates:

- 3 private S3 buckets: the site, the admin app, and the content (JSON + images)
- 2 CloudFront distributions: the public site and the admin
- Cognito for admin login
- a cost alert

Region: **ap-south-1 (Mumbai)**. Expected cost is about ₹10–15 a month before a domain (plus GST).

All commands run from the repo folder in PowerShell or Git Bash.

## 1. One-time AWS setup (in the browser — you do this)

1. Create an AWS account and switch it to the **Paid plan**. Accounts left on the Free plan are closed after 6 months; free-tier credits still apply.
2. Turn on **MFA for the root user**. Don't use root again after setup.
3. Open **IAM Identity Center**, enable it, and create a user with the `AdministratorAccess` permission set. No long-lived access keys are needed.

## 2. One-time setup on this computer

```bash
winget install -e --id Amazon.AWSCLI
```

```bash
aws configure sso --profile vichitra
```

```bash
aws sso login --profile vichitra
```

Then set the profile for this terminal (PowerShell: `$env:AWS_PROFILE = "vichitra"`; Git Bash: `export AWS_PROFILE=vichitra`).

Edit `infra/config/prod.json`:

- Set `budgetEmail`, the address that receives cost alerts. Deploy refuses to run without it.
- Optionally set `account` (empty means "the account you're logged in to").

```bash
npm run verify
```

```bash
npm run bootstrap
```

## 3. Deploy

```bash
npm run deploy:infra
```

```bash
npm run deploy:seed
```

```bash
npm run deploy:web
```

```bash
npm run deploy:admin
```

- `deploy:infra` creates or updates the stack. It asks before widening any permissions.
- `deploy:seed` uploads the starting content. It never overwrites anything already there.
- `deploy:web` and `deploy:admin` print the site and admin URLs (`https://dXXXX.cloudfront.net`).
- Until a domain is attached the site is `noindex`, so Google won't list the CloudFront address.

Later releases: `npm run deploy` (verify → infra → web → admin).

## 4. Create the admin logins

```bash
npm run admin:create-user -- --email owner@example.com
```

- Create one login for the owner and one for the developer. The second login is the recovery path if a phone is lost.
- Cognito emails each person a temporary password and the admin link. The password never shows in the terminal.
- At first sign-in they choose a password and scan a QR code with an authenticator app (Google Authenticator, Microsoft Authenticator…). This is required.

## 5. Attach the domain (after buying one)

`vichitra.com` is already registered by someone else; choose another (see `docs/OWNER-CONFIRMATIONS.md`). Buying it through **Route 53** is simplest.

1. In `infra/config/prod.json` set:
   - `domain.enabled: true`
   - `domain.apex`, e.g. `"vichitraink.com"`
   - `domain.adminHost`, e.g. `"admin.vichitraink.com"`
   - if the domain is in Route 53: `useRoute53: true` and `hostedZoneId`
2. Bootstrap again (this adds us-east-1, where CloudFront certificates must live):
   ```bash
   npm run bootstrap
   ```
3. Create the certificate:
   ```bash
   npm run deploy:infra -- --cert
   ```
   - Without Route 53, it prints DNS records (CNAMEs). Add them at your registrar and keep them forever: renewals need them.
   - `npm run cert:status` shows progress.
   - When it's issued, paste the printed ARN into `domain.certificateArn`.
4. Run `npm run deploy:infra`, then `npm run deploy:web` and `npm run deploy:admin`.
5. DNS records at your registrar (Route 53 users: use alias records):

   | Name                     | Type            | Value                                           |
   | ------------------------ | --------------- | ----------------------------------------------- |
   | apex (`vichitraink.com`) | ALIAS / A-alias | site `dXXXX.cloudfront.net`                     |
   | `www`                    | CNAME           | site `dXXXX.cloudfront.net` (redirects to apex) |
   | `admin`                  | CNAME           | admin `dYYYY.cloudfront.net`                    |

Afterwards:

- the site becomes indexable, with canonical URLs on the new domain;
- `*.cloudfront.net` redirects to the domain;
- no code changes and no Cognito changes are needed.

## Rollback and backups

- **Code:** redeploy an earlier commit (`npm run deploy:web` / `deploy:admin`).
- **Content:** every admin save is a new S3 version.
  - List versions: `npm run content:restore -- --doc settings --list`
  - Restore one: `npm run content:restore -- --doc settings --version <id>`
- **Full local copy:** `npm run backup:pull` saves into `backups/<date>/`.

More operational fixes are in [RUNBOOK.md](RUNBOOK.md).
