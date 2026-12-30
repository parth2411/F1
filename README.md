# F1 Dashboard

Replay any Formula 1 session since 2023 on the real circuit, compare laps corner by corner, and follow the championship.

- **Season:** title race, standings, every finish by round, and a calendar drawn from real circuit outlines
- **Replay:** all cars on track from GPS data, a live-ordering timing tower, flags and safety cars, up to 30× speed
- **Telemetry:** any two laps compared by speed, throttle, brake, gear and time gap, plus a map of who was quicker where
- **Pace and tyres:** lap times, position by lap, stints and pit stops
- **Win chances:** each driver's chance of winning, updated after every session, for past races and the next one
- **Race control and team radio**
- **Assistant:** answers questions from the session's own data and the win chances (needs an account)

## Run it

You need Node 22, Python 3.11 and Docker.

```sh
(cd backend && npm install) && (cd frontend && npm install)
python3.11 -m venv .venv && .venv/bin/pip install -r ai-service/requirements.txt
./dev.sh
```

Open http://localhost:3001. Postgres and the AI service are only needed for sign-in and the assistant.

## Configuration

| File | Variables |
|---|---|
| `.env` | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` |
| `backend/.env` | `PORT=8001`, `FRONTEND_URL`, `DATABASE_URL`, `JWT_SECRET`, `AI_SERVICE_URL` |
| `ai-service/.env` | `GROQ_API_KEY`, optional `GROQ_MODEL` |
| `frontend/.env.local` | `NEXT_PUBLIC_API_URL=http://localhost:8001` |

The password in `backend/.env`'s `DATABASE_URL` must match `POSTGRES_PASSWORD`.

## Data

Timing, GPS and telemetry come from [OpenF1](https://openf1.org), standings from [Jolpica](https://github.com/jolpica/jolpica-f1), and circuit outlines from MultiViewer. Responses are stored in `backend/.cache`, so each session is downloaded once. OpenF1's free tier allows 30 requests a minute and is closed while a session is running, so sessions appear about 30 minutes after the flag.

`f1-processor` is an older FastF1 importer. The dashboard does not use it.

## Win-chance model

`backend/src/services/winModel.ts` scores each driver on recent finishes, car pace, practice pace and grid. Refit it with `npx ts-node src/scripts/fitWinModel.ts` in `backend`, then copy the printed weights into `prediction.ts`. It is fitted on 2023 to 2025 and tested on 2026, where the favourite won 5 of 23 races before the weekend, 9 after practice and 15 after qualifying. Rain forecasts come from [Open-Meteo](https://open-meteo.com).

## Test

```sh
(cd backend && npm test) && (cd frontend && npm test && npm run type-check && npm run lint)
```

This project is unofficial and not associated with Formula 1.
