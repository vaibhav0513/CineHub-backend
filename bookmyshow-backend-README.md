# BookMyShow Backend

A production-grade ticket booking REST API built with NestJS, PostgreSQL, Redis, and TypeScript.

## Tech Stack

- **Framework**: NestJS (Node.js)
- **Language**: TypeScript
- **Database**: PostgreSQL (TypeORM)
- **Cache / Seat Locking**: Redis
- **Authentication**: JWT + Passport.js + bcrypt
- **API Docs**: Swagger UI
- **Queue**: BullMQ
- **Search**: Elasticsearch
- **Storage**: AWS S3
- **Notifications**: Nodemailer + Twilio

## Prerequisites

- Node.js v18+
- npm v9+
- Docker Desktop
- Git

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/yourusername/bookmyshow-backend.git
cd bookmyshow-backend
```

### 2. Install dependencies

```bash
npm install
```

### 3. Setup environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in your values:

```env
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:3001

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=bookmyshow

JWT_SECRET=your_jwt_secret_here
JWT_REFRESH_SECRET=your_refresh_secret_here

REDIS_HOST=localhost
REDIS_PORT=6379
```

### 4. Start PostgreSQL and Redis with Docker

```bash
docker-compose up -d
```

### 5. Create the database

```bash
psql -U postgres -h localhost -c "CREATE DATABASE bookmyshow;"
```

### 6. Run the application

```bash
# Development (auto-restart on file change)
npm run start:dev

# Production
npm run build
npm run start:prod
```

App runs at: http://localhost:3000

API Docs at: http://localhost:3000/api/docs

## Project Structure

```
src/
  modules/
    auth/           - JWT authentication, login, register, OTP
    users/          - User profiles and management
    events/         - Movies, shows, sports catalogue
    seats/          - Real-time seat locking with Redis TTL
    bookings/       - Core booking flow and ticket generation
    payments/       - Razorpay integration and webhook handling
    notifications/  - Email/SMS via BullMQ async queues
    search/         - Elasticsearch full-text search
  shared/
    guards/         - JWT and Roles guards
    decorators/     - @CurrentUser, @Roles, @Public
    interceptors/   - Response transform and logging
    filters/        - Global exception handler
    constants/      - Enums and shared constants
  config/           - Centralized environment config
  main.ts           - App bootstrap and global setup
  app.module.ts     - Root module
```

## API Endpoints

### Authentication

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | /api/v1/auth/register | Register new user | Public |
| POST | /api/v1/auth/login | Login with email/password | Public |
| POST | /api/v1/auth/refresh | Refresh access token | Public |
| POST | /api/v1/auth/logout | Logout current user | JWT |
| POST | /api/v1/auth/me | Get current user info | JWT |

### Events

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | /api/v1/events | List all events with filters | Public |
| GET | /api/v1/events/:id | Get event details | Public |
| POST | /api/v1/events | Create new event | Admin |
| PATCH | /api/v1/events/:id | Update event | Admin |
| DELETE | /api/v1/events/:id | Delete event | Admin |

### Seats

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | /api/v1/shows/:id/seats | Get seat layout for a show | JWT |
| POST | /api/v1/seats/lock | Lock seats for 10 minutes | JWT |
| DELETE | /api/v1/seats/unlock | Release seat lock | JWT |

### Bookings

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | /api/v1/bookings | Create new booking | JWT |
| GET | /api/v1/bookings/my | Get my booking history | JWT |
| GET | /api/v1/bookings/:id | Get booking details | JWT |
| DELETE | /api/v1/bookings/:id | Cancel booking | JWT |

### Payments

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | /api/v1/payments/create-order | Create Razorpay order | JWT |
| POST | /api/v1/payments/webhook | Razorpay webhook handler | Public |
| GET | /api/v1/payments/:id | Get payment status | JWT |

## Key Features

### Real-time Seat Locking
Seats are locked using Redis with a 10-minute TTL. When a user selects a seat, it is stored as `seat:{showId}:{seatId}` in Redis. If payment is not completed within 10 minutes, the lock expires automatically and the seat becomes available again.

### JWT Authentication
Two-token system: access tokens (15 minutes) and refresh tokens (7 days). Refresh tokens are stored as bcrypt hashes in the database. The `@Public()` decorator allows opting out of the global JWT guard on specific routes.

### Modular Architecture
Each feature is a self-contained NestJS module with its own controller, service, entities, and DTOs. Modules communicate through exported services, not direct imports.

### Global Response Format
All API responses follow a consistent structure:
```json
{
  "success": true,
  "data": {},
  "timestamp": "2026-03-14T00:00:00.000Z"
}
```

## Available Scripts

| Command | Description |
|---------|-------------|
| npm run start:dev | Run in watch mode |
| npm run build | Compile TypeScript |
| npm run start:prod | Run production build |
| npm run test | Run unit tests |
| npm run test:e2e | Run end-to-end tests |
| npm run lint | Check lint errors |

## Docker Commands

```bash
# Start databases
docker-compose up -d

# Stop databases
docker-compose down

# Stop and remove all data
docker-compose down -v

# View logs
docker logs bms_postgres
docker logs bms_redis
```

## Environment Variables Reference

| Variable | Description | Default |
|----------|-------------|---------|
| PORT | Server port | 3000 |
| NODE_ENV | Environment | development |
| DB_HOST | PostgreSQL host | localhost |
| DB_PORT | PostgreSQL port | 5432 |
| DB_USER | PostgreSQL user | postgres |
| DB_PASSWORD | PostgreSQL password | - |
| DB_NAME | Database name | bookmyshow |
| JWT_SECRET | JWT signing secret | - |
| JWT_REFRESH_SECRET | Refresh token secret | - |
| REDIS_HOST | Redis host | localhost |
| REDIS_PORT | Redis port | 6379 |

## Author

Vaibhav Tupe — Built with NestJS + TypeScript + PostgreSQL + Redis
