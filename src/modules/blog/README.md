# Blog Module

The blog module stores editorial content in the shared `content` collection using
`module_type: "blog_post"`. It supports draft-to-publish workflows, markdown
authoring, tag filtering, SEO metadata, and a public reading surface under
`/blog`.

## Registration

| Field              | Value                                        |
| ------------------ | -------------------------------------------- |
| Registry slug      | `blog`                                       |
| Content type       | `blog_post`                                  |
| Default visibility | Public                                       |
| Admin route        | `/admin/blog`                                |
| Public route       | `/blog`                                      |
| Public item route  | `/blog/[slug]`                               |
| Widget summary     | `/api/widgets/summary?module_type=blog_post` |

## Data Schema

`src/lib/schemas.ts` validates `blog_post` payloads with `BlogPostSchema`.

| Payload field            | Type            | Notes                                                         |
| ------------------------ | --------------- | ------------------------------------------------------------- |
| `title`                  | string          | Required. 3-200 characters.                                   |
| `slug`                   | string          | URL-safe slug (`[a-z0-9]+(?:-[a-z0-9]+)*`), max 200 chars.    |
| `content`                | string          | Required markdown content, max 1,000,000 chars.               |
| `status`                 | enum            | `draft` (default), `published`, `archived`.                   |
| `published_at`           | datetime string | Optional ISO 8601 publication timestamp.                      |
| `tags`                   | string array    | Up to 20 nonempty tags, 50 characters each; defaults to `[]`. |
| `estimated_reading_time` | number          | Optional integer read-time override, 1-600 minutes.           |
| `seo_description`        | string          | Optional SEO text, max 160 chars.                             |
| `excerpt`                | string          | Optional summary, max 280 characters.                         |
| `cover_image_url`        | URL string      | Optional HTTP(S) hero image URL, max 2,048 characters.        |
| `cover_image_alt`        | string          | Optional cover description, max 200 characters.               |

### Runtime DTOs in `src/modules/blog/types.ts`

- `BlogPayload`: module payload shape used by admin/public views.
- `BlogPost`: complete document shape from `/api/content`.
- `BlogSummary`: compact metrics used by the widget.

## Admin Experience

`AdminView.tsx` is a rich client module that:

- fetches posts via `GET /api/content?module_type=blog_post`,
- supports status filtering (`all`, `draft`, `published`, `archived`),
- persists posts with autosave and manual save,
- auto-generates slugs from titles (can be overridden manually),
- computes reading-time, tag input parsing, and searchable/sortable list views,
- supports status transitions and delete flows.

Valid new drafts autosave after 1.2 seconds and continue saving using the returned record ID and version. The editor also stores local recovery data. If the first create response is lost or the editor closes while creation is in flight, automatic retries stop. Use the saved local draft, reload the queue, and check the slug. If the post exists, open it and reconcile the local text; otherwise, an explicit save checks the queue again and offers a retry.

## Widget

`Widget.tsx` follows the widget contract:

- Fetches compact data from `/api/widgets/summary?module_type=blog_post`.
- Shows hero published-count metric via `WidgetStat`.
- Highlights the latest public post, the draft backlog, or an archive/empty state.
- Shows a warning when the summary request fails or returns no data.

## Public Experience

`View.tsx` renders the server-loaded `/blog` archive. Search, tag, and page
parameters work without JavaScript. Only posts that are both published and
public appear in the archive, article pages, and anonymous content reads.
The article and private editor preview share the Markdown renderer. The editor loads it on demand for Preview and Split. Archive entries without a usable cover image use a local SVG illustration selected by slug.

## API Quickstart

Create or update posts from admin clients using these endpoints:

```bash
# List blog posts (admin sees all visibility states)
GET /api/content?module_type=blog_post

# Create a draft
POST /api/content
Content-Type: application/json

{
  "module_type": "blog_post",
  "is_public": true,
  "payload": {
    "title": "How I rebuilt my writing loop",
    "slug": "how-i-rebuilt-my-writing-loop",
    "content": "# Draft heading\n\nNotes...",
    "status": "draft",
    "tags": ["lifeos", "workflow"],
    "seo_description": "Short SEO summary"
  }
}

# Publish a post using the version returned by an authenticated read
PATCH /api/content/{id}
Content-Type: application/json
If-Match: <version>
{
  "payload": {
    "status": "published"
  }
}
```

The first publication stamps `published_at` when no date exists. Archiving and
restoring preserve it. A stale `If-Match` returns 409; reload the record and
reconcile local edits before retrying. `PUT` replaces the entire payload;
`PATCH` merges only the supplied fields. Visibility is independent of status.

## Related Files

- [Registry mapping](../..//registry.ts)
- [Schema registry](../..//lib/schemas.ts)
- [Admin UI](./AdminView.tsx)
- [Widget](./Widget.tsx)
- [Public view](./View.tsx)

### Slug index rollout

Before deploying the Blog slug constraint, back up the database and pause Blog writes. On a disposable copy first, group `blog_post` documents with string `payload.slug` values by exact slug. Resolve collisions with the owner, retaining the public post's existing URL where possible. Then create the index before resuming writes:

```javascript
db.content.aggregate([
  { $match: { module_type: "blog_post", "payload.slug": { $type: "string" } } },
  { $group: { _id: "$payload.slug", count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } },
]);
db.content.createIndex(
  { "payload.slug": 1 },
  {
    name: "blog_slug_unique",
    unique: true,
    partialFilterExpression: {
      module_type: "blog_post",
      "payload.slug": { $type: "string" },
    },
  },
);
```

Restore rejects duplicate Blog slugs before deleting data. Keep the index and the published-and-public visibility rule during a rollback. A slug change breaks old links. Changes to published posts stay local until you select **Save changes**. If another writer changed the post, copy the local Markdown and reload the latest version before reconciling it.
