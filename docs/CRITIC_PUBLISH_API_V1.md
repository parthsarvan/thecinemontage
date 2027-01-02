# theCineMontage Critic Publish API (v1 Beta)

Publish Approved Critic verdicts directly from your studio or CMS to **theCineMontage** with strict ID matching, safe dry-run testing, duplicate protection, idempotent retries, and automatic queuing for titles not yet in our catalog.

---

## Base URL & Authentication

```text
Base URL: https://thecinemontage.com
```

Every request requires a revocable Bearer API key issued to your Approved Critic account:

```http
Authorization: Bearer tcm_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
Content-Type: application/json
```

### Sandbox vs. Live Key Modes
- All beta keys are initially issued in **`DRY_RUN_ONLY`** mode so you can safely test end-to-end without writing to production.
- While in `DRY_RUN_ONLY` mode, requests must include `"dryRun": true`. Live write attempts return `403 KEY_DRY_RUN_ONLY` with zero database writes.
- Once your dry runs look clean, we flip your same key to **`LIVE`** mode on our side (no key rotation required).

---

## Rate Limits & Safety Guards

| Limit | Value |
| --- | --- |
| Max request payload size | `16 KB` (`413 PAYLOAD_TOO_LARGE`) |
| Burst rate limit | `30 requests / minute` per key (`429` + `Retry-After`) |
| Daily write limit | `200 live submissions / day` (UTC) |
| Daily read / dry-run limit | `500 requests / day` (UTC) |
| Open queued titles ceiling | `300` open API-queued titles per critic |

---

## 1. Submit or Dry-Run a Critic Verdict

`POST /api/v1/critic/reviews`

### Optional Headers
- `Idempotency-Key` *(recommended for live calls)*: Unique string (`1–128` chars, `[A-Za-z0-9._:-]`), e.g. `ohmr-tt15398776-v1`. Replaying the same `Idempotency-Key` safely returns the original submission status (`"idempotentReplay": true`) without creating duplicates.

### Request Payload (JSON)

| Field | Type | Required | Rules & Notes |
| --- | --- | --- | --- |
| `title` | `string` | **Yes** | `1–240` chars (plain text; HTML stripped). |
| `score` | `number` | **Yes** | `0` to `5`. Automatically snapped to theCineMontage's 21-step scale (`0, 0.3, 0.5, 0.7, 1.0, ..., 5.0`). Both `receivedScore` and `mappedScore` are returned. |
| `imdbId` | `string` | Recommended | Exact IMDb ID matching `/^tt\d{7,10}$/` (e.g. `"tt15398776"`). |
| `tmdbId` | `integer` | Recommended | Positive TMDB integer ID. If provided without `imdbId`, `mediaType` is **required** (TMDB movie and TV IDs overlap). |
| `mediaType` | `string` | Conditional | `"MOVIE"` or `"TV_SERIES"`. Required when matching by `tmdbId` without `imdbId`. |
| `releaseYear` | `integer` | Optional | 4-digit year (`1888–2035`). |
| `seasonNumber` | `integer` | Optional | Default `0` (movie or overall series). Use `1..99` for a specific TV season. Must be `0` for `MOVIE`. |
| `excerpt` | `string` | Optional | Plain text summary/pull-quote (`<= 1,500` chars). HTML tags stripped. |
| `reviewUrl` | `string` | Optional | `https://` URL (`<= 500` chars) pointing to your full review. Must match one of your approved publication domains (third-party aggregators like IMDb/RT/Letterboxd are rejected). |
| `publishedAt` | `string` | Optional | ISO-8601 timestamp (`1990-01-01` through today), e.g. `"2027-01-12T15:00:00Z"`. Preserved as your verdict's original publish date. |
| `updateExisting` | `boolean` | Optional | Default `false`. When `false`, existing verdicts for the same title/season are safely skipped (`status: "skipped"`). Set `true` only when intentionally updating an existing verdict. |
| `dryRun` | `boolean` | Optional | Default `false`. Validates auth, payload, domain lock, score mapping, and catalog ID lookup without writing anything to the database. |

