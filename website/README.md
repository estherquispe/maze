# Glow Maze

An original maze-chase game built as a plain static website (HTML, CSS, vanilla JS, no build step).
You are a firefly collecting light orbs while shadow wisps hunt you; lanterns make the wisps flee.

**Christmas edition:** for now you are Santa collecting snowflakes, and gifts make the naughty baubles flee.

## Run locally

Serve the folder on port 8000. Sign-in only works on `http://localhost:8000/`, the local URL registered in Cognito:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Or with Docker (nginx, non-root, port 8080):

```bash
docker build -t glow-maze .
docker run -d --name glow-maze -p 8000:8080 glow-maze   # then open http://localhost:8000
docker rm -f glow-maze                                   # stop and remove it
```

After changing the code, rebuild the image and run it again.

Controls: arrows / WASD, Enter to start, P to pause, M to mute. Swipe or the on-screen pad on touch devices.

## Layout

```
index.html        page + HUD + scoreboard
css/style.css     styling
js/config.js      runtime config (Cognito ids; API URL empty until the score API exists)
js/auth.js        Cognito sign-in and sign-out; the game starts after it
js/scores.js      high-score storage (localStorage now; the only file to swap for the API)
js/game.js        game engine: maze, movement, wisp AI, rendering, input
```

## AWS roadmap

| Piece | Service | Role |
|---|---|---|
| Hosting + CI/CD | AWS Amplify Hosting | Deploy the static site from the git repo on every push |
| Sign-in | Amazon Cognito user pool | Players sign up / log in; the ID token identifies them |
| Score API | API Gateway (HTTP API) + Lambda | `POST /scores` (authenticated), `GET /scores` (public top 10) |
| Storage | DynamoDB | Scores table, plus a GSI for the leaderboard query |

Phase 1 (done): playable static game with local high scores.
Phase 2: put it in git and deploy to Amplify Hosting.
Phase 3: Cognito sign-in, then the Lambda + DynamoDB score API, wired through `js/config.js` and `js/scores.js`.
