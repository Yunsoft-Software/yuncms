# YunCMS Documentation

This is the user, administrator, operator and integration reference for YunCMS. You do not need to read it in file order: choose the outcome you want, complete the linked guide and return here for the next task.

## New to YunCMS?

Follow [Getting Started](getting-started.md) from an empty directory to a running Studio, first collection, restricted role and authenticated API request.

## YunCMS 2.1.5 release guide

The release guide covers installation, the managed upgrade path, and application and audit log settings for YunCMS 2.1.5. [English](yuncms-docs-2.1.5/locales/en/overview.md) · [Türkçe](yuncms-docs-2.1.5/locales/tr/overview.md) · [Bundle manifest](yuncms-docs-2.1.5/manifest.json)

## Versioned release guides (`YunCMS 2.1.4`)

Distribution-ready bilingual user and installation guides verified against the published `YunCMS 2.1.4` release (`v2.1.4`, commit `6bb66f3fdfefe2f27bde7c2d96f9c494d1c2c45e`), with localized browser screenshots captured from the verified release tarballs using synthetic data:

| Language | Guides (`YunCMS 2.1.4`) | Manifest |
| --- | --- | --- |
| English (`en`) | [Overview](yuncms-docs-2.1.4/locales/en/overview.md) · [Installation](yuncms-docs-2.1.4/locales/en/installation.md) · [CLI & Config](yuncms-docs-2.1.4/locales/en/setup-cli.md) · [Studio](yuncms-docs-2.1.4/locales/en/studio-guide.md) · [Data & RBAC](yuncms-docs-2.1.4/locales/en/data-and-access.md) · [Licensing & Ops](yuncms-docs-2.1.4/locales/en/licensing-and-operations.md) | [yuncms-docs-2.1.4/manifest.json](yuncms-docs-2.1.4/manifest.json) |
| Türkçe (`tr`) | [Genel Bakış](yuncms-docs-2.1.4/locales/tr/overview.md) · [Kurulum](yuncms-docs-2.1.4/locales/tr/installation.md) · [CLI & Yapılandırma](yuncms-docs-2.1.4/locales/tr/setup-cli.md) · [Studio](yuncms-docs-2.1.4/locales/tr/studio-guide.md) · [Veri & İzinler](yuncms-docs-2.1.4/locales/tr/data-and-access.md) · [Lisanslama & Operasyon](yuncms-docs-2.1.4/locales/tr/licensing-and-operations.md) | [yuncms-docs-2.1.4/manifest.json](yuncms-docs-2.1.4/manifest.json) |

## Versioned release guides (`YunCMS 2.1.3`)

Distribution-ready bilingual user and installation guides verified against the published `YunCMS 2.1.3` release (`v2.1.3`, commit `818019ea00312f3a0b465b5f99759d2e13021371`), with localized browser screenshots captured from a clean npm installation using synthetic data:

| Language | Guides (`YunCMS 2.1.3`) | Manifest |
| --- | --- | --- |
| English (`en`) | [Overview](yuncms-docs-2.1.3/locales/en/overview.md) · [Installation](yuncms-docs-2.1.3/locales/en/installation.md) · [CLI & Config](yuncms-docs-2.1.3/locales/en/setup-cli.md) · [Studio](yuncms-docs-2.1.3/locales/en/studio-guide.md) · [Data & RBAC](yuncms-docs-2.1.3/locales/en/data-and-access.md) · [Licensing & Ops](yuncms-docs-2.1.3/locales/en/licensing-and-operations.md) | [yuncms-docs-2.1.3/manifest.json](yuncms-docs-2.1.3/manifest.json) |
| Türkçe (`tr`) | [Genel Bakış](yuncms-docs-2.1.3/locales/tr/overview.md) · [Kurulum](yuncms-docs-2.1.3/locales/tr/installation.md) · [CLI & Yapılandırma](yuncms-docs-2.1.3/locales/tr/setup-cli.md) · [Studio](yuncms-docs-2.1.3/locales/tr/studio-guide.md) · [Veri & İzinler](yuncms-docs-2.1.3/locales/tr/data-and-access.md) · [Lisanslama & Operasyon](yuncms-docs-2.1.3/locales/tr/licensing-and-operations.md) | [yuncms-docs-2.1.3/manifest.json](yuncms-docs-2.1.3/manifest.json) |

<p align="center">
  <img src="assets/screenshots/studio-content.png" alt="YunCMS Content workspace" width="100%">
</p>

## Find the right guide

