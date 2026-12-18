# SwamiSaranam API

NestJS, Prisma and PostgreSQL. Everything is under `/v1`.

## Run it

```bash
cd backend
docker compose up -d db          # PostgreSQL 16 on :5432 (or point DATABASE_URL at your own)
cp .env.example .env             # then set DATABASE_URL and the two secrets
npm install
npx prisma migrate deploy        # creates the tables
SEED_DEMO=true npm run db:seed   # places, plus clearly marked sample content for development
npm run admin:create -- +919876543210 "Your name"
npm run start:dev                # http://localhost:3000/v1/health
```

Sign-in is by mobile number and a 6 digit code. **No SMS provider is connected.** In development
(`NODE_ENV=development` and `OTP_MODE=dev`) the code is returned in the response and the app shows it
labelled "Development only". Anywhere else, including when `NODE_ENV` is unset, the request fails with 503 instead of pretending to send. Wire a
real provider into `AuthService.requestOtp` before launch.

Tests (they erase the database they run on, so use a separate one):

```bash
docker compose up -d db-test
TEST_DATABASE_URL=postgresql://swamisaranam:swamisaranam@localhost:5433/swamisaranam_test npx prisma migrate deploy
TEST_DATABASE_URL=postgresql://swamisaranam:swamisaranam@localhost:5433/swamisaranam_test npm test
```

Deploy: build with `npm ci && npm run build`, start with `npm run db:migrate && npm start`. Set `NODE_ENV=production`,
`DATABASE_URL`, `JWT_ACCESS_SECRET` and `OTP_PEPPER` (32 or more characters each. Without `NODE_ENV=development` the server refuses to start unless they are set),
and `CORS_ORIGINS` if a browser app calls it. Put it behind HTTPS and set a hosting region in India.

## Rules the code enforces

Each of these has a test in `test/api.spec.ts`.

| Rule | How |
| --- | --- |
| No API changes a role | No request body has a role field and unknown fields are rejected (400). New accounts are `SWAMI`. A user becomes `GURUSWAMI` only when an admin approves an application. `ADMIN` is made only by `npm run admin:create` on the server. |
| A code is never a credential | A Guruswami code only identifies them. Using it creates a `PENDING` request that the Guruswami must accept. Lookups are rate limited and a wrong, unknown or deactivated code gives the same answer. |
| Roles come from the database | The role is read from the database on every request, not from the token, so a suspension or role change applies at once. |
| A Swami's details stay hidden until approved | A pending request shows the Guruswami a name and city only. After approval they see only the items the Swami switched on. Phone numbers are never shown to a Guruswami. |
| Sharing is optional and starts off | Every share switch defaults to off. The Swami can change or stop sharing at any time. Ending a link clears all switches. |
| A Deeksha tag is a label | Tagging a Guruswami on a Deeksha gives them no access. Each Deeksha has its own tags and the tag can change during a Deeksha. History is kept. |
| No rankings | There is no leaderboard endpoint. Engagement is stored as daily totals per content item with no user column. |
| Minimal sensitive data | Applications keep a short statement and referee names. No documents are uploaded or stored. |
| Reviewed content only | Content is created as a draft, sent for review, then approved with a named reviewer and a source. Editing an approved item sends it back to draft. Only approved items inside their window are served. |
| No invented titles | The server never creates Deeksha titles. A title is text the Swami enters. |
| Nearby search is coarse | Swamis search from a named place, never a coordinate. Only Guruswamis who switched on "Appear in nearby search" are listed. Distance is rounded up to the next 5 km and no exact location is returned. |

## Endpoints

All need `Authorization: Bearer <accessToken>` except the ones marked public.

| Area | Method and path | Who |
| --- | --- | --- |
| Health | `GET /health` | public |
| Sign-in | `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/refresh`, `POST /auth/logout` | public |
| Account | `GET /me`, `PATCH /me` (name, language, city, earlier Deeksha count), `DELETE /me` | any |
| Deeksha | `GET /deeksha`, `POST /deeksha`, `PATCH /deeksha/:id`, `POST /deeksha/:id/complete` | any |
| Guruswami tag | `POST /deeksha/:id/guru-tag`, `DELETE /deeksha/:id/guru-tag` | owner |
| Daily practice | `GET /pooja/today`, `PUT /pooja/today`, `PUT /niyamam/today` | any |
| Today's content | `GET /content/today`, `POST /content/:id/engage` | any |
| Saved items | `GET /favourites`, `PUT /favourites/:id`, `DELETE /favourites/:id` | any |
| Find a Guruswami | `GET /places?q=`, `GET /gurus/lookup?code=`, `GET /gurus/nearby?place=&radiusKm=` | Swami |
| Link to a Guruswami | `POST /associations`, `GET /associations`, `PATCH /associations/:id/share`, `DELETE /associations/:id` | Swami |
| Community | `GET /community/irumudi`, `PUT /community/irumudi/items/:id/tick`, `GET /community/events` | Swami |
| Apply | `POST /guru/applications`, `GET /guru/applications/mine` | Swami |
| Guruswami toolkit | `PATCH /guru/profile`, `GET /guru/associations`, `POST /guru/associations/:id/accept`, `.../decline`, `.../end`, `GET /guru/associations/:id/summary` | Guruswami |
| Notifications | `GET /guru/notifications`, `POST /guru/notifications/read` | Guruswami |
| Irumudi and events | `GET/PUT/DELETE /guru/irumudi`, `GET/POST /guru/events`, `DELETE /guru/events/:id` | Guruswami |
| Verification | `GET /admin/applications`, `POST /admin/applications/:id/decision` | admin |
| Guruswami directory | `GET /admin/gurus`, `POST /admin/gurus/:userId/deactivate`, `.../reactivate` | admin |
| Content | `GET/POST /admin/content`, `PATCH /admin/content/:id`, `POST .../submit`, `.../approve`, `.../withdraw`, `GET /admin/content/schedule`, `GET /admin/content/engagement` | admin |
| Festivals | `GET /admin/festivals`, `PUT/DELETE /admin/festivals/:day` | admin |

`GET /content/today?date=YYYY-MM-DD` is for admins only (or when `ALLOW_DEMO_DATE=true` outside production).

## Known gaps

- **SMS** is not connected (see above).
- **Migrations were written by hand.** The workspace that produced them could not download Prisma's migration engine.
  The SQL is tested against PostgreSQL 16 by the test suite, but on your machine run
  `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --shadow-database-url <empty db url> --exit-code`
  once. It should report no difference. Use `prisma migrate dev` for future changes.
- **Rate limits** are counted in memory per server. With more than one instance, add shared storage (Redis).
- **Push notifications** are not built. Guruswamis see the notification list in the app.
- **Invitations** (a Guruswami inviting a Swami by link) are not built. The server allows a Swami to link to several
  Guruswamis, and the app shows one.
- **Event times** are free text, as in the prototype.
- **Proof for 18 pilgrimages** is a statement plus referees. The threshold is `MIN_PILGRIMAGES` (default 18) because it is
  still a product decision.
- **Content** in the seed is sample text from the prototype and has not been reviewed. Real Telugu text, the festival
  calendar and audio rights still need your reviewers.
- **Data protection**: no consent text, data export or retention schedule yet. Account deletion removes the user and
  everything linked to them.
