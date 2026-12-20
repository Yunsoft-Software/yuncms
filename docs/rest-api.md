# REST API Reference

YunCMS exposes a REST API for dynamic collection data, schema administration, authentication, users, roles, permissions, Files, Studio settings, audit, AI/MCP integrations and installed endpoint extensions.

Default local origin:

```text
http://localhost:3008
```

Most authenticated endpoints use:

```http
Authorization: Bearer <access-token-or-api-token>
```

JSON writes use:

```http
Content-Type: application/json
```

Every response receives an `X-Request-Id`. A caller may provide a valid `X-Request-Id`; otherwise YunCMS creates one.

## Response shapes

Collection/list endpoints normally return:

```json
{
  "data": []
}
```

Items collection reads additionally include pagination metadata:

```json
{
  "data": [],
  "meta": {
    "total_count": 0,
    "limit": 100,
    "offset": 0
  }
}
```

Single resources normally return:

```json
{
  "data": {
    "id": "..."
  }
}
```

Errors use:

```json
{
  "errors": [
    {
      "code": "INVALID_QUERY",
      "message": "Unknown field: secret",
      "path": "filter.secret",
      "request_id": "..."
    }
  ]
}
```

Known authentication, authorization, validation and schema conflicts map to 4xx responses. Capacity/shared-state failures can return 503. Unexpected server failures return a generic client-safe error while the request id remains available for log correlation.

# Health and readiness

```text
GET /health
GET /ready
```

`/health` confirms that the HTTP process is alive:

```json
{
  "status": "ok",
  "request_id": "..."
}
```

`/ready` also checks MySQL and any Redis instance configured as required shared state. A ready response reports the active cache/rate-limit stores:

```json
{
  "status": "ready",
  "request_id": "...",
  "shared_state": {
    "cache": "memory",
    "api_rate_limit": "memory",
    "auth_rate_limit": "memory"
  }
}
```

# Human labels and API keys

Collections and fields keep human-readable labels separate from stable machine identifiers.

```json
{
  "name": "Customer Requests",
  "collection": "customer_requests"
}
```

```json
{
  "name": "Sales Price",
  "field": "sales_price",
  "type": "decimal"
}
```

URLs, JSON property names, filters, sorting and relation paths always use the stable `collection` / `field` key. Changing a display name does not silently rename the underlying table, column or integration contract.

# Authentication

## Provider discovery

```text
GET /auth/providers
```

Returns public metadata for configured external authentication providers. An empty list is valid when only email/password authentication is configured.

## Email/password login

```text
POST /auth/login
```

```bash
curl 'http://localhost:3008/auth/login' \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"your-password"}'
```

The response contains an opaque access credential and refresh credential. See [`auth.md`](auth.md) for token lifetimes, rotation and revocation.

## External authentication

Browser-based providers use:

```text
GET  /auth/login/:provider
GET  /auth/callback/:provider
POST /auth/callback/:provider
POST /auth/exchange
```

The callback can be GET or POST depending on the configured provider protocol. Browser login finishes through a short-lived handoff code which Studio exchanges through `/auth/exchange`.

LDAP-style username/password providers use:

```text
POST /auth/login/:provider
```

## Refresh and logout

```text
POST /auth/refresh
POST /auth/logout
POST /auth/logout-all
```

`/auth/logout` and `/auth/logout-all` require a session access token, not a static API token.

## Public registration, password reset and email verification

```text
POST /auth/register
POST /auth/password-reset/request
POST /auth/password-reset/confirm
POST /auth/email-verification/request
POST /auth/email-verification/confirm
```

Password-reset request responses intentionally do not reveal whether an account exists.

Public registration is disabled by default, accepts only email/password credentials and assigns the Administrator-configured normal role. Email-verification resend responses are also non-enumerating. See [Public registration](public-registration.md).

## API tokens

```text
GET    /auth/tokens
POST   /auth/tokens
DELETE /auth/tokens/:id
```

The plaintext token is returned only when created. Stored/listed token data never exposes the secret or hash.

# Items: dynamic collection data

Every project collection is available at:

```text
GET    /items/:collection
GET    /items/:collection/:id
POST   /items/:collection
PATCH  /items/:collection/:id
DELETE /items/:collection/:id
```

All operations are evaluated through the active role/accountability. The generic Items API does not provide an unguarded path to internal system tables.

## Read a collection

