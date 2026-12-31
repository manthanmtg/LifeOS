# Portfolio Module

## Overview

The portfolio module powers the public landing page for LifeOS. It stores one
profile document in the shared `content` collection, renders the public
portfolio at `/`, exposes a normalized public module view through `/portfolio`,
and links active resume uploads through the `/resume` viewer from the root
portfolio page.

The admin view at `/admin/portfolio` lets the owner edit identity copy, skills,
social links, hiring availability, and uploaded PDF resumes. The dashboard
widget summarizes profile readiness with a percentage and hero-title highlight.

## Portfolio Studio

Use **Themes** to preview a design, change section order and visibility, save a draft and publish it. The profile editor also supports an optional photo, projects with Markdown case studies, work history and highlights. See the [theme architecture](docs/THEME_ARCHITECTURE.md) and [development guide](docs/CREATING_A_THEME.md).

## Registration

| Item                 | Value               |
| -------------------- | ------------------- |
| Module slug          | `portfolio`         |
| Registry name        | `Portfolio`         |
| Icon                 | `User`              |
| Public by default    | `true`              |
| Primary content type | `portfolio_profile` |
| Resume content type  | `portfolio_resume`  |

`src/registry.ts` maps the module slug to `portfolio_profile`. Resume uploads
use the same polymorphic data layer with the separate `portfolio_resume`
discriminator.

## Data Schema

Profile payloads are validated by `PortfolioProfileSchema` in
`src/lib/schemas.ts`.

| Field                | Type                  | Notes                                                                   |
| -------------------- | --------------------- | ----------------------------------------------------------------------- |
| `full_name`          | `string`              | Required, trimmed, defaults to `Life OS`, max 100 characters.           |
| `hero_title`         | `string`              | Required public headline, 3-200 characters.                             |
| `sub_headline`       | `string?`             | Optional nonempty supporting copy, max 500 characters.                  |
| `bio`                | `string`              | Required trimmed biography, max 1000 characters.                        |
| `skills`             | `string[]`            | Up to 100 skill labels, each trimmed and limited to 50 chars.           |
| `social_links`       | `{ platform, url }[]` | Up to 50 links; platform is required and URL uses HTTP(S) or `mailto:`. |
| `available_for_hire` | `boolean`             | Drives hiring status badges and widget variant.                         |

Studio also accepts optional fields from `engine/content.ts`:

| Field        | Shape and limits                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `photo`      | HTTP(S) URL (up to 2048 characters) or an empty string.                                                                                                                    |
| `projects`   | Up to 100 entries with `title` and `summary`, plus optional `alt`, `image`, `url`, and Markdown case study `study`. Image and project URLs use HTTP(S) or an empty string. |
| `experience` | Up to 100 entries with `title`, `period`, and `summary`.                                                                                                                   |
| `highlights` | Up to 50 entries with `title` and `summary`.                                                                                                                               |

Entry titles are required and limited to 160 characters; summaries and case
studies are limited to 20,000 characters, project alt text to 240, and
experience periods to 100.

Resume payloads are validated by `ResumeSchema`.

| Field         | Type      | Notes                                                  |
| ------------- | --------- | ------------------------------------------------------ |
| `filename`    | `string`  | Required original uploaded PDF filename.               |
| `content`     | `string`  | Required nonempty string, up to 10,485,760 characters. |
| `is_active`   | `boolean` | Only the active resume is served publicly.             |
| `uploaded_at` | `string`  | ISO datetime, defaulted on create.                     |

The resume manager accepts PDF files up to 5 MiB and stores them as base64
data URLs. The payload schema itself checks the content string length, not its
PDF format.

## Features

- Profile editor with dirty-state tracking, reset, save, and status feedback.
- Readiness scoring based on core profile completeness: name, hero title,
  sub-headline, bio length, skill count, and valid social links.
- Suggested skill and social-platform shortcuts for faster profile setup.
- Resume manager for uploading PDFs up to 5MB, activating one resume, and
  deleting old files.
- Public theme renderer with an illustrated hero, section navigation,
  biography, skills, social links, and hiring availability. Both public routes
  show the resume link when an active public resume is available.
- `/resume` viewer that embeds the active PDF resume served by
  `/api/portfolio/resume` with a profile-derived filename when available.
- Dashboard widget that shows profile readiness as the percentage of six
  checks completed: a name, a hero title of at least 3 characters, a
  sub-headline of at least 8 characters, a bio of 30–1000 characters, at
  least 4 skills, and at least 2 social links with HTTP(S) URLs. Its highlight
  shows the hero title, sub-headline, and hiring availability. It reads the
  compact payload from
  `/api/widgets/summary?module_type=portfolio_profile` instead of fetching the
  full collection.

## Data Flow

```mermaid
flowchart LR
  Admin["/admin/portfolio"] --> ContentAPI["/api/content"]
  ContentAPI --> Content["content collection"]
  Content --> PublicHome["/"]
  Content --> PublicModule["/portfolio"]
  Content --> WidgetSummary["/api/widgets/summary"]
  WidgetSummary --> Widget["/admin bento widget"]
  Content --> ResumePage["/resume"]
  ResumePage --> ResumeAPI["/api/portfolio/resume"]
  Content --> ResumeAPI
  ResumeAPI --> Browser["inline PDF response"]
```

## API Examples

Create the public profile with an authenticated admin session (replace the
cookie value with a valid `lifeos_token`):

```bash
curl -X POST http://localhost:3091/api/content \
  -H 'Cookie: lifeos_token=YOUR_TOKEN' \
  -H 'Origin: http://localhost:3091' \
  -H "Content-Type: application/json" \
  -d '{
    "module_type": "portfolio_profile",
    "is_public": true,
    "payload": {
      "full_name": "Life OS",
      "hero_title": "Builder of focused digital systems",
      "sub_headline": "I design and ship practical tools for personal operations.",
      "bio": "A concise background paragraph for the public portfolio.",
      "skills": ["TypeScript", "Next.js", "Product Strategy", "UX Engineering"],
      "social_links": [
        { "platform": "GitHub", "url": "https://github.com/example" },
        { "platform": "Website", "url": "https://example.com" }
      ],
      "available_for_hire": true
    }
  }'
```

Fetch the active resume PDF:

```bash
curl -L http://localhost:3091/api/portfolio/resume --output resume.pdf
```

## Implementation Notes

- `AdminView.tsx` owns profile editing and resume management.
- `View.tsx` renders the public profile and handles the empty state. The page
  passes resume availability from `getPublicSiteData`.
- `engine/render.tsx` composes the selected design for both routes and Studio previews.
- `src/app/resume/page.tsx` hosts the resume viewer, while
  `src/app/api/portfolio/resume/route.ts` streams the active PDF.
- `Widget.tsx` fetches the `portfolio_profile` widget summary and renders the
  constrained bento tile.
