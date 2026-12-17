# Plan: Cognito login for Glow Maze

**Status:** planned, nothing created yet
**Date:** 2026-12-17
**Environment:** dev (`us-east-1`)

## Goal

Visitors must sign in with Amazon Cognito before they can play the game at
<https://main.d3ygo0zdmwrwm.amplifyapp.com/>.

## How it works

```
Open site -> not signed in -> Cognito login page -> back to site with a code
          -> browser exchanges the code for tokens -> game starts
```

- AWS hosts the login page, so the site never handles passwords.
- The flow is OAuth 2.0 authorization code with PKCE, the recommended one for browser apps.

### Known limit

Amplify serves static files, so this login runs in the browser. It hides the game from normal
visitors, but someone technical could still download the HTML and JS files. Real protection comes
with the scores API, where AWS checks the login token on each request.

## Step 1: Terraform module `modules/cognito`

| Resource | Purpose |
|---|---|
| `aws_cognito_user_pool` | Users, email sign-in, password policy, account recovery |
| `aws_cognito_user_pool_client` | Connects the site to Cognito, with **no client secret** |
| `aws_cognito_user_pool_domain` | Address of the login page |
| `aws_cognito_managed_login_branding` | Default style for the login page |

The domain prefix must be unique in the region and can't contain `aws`, `amazon` or `cognito`.

## Step 2: Connect it in `environment/dev`

- [ ] Call the module from `main.tf`.
- [ ] Set the allowed callback and logout URLs:
  - `https://main.d3ygo0zdmwrwm.amplifyapp.com/` (from the Amplify module's `branch_url` output)
  - `http://localhost:8000/` (local testing)
- [ ] Add outputs: region, user pool ID, client ID and login domain.
- [ ] Run `terraform plan`. The Amplify app should not change.
- [ ] Run `terraform apply`.

The URLs must match **exactly**, including the final `/`. The `branch_url` output has no final `/`,
so add it when passing the value to the module.

## Step 3: Website

| File | Change |
|---|---|
| `website/js/config.js` | Add the Terraform output values. They aren't secrets, so they can go in git |
| `website/js/auth.js` (new) | Login, logout and tokens |
| `website/index.html` | Load `auth.js` and add a "Sign out" button |
| `website/js/game.js` | Start the game only after sign-in |

## Step 4: Test and deploy

- [ ] Serve the site locally: `cd website && python3 -m http.server 8000`
- [ ] On <http://localhost:8000/>: sign up, confirm the email, sign in, play, sign out.
- [ ] Push to `main`. Amplify deploys it automatically.
- [ ] Repeat the test on the Amplify URL.

## Decision to confirm

Who can create an account?

| Option | When to choose it |
|---|---|
| **Anyone, with email confirmation (recommended)** | Public game, and it exercises the full sign-up flow |
| Only invited users | To keep the site private for now; an admin creates each user |

## Cost and limits

- Probably $0 at this size, because Cognito has a monthly free tier. Check the
  [pricing page](https://aws.amazon.com/cognito/pricing/) before applying.
- Cognito's built-in email has a low daily limit. That's fine for dev; use Amazon SES for production.

## Later

API Gateway, Lambda and DynamoDB for shared scores, using the same Cognito login to authorize requests.