---

### Matching & Routing Behavior

1. **Exact `imdbId` or `tmdbId` found in catalog**
   - No existing review → **Publishes immediately** (`201 Created`, `status: "published"`), works seamlessly for both released and embargoed/upcoming titles.
   - Review already exists & `updateExisting: false` → **Skips safely** (`200 OK`, `status: "skipped"`).
   - Review already exists & `updateExisting: true` → **Updates existing verdict** (`200 OK`, `status: "published"`, `updated: true`).
2. **Valid `imdbId` or `tmdbId` NOT yet in catalog**
   - **Auto-queues safely** (`202 Accepted`, `status: "queued"`) with a `trackingId` and `statusUrl`. Once the title is added to theCineMontage, your review attaches automatically using the exact ID and your `trackingId` flips to `"published"`.
3. **Neither `imdbId` nor `tmdbId` provided**
   - **Never guesses by title** → held safely (`202 Accepted`, `status: "needs_verification"`) with a `trackingId`.

---

### Example `curl` — Dry Run (Safe Test)

```bash
curl -X POST "https://thecinemontage.com/api/v1/critic/reviews" \
  -H "Authorization: Bearer tcm_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "imdbId": "tt15398776",
    "tmdbId": 872585,
    "title": "Oppenheimer",
    "mediaType": "MOVIE",
    "releaseYear": 2023,
    "score": 4.5,
    "excerpt": "A towering, nerve-shredding biographical thriller built for the largest screen possible.",
    "reviewUrl": "https://ohmr.us/oppenheimer-review",
    "publishedAt": "2023-07-21T14:00:00Z",
    "updateExisting": false,
    "dryRun": true
  }'
```

#### Dry-Run Response (`200 OK`)

```json
{
  "dryRun": true,
  "keyMode": "DRY_RUN_ONLY",
  "wouldStatus": "published",
  "wouldUpdateExisting": false,
  "receivedScore": 4.5,
  "mappedScore": 4.5,
  "effectiveSeasonNumber": 0,
  "reviewUrl": "https://ohmr.us/oppenheimer-review",
  "titleUrl": "https://thecinemontage.com/title/oppenheimer-2023",
  "matchedTitle": {
    "id": "cm...",
    "slug": "oppenheimer-2023",
    "title": "Oppenheimer",
    "mediaType": "MOVIE",
    "releaseYear": 2023,
    "isUpcoming": false
  },
  "message": "Dry run valid. A live call would publish this Approved Critic verdict immediately."
}
```

---

### Example `curl` — Live Submission (with `Idempotency-Key`)

```bash
curl -X POST "https://thecinemontage.com/api/v1/critic/reviews" \
  -H "Authorization: Bearer tcm_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: ohmr-tt15398776-20270115" \
  -d '{
    "imdbId": "tt15398776",
    "title": "Oppenheimer",
    "mediaType": "MOVIE",
    "releaseYear": 2023,
    "score": 4.5,
    "excerpt": "A towering, nerve-shredding biographical thriller.",
    "reviewUrl": "https://ohmr.us/oppenheimer-review",
    "publishedAt": "2027-01-15T14:00:00Z",
    "updateExisting": false,
    "dryRun": false
  }'
```

#### Live Responses by Outcome

- **Published (`201 Created` or `200 OK` if updated):**
  ```json
  {
    "status": "published",
    "updated": false,
    "trackingId": "cmabc123...",
    "statusUrl": "https://thecinemontage.com/api/v1/critic/reviews/status/cmabc123...",
    "reviewId": "cmrev456...",
    "receivedScore": 4.5,
    "mappedScore": 4.5,
    "effectiveSeasonNumber": 0,
    "titleUrl": "https://thecinemontage.com/title/oppenheimer-2023"
  }
  ```

