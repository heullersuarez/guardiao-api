# Guardião API

### Backend Services for Legal Contract & Financial Management

Guardião API is the backend service of Guardião, a financial management platform designed for legal professionals.

It provides a structured REST API for managing contracts, instalments, authentication and financial records, using a layered architecture and PostgreSQL for data persistence.

## Overview

The API was developed with Node.js and PostgreSQL, following a layered architecture to separate business logic, data access and HTTP responsibilities.

### Key Features

- Contract management.
- Instalment and payment data management.
- JWT-based authentication.
- Refresh token management.
- Google OAuth authentication.
- Password recovery via email.
- Protected API endpoints.
- PostgreSQL relational persistence.
- Database initialisation and migration.

## Architecture

The project follows a layered architecture, separating responsibilities into dedicated modules.

### Project Structure

```text
src/
├── models/
│   └── Data models and contract validation
│
├── repositories/
│   └── Database queries and persistence
│
├── services/
│   └── Business logic and application rules
│
├── controllers/
│   └── HTTP request handling and responses
│
├── config/
│   └── PostgreSQL connection configuration
│
└── server.js
    └── Application initialisation, CORS and HTTP routing
```

### Request Lifecycle

Each request follows a structured execution flow:

```text
        HTTP Request
              |
              v
         Controller
              |
              v
           Service
              |
              v
          Repository
              |
              v
          PostgreSQL
              |
              v
         HTTP Response
```

**Layer Responsibilities**

| Layer | Responsibility |
|---|---|
| Models | Data models and validation |
| Controllers | HTTP request handling |
| Services | Business logic and application rules |
| Repositories | Database queries and persistence |
| Config | Database connection configuration |
| Server | Application initialisation, CORS and routing |

This separation improves maintainability, testability and code organisation.

## Database Design

PostgreSQL is used as the primary relational database.

The application stores contract information and instalment records in separate relational tables.

### Main Tables

| Table | Description |
|---|---|
| `contracts` | Stores contract information |
| `contract_installments` | Stores individual contract instalments |
| `guardiao_cases` | Repository-managed table migrated during initialisation |

### Data Relationships

Contract instalments are associated with their respective contracts through relational references.

The application does not store the entire contract structure inside a JSON column. Instead, contract and instalment information is maintained through relational tables.

The repository layer also handles the `guardiao_cases` table migration during initialisation.

## Authentication & Authorization

The API implements token-based authentication using JWT.

### Authentication Features

- User registration.
- Email and password login.
- Google authentication.
- Access token validation.
- Refresh token management.
- Password recovery.
- Protected API routes.

### Token Management

The API uses an authentication secret configured through the `AUTH_TOKEN_SECRET` environment variable.

Refresh tokens are persisted in the database.

Each contract is associated with its owner through the `contracts.user_id` field.

Private endpoints require an authentication token in the request header:

```http
Authorization: Bearer <token>
```

### Google Authentication

Google authentication is supported through an ID token.

The client application sends the Google ID token to the API, which handles the authentication flow.

The Android application must use the same configured Google client IDs as the backend.

The OAuth redirect scheme used by the application is:

```text
guardiao://
```

For local Android development, a development build is required because Expo Go does not support custom application schemes in this authentication flow.

### Password Recovery

Password recovery is implemented through email delivery.

The production environment requires the following configuration:

- `RESEND_API_KEY`
- `AUTH_EMAIL_FROM`
- `APP_WEB_URL`

Without these variables, the recovery link is printed in the API logs during development.

## API Reference

The API exposes REST endpoints for authentication, contract management and health monitoring.

### Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Check API availability |

### Authentication Routes

The following routes are publicly accessible:

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Authenticate using email and password |
| POST | `/api/auth/google` | Authenticate using Google ID token |
| POST | `/api/auth/forgot-password` | Request password recovery |
| POST | `/api/auth/reset-password` | Reset password using a recovery token |

### Contract Routes

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/contracts` | Retrieve contracts |
| PUT | `/api/contracts` | Update contract information |

Contract endpoints require authentication.

> Refer to the source code for the exact request payloads, response structures, validation rules and additional routes.

## Getting Started

### Prerequisites

Make sure the following tools are installed:

- Node.js
- npm
- PostgreSQL

### 1. Clone the Repository

```bash
git clone https://github.com/heullersuarez/guardiao-api.git

cd guardiao-api
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create your local environment file:

```bash
cp .env.example .env
```

Configure the required environment variables.

### 4. Generate an Authentication Secret

Generate a secure random secret using OpenSSL:

```bash
openssl rand -base64 48
```

Use the generated value for `AUTH_TOKEN_SECRET`.

Never commit production secrets or credentials to the repository.

### 5. Configure PostgreSQL

Configure the PostgreSQL connection using the environment variables defined in `.env.example`.

Make sure your PostgreSQL instance is running and accessible before starting the API.

### 6. Start the Development Server

```bash
npm run dev
```

The API will start using the configured environment.

### 7. Verify API Availability

Send a request to the health endpoint:

```http
GET /health
```

## Environment Configuration

The following environment variables are relevant to the application:

| Variable | Purpose |
|---|---|
| `AUTH_TOKEN_SECRET` | JWT authentication secret |
| `GOOGLE_CLIENT_IDS` | Google OAuth client IDs |
| `RESEND_API_KEY` | Resend email service API key |
| `AUTH_EMAIL_FROM` | Sender email address |
| `APP_WEB_URL` | Application URL used in password recovery |

Database connection variables should also be configured according to `.env.example`.

> Never expose actual credentials, API keys or authentication secrets in your repository.

## Security Considerations

The API implements several authentication and access-control mechanisms:

- JWT-based authentication.
- Protected routes using Authorization headers.
- Refresh token persistence.
- User ownership association for contracts.
- Google ID token authentication.
- Environment-based secret configuration.
- Password recovery through email.

These mechanisms help protect user-specific financial and contract information.

## Engineering Decisions

Some important architectural decisions behind the project include:

**1. Layered Architecture**

Controllers, services and repositories are separated to keep HTTP handling, business rules and database operations independent.

**2. Relational Data Modelling**

Contracts and instalments are stored in separate PostgreSQL tables instead of embedding the entire contract structure in JSON.

**3. User Ownership**

Contracts are associated with their respective users through `user_id`, supporting user-specific data access.

**4. Centralised Database Initialisation**

Database migration and initialisation logic are handled by the repository layer.

**5. External Authentication and Email Services**

Google OAuth and Resend are integrated to support authentication and password recovery workflows.

## Future Improvements

Potential improvements for future development:

- Automated unit and integration tests.
- API documentation using OpenAPI / Swagger.
- Docker-based development environment.
- Centralised logging and monitoring.
- Rate limiting and additional security controls.
- Continuous integration and deployment.
- Expanded API validation and error handling.

## About the Project

Guardião API was developed as part of the Guardião platform, addressing the need for a structured system to manage legal contracts, instalments and financial information.

The project demonstrates practical backend engineering concepts, including layered architecture, REST API development, relational database design, authentication, data persistence and integration with external services.

## Related Repositories

- **Frontend Application:** [Guardião](https://github.com/heullersuarez/guardiao) — client application that provides the interface for managing legal contracts, instalments and financial records through this API.

## Author

**Heuller Soares**

Full Stack Developer

- GitHub: [github.com/heullersuarez](https://github.com/heullersuarez)
- LinkedIn: [linkedin.com/in/heuller-soares](https://www.linkedin.com/in/heuller-soares/)