```bash
curl --get 'http://localhost:3008/items/orders' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  --data-urlencode 'fields=id,order_no,total,status,customer_id.name' \
  --data-urlencode 'filter={"status":{"_in":["paid","processing"]},"total":{"_gte":1000}}' \
  --data-urlencode 'search=acme' \
  --data-urlencode 'sort=-created_at,order_no' \
  --data-urlencode 'limit=25' \
  --data-urlencode 'offset=0'
```

Collection reads support:

- `fields` including `*`, `*.*` and nested relation projection;
- `filter` with comparison, list, null and text operators plus `_and`/`_or`;
- `search` across readable string/text fields;
- `sort` with multiple ascending/descending fields;
- `limit` / `offset` pagination;
- `aggregate` / `groupBy`;
- relation expansion using relation paths or `expand`.

The complete syntax, limits and examples are in [`api-query-language.md`](api-query-language.md).

## Read one

```bash
curl --get 'http://localhost:3008/items/articles/ARTICLE_ID' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  --data-urlencode 'fields=id,title,author_id.name'
```

Single-record reads accept `fields` and `expand`.

## Create

```bash
curl 'http://localhost:3008/items/customer_requests' \
  -X POST \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"title":"New quote request","priority":7}'
```

Success returns HTTP 201 with the created record in `data`.

## Update

```bash
curl 'http://localhost:3008/items/customer_requests/RECORD_ID' \
  -X PATCH \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"status":"resolved"}'
```

## Delete

```bash
curl 'http://localhost:3008/items/customer_requests/RECORD_ID' \
  -X DELETE \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

Success returns `204 No Content`.

# Schema administration

Schema mutation is an administrative/system capability. Destructive collection, field and managed many-to-many deletion requires an explicit `destructive=true` query flag where documented below.

## Collections

```text
GET    /schema/collections
POST   /schema/collections
GET    /schema/collections/:collection
PATCH  /schema/collections/:collection
DELETE /schema/collections/:collection?destructive=true
```

Create:

```bash
curl 'http://localhost:3008/schema/collections' \
  -X POST \
  -H 'Authorization: Bearer ADMIN_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{
    "name":"Customer Requests",
    "collection":"customer_requests",
    "note":"Incoming sales and support requests",
    "hidden":false,
    "metadata":{"icon":"inbox","sort":20},
    "systemFields":["created_at","updated_at","created_by","updated_by"]
  }'
