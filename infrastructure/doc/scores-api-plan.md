# Plan: shared scores for Glow Maze

**Status:** API deployed in dev, website connected, step 4 (real tests) pending
**Date:** 2026-12-17
**Environment:** dev (`us-east-1`)

## Goal

Save each player's best score in AWS and show the same top 10 to everyone. Today the scores are
saved only in each browser.

## How it works

```
Game (browser) --access token--> API Gateway --> Lambda --> DynamoDB
                                     |
                                     +-- checks the Cognito token; no valid token = 401
```

| Request | What it does |
|---|---|
| `POST /scores` | Saves the signed-in player's score, only if it beats their previous best |
| `GET /scores` | Returns the top 10 |

The player is identified by the user ID (`sub`) inside the token, never by a value the browser
sends. This way nobody can save a score as another player.

## Design choices

| Piece | Choice | Why |
|---|---|---|
| API | API Gateway **HTTP API** | Checks Cognito tokens without extra code, and is cheaper than a REST API |
| Code | One **Lambda** in Python | Small, no servers, and `boto3` is already included |
| Data | **DynamoDB**, on-demand | Pay per request, nothing to size |

### DynamoDB table

One item per player:

| Attribute | Example | Notes |
|---|---|---|
| `userId` (partition key) | `sub` from the token | |
| `nickname` | `Esther` | Shown in the top 10 |
| `score`, `level` | `4200`, `3` | Best game only |
| `updatedAt` | `2026-12-17T20:00:00Z` | |
| `board` | `all` | Same value for everyone, used by the index |

Index `leaderboard`: partition key `board`, sort key `score`. It returns the top 10 already sorted,
without reading the whole table.

## Step 1: Terraform module `modules/scores-api`

- [x] DynamoDB table and `leaderboard` index.
- [x] Lambda function, with its Python code inside the module.
- [x] IAM role that can only write to this table, read its index, and write its own logs.
- [x] HTTP API with the two routes and the Cognito JWT authorizer.
- [x] CORS: only the site's addresses can call the API from a browser.
- [x] Request limit (throttling), to control abuse and cost.
- [x] CloudWatch logs, kept for 14 days.

## Step 2: Connect it in `environment/dev`

- [x] Call the module with the user pool ID and client ID from the Cognito module.
- [x] Pass the allowed origins. CORS origins have **no** final `/`, unlike the Cognito URLs:
  - `https://game.estherquispe.click`
  - `https://main.d3ygo0zdmwrwm.amplifyapp.com`
  - `http://localhost:8000`
- [x] Add the output `scores_api_url`.
- [x] Run `terraform plan`, review it, and run `terraform apply`.
- [x] Check that a request without a token returns `401`: `curl -i <scores_api_url>/scores`

## Step 3: Website

| File | Change |
|---|---|
| `website/js/config.js` | Set `apiBaseUrl` with the Terraform output |
| `website/js/auth.js` | Provide a valid access token, renewing it if it expired during the game |
| `website/js/scores.js` | Call the API instead of `localStorage` |
| `website/js/game.js` | Wait for the API answer, and show a message if a score can't be saved |
| `website/index.html`, `css/style.css` | Nickname field |

## Step 4: Test and deploy

- [ ] On <http://localhost:8000/>: play, and check that the score appears in the top 10.
- [ ] Play again with a lower score: the best one must stay.
- [ ] Open the game in another browser: the same top 10 must appear.
- [ ] Sign in with a second user: both players must appear.
- [ ] Push to `main` and repeat the main test on <https://game.estherquispe.click/>.

## Decisions

Confirmed on 2026-12-17:

- The top 10 shows a **nickname** the player chooses. Emails stay private.
- **Only signed-in players** can see the top 10, like the game itself.
- We keep each player's **best score**, not every game.

## Known limits

- **Cheating is possible.** The game runs in the browser, so a signed-in player with technical
  knowledge could send a false score. The Lambda will reject impossible values, but can't prove that
  a game was really played. This is acceptable for this project.
- **Current local scores are not moved.** They have no real player name, so the new top 10 starts empty.

## Cost

Probably around $0 per month at this size: all the services charge per use. Check the pricing pages
for [API Gateway](https://aws.amazon.com/api-gateway/pricing/),
[Lambda](https://aws.amazon.com/lambda/pricing/) and
[DynamoDB](https://aws.amazon.com/dynamodb/pricing/) before applying.

## Later

- Own address for the API, such as `api.estherquispe.click`.
- CloudWatch alarms for errors.
- DynamoDB point-in-time recovery in prod.
