# shipFlow FrontEnd Rules (TypeScript / TSX)

## 1. Tech Stack & Strict TypeScript Rules
- Use **React + TypeScript (`.tsx` / `.ts`)** with **Vite**, **Tailwind CSS**, and **DaisyUI**.
- Enforce strict typing (`noImplicitAny` / explicit interfaces in `src/types/shipflow.ts` for `Project`, `EnvVariable`, `DeploymentStatus`, and `LogEntry`).
- Keep `BackEnd/` strictly read-only for reference (inspect `BackEnd/src/routes/` and `BackEnd/src/models/` to match exact request/response schemas; never modify backend files unless asked).

## 2. Pages & Routing (`react-router-dom`)
Build a cohesive developer console with protected routes:
- `/login` & `/signup` — Auth pages wired to `BackEnd` auth routes (include `withCredentials: true` on Axios/fetch if JWT is stored in HTTP-only cookies, or attach `Authorization: Bearer <token>` if returned in JSON).
- `/dashboard` — Grid/list of user projects showing status badge, subdomain link (`https://<subdomain>.shipflow.in`), `rootDirectory`, and quick lifecycle actions.
- `/projects/new` — Deployment form (`name`, `folderName`, `repoUrl`, `subdomain`, `rootDirectory` defaulting to `'.'`, and dynamic `envVariables` key-value rows).
- `/projects/:id` — Project detail view with Container Lifecycle Controls (Start, Stop, Redeploy, Delete with confirmation modal), Environment Variables Manager (masked values with reveal/edit toggle), and Live Build Terminal (Railpack / Docker build logs via Socket.io).

## 3. Deployment Lifecycle Statuses (Exact Enum)
Define `type DeploymentStatus` in `src/types/shipflow.ts` using ONLY these exact strings:
`'Idle'` | `'Queue'` | `'Building'` | `'Deploying'` | `'Reverse Proxy in progress'` | `'Ready'` | `'Failed'` | `'Stopped'`

## 4. Socket.io Real-Time Build Log Contract
- Join/leave room: `socket.emit('subscribe:build', { projectId })` on mount, `socket.emit('unsubscribe:build', { projectId })` on unmount.
- `log:backlog` — Receives `LogEntry[]` buffered from Redis; seeds terminal state.
- `log:line` — Receives `{ projectId, line, stream, timestamp }`; appends to terminal state.
- `build:status` — Receives `{ projectId, status, liveUrl }`; updates status badge and live URL in real time.

## 5. Git Discipline
- Do NOT run `git add`, `git commit`, or `git push`. Leave all staging, committing, and pushing to me.
- After completing a task, just list the files you created or modified so I can review the diff and commit them myself.