```

Changing only `name`, `note`, visibility or UI metadata does not rename the physical collection key.

`PATCH /schema/collections/:collection` also accepts `systemFields` to add native managed fields to an existing collection. The migration is additive and idempotent; ordinary name collisions return 409 `FIELD_EXISTS`. Legacy timestamps use the migration time and legacy actors stay `null`. See [system fields](data-model.md#system-fields) for backfill, authorization and recovery behavior.

## Fields

```text
GET    /schema/collections/:collection/fields
POST   /schema/collections/:collection/fields
GET    /schema/collections/:collection/fields/:field
PATCH  /schema/collections/:collection/fields/:field
PATCH  /schema/collections/:collection/fields/:field/schema
POST   /schema/collections/:collection/fields/:field/recovery/inspect
POST   /schema/collections/:collection/fields/:field/recovery
DELETE /schema/collections/:collection/fields/:field?destructive=true
```

Creation and physical schema updates accept boolean `unique` and `indexed` options. Unique constraints are enforced by MySQL and conflicting writes or existing data return 409 `DUPLICATE_KEY`. See [data-model field constraints](data-model.md) for supported storage, NULL/collation behavior and safe migrations.

If interrupted creation leaves a physical column without field metadata, normal creation returns 409 `SCHEMA_RECOVERY_REQUIRED`. It never adopts or drops the column. An administrator can inspect recovery with `{ "definition": { "field": "content", "type": "text" } }`, then explicitly confirm the same definition using `{ "definition": { "field": "content", "type": "text" }, "expectedSignature": "<inspection signature>", "confirm": true }`. Inspection returns the actual/expected physical shape, `compatible`, `schemaVersion` and `signature`; confirmation returns 201 with the recovered field. Different physical schemas return 409 `SCHEMA_RECOVERY_MISMATCH`; changed definitions/schema versions return 409 `SCHEMA_RECOVERY_STALE`. Existing metadata returns 409 `FIELD_EXISTS`. Inspect again after a stale response. Both endpoints require native schema-manager accountability; public and non-administrator roles remain forbidden.

Recovery writes metadata and increments schema version atomically, without changing the original column or records. Native `schema.field.create` admission still applies. Relation-owned fields, extra foreign/check constraints and system collections cannot be recovered this way. See [interrupted field recovery](data-model.md#interrupted-field-creation) for precautions and the direct service methods.

Example string field:

```json
{
  "name": "Title",
  "field": "title",
  "type": "string",
  "length": 255,
  "required": true
}
```

Example decimal field:

```json
{
  "name": "Sales Price",
  "field": "sales_price",
  "type": "decimal",
  "precision": 12,
  "scale": 2
}
```

File/Image controls are UUID-backed semantic fields selected from the Files library:

```json
{
  "name": "Cover Image",
  "field": "cover_image",
  "type": "uuid",
  "interface": "image",
  "options": {
    "accept": "image/*",
    "preview": true
  }
}
```

Physical field mutations such as required/nullability and managed indexing use the separate `/schema` field mutation endpoint so UI metadata changes are not confused with DDL changes.

See [`data-model.md`](data-model.md) for field families, system fields, deletion behavior and relation modeling.

## Relations

```text
GET    /schema/relations
GET    /schema/relations/:manyCollection/:manyField
GET    /schema/collections/:collection/relations/o2m
POST   /schema/relations/m2o
DELETE /schema/relations/m2o/:manyCollection/:manyField
POST   /schema/relations/o2o
DELETE /schema/relations/o2o/:manyCollection/:manyField
POST   /schema/relations/m2m
DELETE /schema/relations/m2m/:junctionCollection?destructive=true
```

Many-to-one:

```json
{
  "manyCollection": "articles",
  "manyField": "author_id",
  "oneCollection": "authors",
  "onDelete": "SET NULL"
}
```

One-to-one uses the same many/one shape and is physically enforced with a foreign key plus unique index.

Managed many-to-many:

```json
{
  "junctionCollection": "article_tags",
  "leftCollection": "articles",
  "rightCollection": "tags"
}
```

## Extensible system resources

Administrators may add bounded optional custom fields to explicitly extensible system collections:

```text
POST /schema/system-collections/:collection/fields
```

Current supported resources include users, files and roles. Internal session/token/permission/audit structures are not made generically extensible through this endpoint.

# Users

```text
GET    /users
POST   /users
GET    /users/:id
PATCH  /users/:id
DELETE /users/:id
```

Management-created accounts are treated as verified management users. `PATCH /users/:id` updates `email`, `role`, `status` and writable custom `yuncms_users` system extension fields. Delegated user-management permissions still enforce protected Administrator/Public role invariants.

### Query parameters (`GET /users`)

`GET /users` supports bounded pagination and search queries while maintaining backward compatibility with Studio client-side paging:

- **Empty query compatibility contract**: When called with no query parameters (`GET /users`), the endpoint returns the unbounded user list, preserving full-list compatibility for Studio client-side paging.
- **Bounded mode**: Providing any query parameter activates bounded mode with pagination and search limits.
- **Supported parameters**:
  - `limit`: Integer, defaults to `100`, minimum `1`, maximum `500`.
  - `offset`: Integer, defaults to `0`, minimum `0`, maximum `1000000`.
  - `search`: String, maximum `200` characters. Performs a substring search across user `email`. Special characters (`%`, `_`, `\`) are escaped and matched literally.
- **Validation**: Unknown keys (such as `fields`, `filter`, `sort`), array/object/boolean parameters, negative numbers, and out-of-range values are rejected with HTTP 400 (`INVALID_QUERY`).
- **Stable ordering**: Results are consistently ordered by `email ASC, id ASC`.
- **Safe output**: User listings never expose `password_hash`, tokens, or credentials.

Example URLs:

```bash
# Full list (unbounded, Studio compatibility)
curl 'http://localhost:3008/users' \
  -H 'Authorization: Bearer YOUR_TOKEN'

# Bounded pagination
curl 'http://localhost:3008/users?limit=25&offset=0' \
  -H 'Authorization: Bearer YOUR_TOKEN'

# Search by email
curl 'http://localhost:3008/users?search=admin@example.com' \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

# Roles and permissions

```text
GET    /roles
POST   /roles
GET    /roles/:id
PATCH  /roles/:id
DELETE /roles/:id

GET    /permissions
POST   /permissions
GET    /permissions/:id
PATCH  /permissions/:id
DELETE /permissions/:id
```

A permission is scoped to a role, collection/resource and action (`read`, `create`, `update`, `delete`). Project collection permissions may also define field allowlists, row filters and prospective create/update validation rules.

Selected system resources such as users, files and roles can be explicitly delegated through their dedicated services while protected resource invariants remain enforced.

See [`permissions.md`](permissions.md).

### Query parameters (`GET /roles`)

`GET /roles` supports bounded pagination and search queries:

- **Empty query compatibility contract**: An empty query (`GET /roles`) preserves the current unbounded list for Studio client-side paging compatibility.
- **Bounded mode**: Any query parameter activates bounded mode.
- **Supported parameters**:
  - `limit`: Integer, defaults to `100`, minimum `1`, maximum `500`.
  - `offset`: Integer, defaults to `0`, minimum `0`, maximum `1000000`.
  - `search`: String, maximum `200` characters. Searches across role `name` and `description`. Special characters (`%`, `_`, `\`) are escaped and matched literally.
- **Validation**: Unknown query keys, non-string searches, arrays/objects/booleans, and out-of-range values return HTTP 400 (`INVALID_QUERY`).
- **Stable ordering**: Results are consistently ordered by `name ASC, id ASC`.

Example URLs:

```bash
# Full list (unbounded)
curl 'http://localhost:3008/roles' \
  -H 'Authorization: Bearer YOUR_TOKEN'

# Bounded pagination
curl 'http://localhost:3008/roles?limit=50&offset=0' \
  -H 'Authorization: Bearer YOUR_TOKEN'

# Search by name or description
curl 'http://localhost:3008/roles?search=editor' \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

# Files

```text
GET    /files
POST   /files
POST   /files/reconcile
GET    /files/:id
GET    /files/:id/content
PATCH  /files/:id
DELETE /files/:id
```

Files access follows the explicit `yuncms_files` permission model. This permits intentional authenticated or Public read access when an administrator grants it; filtered read grants can expose only a permitted subset.

## Upload

Upload bytes are sent directly instead of base64 JSON:

```bash
curl 'http://localhost:3008/files?storage=local' \
  -X POST \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -H 'Content-Type: application/octet-stream' \
  -H 'X-Filename: product-photo.png' \
  -H 'X-Mimetype: image/png' \
  -H 'X-Title: Product photo' \
  --data-binary '@./product-photo.png'
```

When an S3-compatible driver is configured, use `?storage=s3`.

## Download

```bash
curl 'http://localhost:3008/files/FILE_ID/content' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  --output downloaded-file.bin
```

Content reads enforce the same Files read permission and row filter as metadata reads.

## Reconciliation

`POST /files/reconcile` is an administrative maintenance operation. It is dry-run by default:

```json
{
  "storage": "local",
  "deleteOrphans": false,
  "minimumAgeMs": 3600000
}
```

See [`files.md`](files.md).

# Studio navigation and settings

```text
GET /studio-navigation
GET /studio-navigation/collections
GET /studio-navigation/collections/:collection/fields
GET /studio-navigation/collections/:collection/capabilities?ids=["RECORD_UUID"]
GET /studio-navigation/relations
GET /studio-settings
GET /studio-settings/logo
GET /studio-settings/favicon
PATCH /studio-settings
```

Public and managed Studio settings include effective `white_label_enabled`,
`white_label_available` and `premium` booleans. These are read-only and cannot be
granted in a PATCH. Changing `brand_name`, `logo_url`, `logo_file` or
`favicon_file` requires an entitled, enabled `whiteLabel` feature. Community
responses always use the official brand, and file-backed branding endpoints
return 404 while white-label is inactive. Other appearance and registration
settings retain their existing administrator boundary. See
[white-label branding](features-and-license.md#white-label-branding-and-community-identity).

Safe display settings are readable before authentication so the login/reset/verification screens can render configured branding. Updating Studio settings requires administrative/system access.

Logo and favicon settings point to Files records rather than arbitrary external asset URLs.

Studio metadata discovery paths require authentication. They return only project collections with native read permission, fields in the caller's read allowlist (plus the primary key), and relations between visible collections/fields. Collection metadata is limited to navigation display properties. These read-only endpoints support ordinary Content users; `/schema` administration remains privileged. Field/row restrictions on the actual `/items` operations remain authoritative.

`GET /studio-navigation/collections/:collection/capabilities` requires native collection-read permission and returns `{create:{allowed,fields},update:{allowed,fields},delete:{allowed,fields},records:{}}`. Actions without a native grant return `allowed:false` and an empty field list. Optional `ids` is a URL-encoded JSON array of at most 100 string/finite-number primary keys. With ids, `records[id]` contains `update`/`delete` booleans evaluated against both the native read-row filter and the mutation filter; unreadable or unmatched ids return false. Only project collections are discoverable. Invalid ids/extra query options return 400, unauthenticated callers 401, and unknown/system collections 404. This is a current UI capability snapshot; `/items` checks the authoritative permissions again when a mutation occurs.

See [`studio.md`](studio.md) and [`studio-customization.md`](studio-customization.md).

# Audit

```text
GET  /audit
POST /audit/cleanup
```

Audit access and cleanup are privileged operations. Retention and cleanup batch limits are configurable. Native audit events record request IDs and resource metadata with sensitive values redacted. With `AUDIT_LOG_ENABLED=false`, new audit entries are paused and existing entries remain available through this API.

# AI assistant

When configured, the AI API is mounted under:

```text
/ai
```

The built-in Studio assistant uses the authenticated request's normal accountability. Model/tool access does not create an Administrator bypass. Data-changing tools also require the configured AI write capability and the user's selected per-conversation access mode.

`POST /ai/chat` accepts `locale` values `en`, `tr`, `es`, `de`, `fr`, `pt-BR`, `ja` and `zh-CN`. YunCMS canonicalizes locale casing, asks the provider to answer in the selected language and falls back to English when the value is missing or unsupported.

| Method and path | Access and behavior |
| --- | --- |
| `GET /ai/status` | Authenticated user; configuration availability without credentials or routing details. |
| `GET /ai/settings` | Administrator; provider URL/model, optional routing, safety limits and `has_api_key`, never the saved key. |
| `PATCH /ai/settings` | Administrator; update the same settings. `provider` is a bounded optional gateway routing object; `null` or `{}` clears it. Changing URL requires explicit key replacement/removal and clears old routing unless supplied again. |
| `POST /ai/chat` | Authenticated user; the response's `mutations` array is the proof of completed changes; bounded messages, locale and permitted access mode. The destination, model and routing come from server settings. |

See [`ai-assistant.md`](ai-assistant.md) for compatible provider shortcuts, custom
endpoints, the complete routing contract, configuration, privacy, write modes and
prompt-injection boundaries.

# AI automations

Authenticated Administrators manage rules through `GET /automations`, `GET /automations/configuration`, `POST /automations`, `PUT /automations/:id`, `DELETE /automations/:id`, `POST /automations/preview`, `GET /automations/:id/runs` and `POST /automations/runs/:id/retry`.

Background execution uses the configured normal Run as user's permissions. See [AI Automations](ai-automations.md) for full request/response definitions, field restrictions, queue behavior, failure codes and privacy.

# Flows

Administrators manage graphs through `GET /flows`, `GET /flows/configuration`, `POST /flows`, `GET /flows/:id`, `PUT /flows/:id`, `DELETE /flows/:id?revision=1` and `GET /flows/:id/runs`. Updates/deletes require the current revision.

Authenticated callers discover granted manual actions through `GET /flows/available?collection=articles` and execute them with `POST /flows/:id/run`. Webhooks use `GET` or `POST /flows/trigger/:id` with explicitly configured method/access. Flow execution uses an explicitly selected accountability and native services. See [Flows](flows.md) for definitions, templates, operation options, queue behavior and authorization boundaries.

# MCP

When enabled, MCP is mounted under:

```text
/mcp
```

MCP requests reuse YunCMS services, Items query limits and RBAC. Administrators manage endpoint access, authentication, Host/Origin boundaries, writes and result limits in Studio.

See [`mcp.md`](mcp.md) for transport, tools, authentication, origin/host controls and write configuration.

# Endpoint extensions

An installed endpoint extension with id `orders` is mounted at:

```text
/extensions/orders
```

Extension routers run after authentication middleware and can reuse request accountability and registered services. See [`extensions.md`](extensions.md).

# Request protection

The HTTP layer includes:

- security headers and same-origin Studio policy;
- configurable API and authentication rate limits;
- optional Redis-backed shared rate-limit state;
- pressure limits for concurrent requests/heap pressure;
- structured request ids and redacted error logging;
- request-size limits for JSON and file uploads;
- fail-closed query/schema/permission validation.

Configuration details are in [`configuration.md`](configuration.md) and deployment guidance is in [`deployment.md`](deployment.md).

# Related documentation

- [`api-query-language.md`](api-query-language.md) — all Items query methods and limits.
- [`data-model.md`](data-model.md) — collections, fields, system fields and relations.
- [`auth.md`](auth.md) — authentication and external providers.
- [`permissions.md`](permissions.md) — RBAC, row filters, field permissions and system-resource delegation.
- [`files.md`](files.md) — local/S3 storage and reconciliation.
- [`extensions.md`](extensions.md) — endpoint and hook extensions.

## Feature controls and edit revisions

See [Features and licensing](features-and-license.md) for `/features`,
`Prefer: yuncms-edit-state`, conditional item writes and Premium history endpoints.