- **Skipped — Duplicate Protection (`200 OK`):**
  ```json
  {
    "status": "skipped",
    "reason": "review_already_exists",
    "trackingId": "cmabc123...",
    "statusUrl": "https://thecinemontage.com/api/v1/critic/reviews/status/cmabc123...",
    "reviewId": "cmrev456...",
    "existingScore": 4.5,
    "receivedScore": 4.5,
    "mappedScore": 4.5,
    "titleUrl": "https://thecinemontage.com/title/oppenheimer-2023"
  }
  ```

- **Queued — Valid ID Not Yet in Catalog (`202 Accepted`):**
  ```json
  {
    "status": "queued",
    "trackingId": "cmq789...",
    "statusUrl": "https://thecinemontage.com/api/v1/critic/reviews/status/cmq789...",
    "receivedScore": 4.0,
    "mappedScore": 4,
    "message": "Title is not yet in theCineMontage catalog. Queued with exact ID and will attach automatically once added."
  }
  ```

- **Needs Verification — Missing Both IDs (`202 Accepted`):**
  ```json
  {
    "status": "needs_verification",
    "trackingId": "cmv012...",
    "statusUrl": "https://thecinemontage.com/api/v1/critic/reviews/status/cmv012...",
    "receivedScore": 3.5,
    "mappedScore": 3.5,
    "message": "Held safely for verification because neither imdbId nor tmdbId was provided."
  }
  ```

---

## 2. Poll Submission Status

`GET /api/v1/critic/reviews/status/:trackingId`

```bash
curl "https://thecinemontage.com/api/v1/critic/reviews/status/cmq789..." \
  -H "Authorization: Bearer tcm_live_YOUR_API_KEY"
```

#### Response (`200 OK`)

```json
{
  "trackingId": "cmq789...",
  "status": "published",
  "statusMessage": "Title added to catalog and verdict published live.",
  "statusUrl": "https://thecinemontage.com/api/v1/critic/reviews/status/cmq789...",
  "mappedScore": 4,
  "reviewId": "cmrev999...",
  "titleUrl": "https://thecinemontage.com/title/example-2027",
  "matchedTitle": {
    "id": "cmtit111...",
    "slug": "example-2027",
    "title": "Example",
    "mediaType": "MOVIE",
    "releaseYear": 2027
  },
  "submitted": {
    "title": "Example",
    "mediaType": "MOVIE",
    "seasonNumber": 0,
    "releaseYear": 2027,
    "imdbId": "tt9999999",
    "tmdbId": 1234567,
    "publishedAt": "2027-01-15T14:00:00.000Z"
  },
  "createdAt": "2027-01-15T14:01:02.000Z",
  "updatedAt": "2027-01-16T02:15:10.000Z"
}
```

Possible `status` values: `"published"`, `"skipped"`, `"queued"`, `"needs_verification"`, `"dismissed"`.

---

## Common Error Codes

| HTTP | `code` | Meaning |
| --- | --- | --- |
| `400` | `INVALID_JSON` / `INVALID_IMDB_ID` / `ID_CONFLICT` / `INVALID_SCORE` / `UNAPPROVED_REVIEW_DOMAIN` | Payload, ID agreement, or `reviewUrl` validation failed (see `error` text). |
| `401` | `MISSING_AUTH` / `REVOKED_OR_UNKNOWN_KEY` | Missing, malformed, or revoked Bearer key. |
| `403` | `KEY_DRY_RUN_ONLY` | Key is still in sandbox mode; pass `"dryRun": true`. |
| `403` | `CRITIC_STATUS_REQUIRED` | Account is not an active Approved Critic. |
| `404` | `NOT_FOUND` | `trackingId` does not exist or belongs to another account. |
| `413` | `PAYLOAD_TOO_LARGE` | Request body exceeds `16 KB`. |
| `429` | `RATE_LIMIT_BURST` / `RATE_LIMIT_DAILY_WRITE` / `QUEUE_LIMIT_REACHED` | Rate or queue cap reached; respect `Retry-After`. |
