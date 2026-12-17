# Glow Maze

A maze-chase game that runs in the browser, hosted on AWS. Players sign in, play, and share one top 10.

**Play it:** <https://game.estherquispe.click>

- **Website:** plain HTML, CSS and JavaScript, with no build step.
- **Backend:** serverless (Cognito, API Gateway, Lambda, DynamoDB).
- **Infrastructure:** Terraform, with one environment (`dev`) in `us-east-1`.

## Contents

- [The game](#the-game)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Run locally](#run-locally)
- [Deploy](#deploy)
- [Scores API](#scores-api)
- [Security](#security)
- [Logs and troubleshooting](#logs-and-troubleshooting)
- [Cost](#cost)
- [Known limits and next steps](#known-limits-and-next-steps)

## The game

**Christmas edition:** you are Santa collecting snowflakes while naughty baubles hunt you. Gifts make
the baubles flee for a few seconds, and catching them gives bonus points. You start with 3 lives.

| Action | Keys |
|---|---|
| Move | Arrows or WASD (swipe or on-screen pad on touch devices) |
| Start | Enter |
| Pause | P |
| Mute | M |

The code keeps the original names: snowflakes are `orbs`, gifts are `lanterns` and baubles are `wisps`.

## Architecture

![AWS architecture of Glow Maze](infrastructure/doc/architecture.drawio.png)

To edit the diagram, open [`architecture.drawio`](infrastructure/doc/architecture.drawio) in
[draw.io](https://app.diagrams.net), then export the PNG again.

### What happens when someone plays

1. The browser loads the website from **Amplify Hosting**.
2. The player signs in on the **Cognito** login page and returns to the site with tokens.
3. The game calls **API Gateway** with the access token. Without a valid token, the answer is `401`.
4. API Gateway invokes the **Lambda** function.
5. Lambda reads or saves the scores in **DynamoDB**.

### AWS services

| Service | Role | Created by |
|---|---|---|
| Amplify Hosting | Hosts the website with HTTPS and deploys each push to `main` | `modules/amplify` |
| Route 53 | DNS for `estherquispe.click`. Amplify adds the records for `game` | Zone: outside this repo |
| Cognito | Accounts, login page and tokens | `modules/cognito` |
| API Gateway (HTTP API) | Checks tokens, CORS and request limits | `modules/scores-api` |
| Lambda | Validates, saves and lists scores (Python 3.13, arm64) | `modules/scores-api` |
| DynamoDB | One item per player, plus the `leaderboard` index (on-demand) | `modules/scores-api` |
| CloudWatch Logs | API and Lambda logs, kept for 14 days | `modules/scores-api` |
| IAM | Role that gives Lambda only the permissions it needs | `modules/scores-api` |
| S3 | Terraform state, with encryption and locking | Outside this repo |

## Repository layout

```
website/                     the game
  index.html, css/           page and styles
  js/config.js               Cognito IDs and API URL (no secrets)
  js/auth.js                 sign-in and sign-out
  js/scores.js               top 10 and nickname
  js/game.js                 game engine
  Dockerfile                 optional local server (nginx)
infrastructure/
  doc/                       architecture diagram and design plans
  terraform/
    environment/dev/         dev environment: calls the three modules
    modules/amplify/         hosting and custom domain
    modules/cognito/         user pool, app client and login page
    modules/scores-api/      API, Lambda code, table and logs
```

## Run locally

From the root of the repository:

```bash
python3 -m http.server 8000 --directory website
```

Or with Docker:

```bash
docker build -t glow-maze website
docker run -d --name glow-maze -p 8000:8080 glow-maze
docker rm -f glow-maze   # stop and remove it
```

Then open <http://localhost:8000/>. Use exactly this address: the API does not accept other ports or
`127.0.0.1`.

The local site uses the **real dev backend**, so accounts and scores are saved in AWS.

## Deploy

### Website

Push to `main`. Amplify publishes `index.html`, `css/` and `js/` automatically.

### Infrastructure

You need:

- Terraform 1.10 or later, and AWS credentials for the account.
- An S3 bucket for the state, and a Route 53 hosted zone for the domain. Both must already exist.
- A GitHub personal access token, so Amplify can read the repository.

```bash
cd infrastructure/terraform/environment/dev
cp backend.hcl.example backend.hcl          # first time only: set your bucket and region
export TF_VAR_github_access_token=...       # never write it in a file

terraform init -backend-config=backend.hcl
terraform plan
terraform apply
```

Settings that are not secret, such as the region, repository and domain, are in `terraform.tfvars`.

**Only after the first apply:**

1. Copy the outputs to `website/js/config.js`:

   | Output | Setting |
   |---|---|
   | `scores_api_url` | `apiBaseUrl` |
   | `cognito_region` | `region` |
   | `cognito_user_pool_id` | `userPoolId` |
   | `cognito_client_id` | `clientId` |
   | `cognito_login_domain` | `loginDomain` |

2. Push that change to `main`. If no build starts, run the command shown by
   `terraform output -raw first_build_command`.

> **Warning:** in dev, `terraform destroy` also deletes the user accounts and scores. Deletion
> protection and table backups are turned off.

## Scores API

Both routes need the header `Authorization: Bearer <access token>`.

| Request | Body | Answer |
|---|---|---|
| `GET /scores` | None | `{"top": [{"nickname", "score", "level", "you"}], "best": 1200}` |
| `POST /scores` | `{"nickname": "Esther", "score": 1200, "level": 2}` | `{"best": 1200, "saved": true}` |

- Only each player's **best score** is kept. A lower score returns `"saved": false`.
- The nickname has 3 to 16 letters, numbers, spaces, `_` or `-`.
- Invalid data or impossible scores return `400` with an `error` message.

Each item in the table has `userId` (partition key), `nickname`, `score`, `level`, `updatedAt` and
`board`. The `leaderboard` index uses `board` and `score` to return the top 10 already sorted.

## Security

- **Sign-in:** OAuth 2.0 authorization code flow with PKCE. The site never sees passwords.
- **Tokens:** access tokens last 1 hour and are kept only until the browser tab closes.
- **Player identity:** comes from the checked token, so nobody can save a score as another player.
- **Privacy:** the top 10 shows nicknames, never emails or user IDs.
- **API limits:** only the site's own addresses pass CORS, with about 10 requests per second and
  peaks of 20.
- **Website:** Amplify adds security headers such as HSTS and `X-Frame-Options`.
- **Secrets:** the GitHub token is passed as an environment variable, but Terraform also saves it in
  the state. Keep the S3 bucket private.

## Logs and troubleshooting

| Logs | CloudWatch log group |
|---|---|
| API requests | `/aws/apigateway/glow-maze-dev-scores` |
| Lambda | `/aws/lambda/glow-maze-dev-scores` |

```bash
aws logs tail /aws/lambda/glow-maze-dev-scores --since 1h --region us-east-1
```

| Problem | Likely cause |
|---|---|
| The local page does not open | Nothing is serving port 8000 |
| A file list appears instead of the game | The server is not serving the `website` folder |
| Sign-in shows a redirect error | The address is not registered in Cognito. It must match exactly, with the final `/` |
| "Could not load the scores" and a CORS error in the console | The address is not in the API's allowed origins |
| The API returns `401` | The access token is missing, expired or from another client |
| Docker shows an old version | The image was not rebuilt after the change |

## Cost

Every service charges by use, so a small project like this should cost very little. The Route 53
hosted zone has a fixed monthly price, and the domain has a yearly one.

## Known limits and next steps

- **Cheating is possible.** The API rejects impossible scores, but can't prove that a game was played.
- **The sign-in screen only hides the game.** The website files are public; the API is what is protected.
- **Cognito's built-in email has a low daily limit.** Use Amazon SES for production.

Ideas for later: a custom address for the API, CloudWatch alarms, and a production environment with
backups and deletion protection.

## More documentation

- [Website details](website/README.md)
- [Cognito login plan](infrastructure/doc/cognito-plan.md)
- [Scores API plan](infrastructure/doc/scores-api-plan.md)
