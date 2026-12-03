# ClearIt explanation API

Laravel REST API for ClearIt. It is separate from the mobile app. Document text is processed only after authentication, an explicit consent flag, and the checks below.

Live private documents stay off. `CLEARIT_LIVE_PROCESSING_ENABLED` and `CLEARIT_SAFEGUARDS_VERIFIED` both default to `false`. Synthetic documents can be processed with the local extractor, which does not call an external model.

## Run

PostgreSQL is the application database. Tests use an in-memory SQLite database.

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
createdb clearit
php artisan migrate
php artisan test
php artisan serve
```

Set `CLEARIT_AI_DRIVER=http` only after the provider contract says training is disallowed and retention is none, then set `CLEARIT_AI_DATA_HANDLING_VERIFIED=true`. The API key is read from the server environment. The request body cannot supply one.

`php artisan clearit:prune-results` deletes explanation payloads after `CLEARIT_RETENTION_MINUTES` (default 15, maximum 60).

## Processing

`POST /api/v1/explanations` with a bearer token:

- validates the JSON body and rejects unknown fields
- checks consent, the live-processing gate, rate limits, and the monthly usage limit
- treats the document as data, including text that looks like instructions
- extracts typed facts, verifies quotations and offsets, and calculates amounts on the server
- asks a configured model for cards, simpler variants, and suggestions in one request
- returns partial cards when the model times out, is offline, or returns JSON that fails the strict schema
- never runs a tool because a document asked for one

Each card includes a category, heading, explanation, two simpler variants, material facts (`document_fact`, `calculation`, or `inference`), evidence excerpts with character offsets and page numbers, uncertainty, and warnings. Suggested next actions always require the reader's approval.