| Your goal | Read this | What you will learn |
| --- | --- | --- |
| Manage editions and content revisions | [Features and licensing](features-and-license.md) | Shared distribution, feature controls, concurrency and Premium history. |
| Compare installation methods | [Installation Options](installation.md) | Docker Compose, `npx`, persistent npm and source-checkout tradeoffs. |
| Install YunCMS with Docker | [Docker](docker.md) | Compose setup, persistent volumes, container CLI, backups and image updates. |
| Install YunCMS with npm | [Getting Started](getting-started.md) | Requirements, npm installation, first collection, editor role and first API call. |
| Operate the browser interface | [Using Studio](studio.md) | Content, Data Model, Files, users, permissions, branding, AI and mobile navigation. |
| Understand layouts and list previews | [Studio interface](studio-interface.md) | Navigation, bounded table summaries, editors, themes and responsive behavior. |
| Choose the Studio and AI language | [Localization](studio-customization.md#localization) | The eight supported languages, personal selection, project default and English fallback. |
| Configure the server | [Configuration](configuration.md) | MySQL, Files, SMTP, Redis, auth providers, rate limits and deployment URLs. |
| Build a data model | [Data Model](data-model.md) | Fields, system fields, relations, singletons, groups, ordering and visibility. |
| Secure access | [Roles and Permissions](permissions.md) | Deny-by-default actions, fields, row filters, validation and Public access. |
| Connect an application | [REST API](rest-api.md) | Authentication, CRUD, schema, Files and system endpoints. |
| Query content safely | [Items Query Language](api-query-language.md) | Fields, relations, filters, search, sorting, pagination and aggregation. |
| Automate repeated content tasks with AI | [AI Automations](ai-automations.md) | Input/output fields, preview, restricted execution users, persistent runs and MCP setup. |
| Build a visual automation graph | [Flows](flows.md) | Triggers, connected operations, branches, Content actions, native permissions and run history. |
| Put YunCMS in production | [Production Readiness](production-readiness.md) | Verification commands, test gates, dedicated test databases and environment readiness. |

## Start here

- [Installation Options](installation.md) — choose Docker Compose, remote `npx`, persistent npm or a source checkout.
- [Getting Started](getting-started.md) — install YunCMS and complete a guided first project in about 15 minutes.
- [Docker](docker.md) — run the published image with MySQL, persistent state, health checks and a pinned upgrade path.
- [Setup and CLI](setup-cli.md) — create a project, configure MySQL, bootstrap the Administrator account, start the server, back up, restore and update.
- [Using Studio](studio.md) — sign in, manage content, build collections, work with Files, users, roles, permissions, appearance and the built-in AI assistant.
- [Configuration](configuration.md) — server, MySQL, Redis, rate limits, Files/S3, SMTP, external authentication and MCP settings.
- [Data model](data-model.md) — collections, fields, system fields, singletons and M2O/O2O/O2M/M2M relations.

## API and integrations

- [REST API reference](rest-api.md) — endpoint catalogue, authentication, CRUD, schema, Files, users, roles, permissions, audit, AI, MCP and extension endpoints.
- [Items query language](api-query-language.md) — `fields`, `*`, `*.*`, nested relations, `filter`, `search`, `sort`, `limit`, `offset`, `aggregate`, `groupBy`, `expand`, limits and examples.
- [Authentication](auth.md) — sessions, refresh rotation, API tokens, password reset, email verification, OIDC, OAuth2, LDAP and SAML.
- [Public registration](public-registration.md) — default-off signup, role assignment, optional email verification and resend behavior.
- [Roles and permissions](permissions.md) — Public access, action grants, row filters, field allowlists, validation rules and system-resource delegation.
- [Files](files.md) — upload/download, gallery use, local and S3-compatible storage, public/filtered file access and reconciliation.
- [Extensions](extensions.md) — endpoint extensions, hooks, lifecycle events, scheduled jobs and the extension SDK.
- [MCP](mcp.md) — connect agents through the same query and RBAC model as REST.
- [AI assistant](ai-assistant.md) — configure the Studio assistant, provider privacy, read/write modes and permission boundaries.
- [AI automations](ai-automations.md) — repeat summaries, classification, translation and extraction when selected content changes.
- [Flows](flows.md) — connect manual actions, events, webhooks, schedules and child flows with native data operations.
- [Flow recipes](flows-recipes.md) — illustrated setup, eight importable JSON definitions, API requests and expected results.

## Studio administration

- [Studio customization](studio-customization.md) — project name, logo, favicon, accent color, theme and navigation presentation.
- [Public registration](public-registration.md) — configure controlled account signup from Branding & Appearance.
- [Using Studio](studio.md) — content operations, Data Model, Files, users, roles and permissions.

## Visual tour

| Content | Data Model |
| --- | --- |
| ![Content records](assets/screenshots/studio-content.png) | ![Data Model navigation editor](assets/screenshots/studio-data-model.png) |
| Search, filter, sort and edit records with role-aware actions. | Group collections, drag to reorder and use the crossed eye for hidden collections. |

| Files | Permissions |
| --- | --- |
| ![Files gallery](assets/screenshots/studio-files.png) | ![Permission matrix](assets/screenshots/studio-permissions.png) |
| Preview and manage local or S3-compatible assets. | Grant simple actions or open advanced field/row/write restrictions. |

## Operations

- [Docker](docker.md) — published image, Compose stack, persistent volumes, container CLI, backups and image updates.
- [Deployment](deployment.md) — production process, reverse proxy, TLS, environment and operational recommendations.
- [Upgrades](upgrades.md) — managed update, backup/restore safety and maintenance behavior.
- [Database operations](database.md) — MySQL requirements, backup concerns and database-level behavior.
- [Security](security.md) — authentication, authorization, headers, rate limiting, pressure control, request ids and secret handling.
- [Production readiness](production-readiness.md) — operator verification gates, test profiles, acceptance boundaries, and environment readiness requirements.
- [npm release tag maintenance](npm-release-tags.md) — maintainer setup and use of the CircleCI workflow for temporary npm release tags.
- [Architecture](architecture.md) — technical reference for operators and extension/integration authors who need to understand the service boundaries.

## Fast API examples

Read records with selected fields and a relation:

```bash
curl --get 'http://localhost:3008/items/articles' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  --data-urlencode 'fields=id,title,author_id.name' \
  --data-urlencode 'filter={"status":{"_eq":"published"}}' \
  --data-urlencode 'sort=-created_at' \
  --data-urlencode 'limit=25'
```

Return all readable root fields and all readable first-level relations:

```text
GET /items/articles?fields=*.*
```

Aggregate records:

```text
GET /items/orders?aggregate={"count":"*","sum":"total"}&groupBy=status
```

For the exact supported syntax and safety limits, use the [Items query language](api-query-language.md) rather than guessing query behavior.

## Documentation contract

The guides in `docs/` describe behavior available on the main YunCMS release line. Temporary implementation plans, release scratchpads and internal task lists are intentionally kept outside the public documentation set.
