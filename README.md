# proplisting-backend

Express + PostgreSQL + Cloudinary API used by the Vite frontend.

## Setup

1) Install deps

```sh
npm install
```

2) Create `.env` from `.env.example` and set at least:
- `DATABASE_URL`
- `JWT_SECRET`

```sh
cp .env.example .env
```

3) Run migrations

```sh
npm run migrate
```

(Alternative) Apply schema directly:

```sh
psql "$DATABASE_URL" -f sql/schema.sql
```

4) (Optional) Seed an admin user

Set these env vars (in your `.env` or your shell):
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `ADMIN_NAME` (optional)

```sh
npm run seed:admin
```

5) Run

```sh
npm run dev
```

## API

- `GET /api/health`

Auth:
- `POST /api/auth/signup` → `{ token, user }`
- `POST /api/auth/login` → `{ token, user }`
- `GET /api/auth/me` → `{ user }` (Bearer token)

Properties:
- `GET /api/properties` → `{ properties }` (active only)
- `GET /api/properties/:id` → `{ property }`

Admin (Bearer token, role=admin):
- `GET /api/admin/properties`
- `POST /api/admin/properties`
- `GET /api/admin/properties/:id`
- `PATCH /api/admin/properties/:id`
- `DELETE /api/admin/properties/:id`

Uploads (Bearer token, role=admin):
- `POST /api/uploads/images` (multipart field `files`) → `{ urls }`

Notes:
- The first signed-up user is automatically assigned the `admin` role.
