# 🧠 Life OS

**Your personal command center for life — portfolio, productivity, health & finance.**

[![Stars](https://img.shields.io/github/stars/manthanmtg/LifeOS?style=flat&color=ffd700)](https://github.com/manthanmtg/LifeOS/stargazers)
[![Forks](https://img.shields.io/github/forks/manthanmtg/LifeOS?style=flat&color=4ade80)](https://github.com/manthanmtg/LifeOS/network)
[![License](https://img.shields.io/github/license/manthanmtg/LifeOS?style=flat&color=60a5fa)](https://github.com/manthanmtg/LifeOS/blob/main/LICENSE)
[![Next.js](https://img.shields.io/badge/Built_with-Next.js_16-black?style=flat&color=000000)](https://vercel.com)
[![Discord](https://img.shields.io/badge/Join_Community-4ade80?style=flat)](https://discord.gg)

---

## ✨ Why Life OS?

> **One app. Infinite possibilities.** Your public portfolio, private dashboard, and life operating system — all in one beautiful, self-hosted package.

- **Public Portfolio** — Professional presence that showcases your work, blog, and skills
- **Private Command Center** — 30 modules for tasks, habits, finance, health & more
- **100% You** — Full ownership. Your data. Your rules. Self-host anywhere
- **AI-Powered** — Track AI usage, costs, and integrate intelligent automation

---

## 🚀 Features

### 💡 Ideas & Tasks

- **Ideas** — Kanban-style idea board. 5 stages: Raw → Exploring → Building → Launched → Archived. Promote winning ideas to your portfolio!
- **Compass** — Prioritized task management with P1-P5 levels. Workspace organization for focused execution.
- **Todo** — Clean, distraction-free task list with custom UI and quick actions.

### ❤️ Health & Habits

- **Habit Tracker** — GitHub-style heatmap calendar. Track streaks, color-coded days, daily logging with visual progress.
- **Reading Queue** — URL-based queue with priority levels, type filters (article/video/book), read/unread tracking.
- **Bookshelf** — Personal library with progress bars, star ratings, reading status, and notes.

### 💰 Finance

- **Expenses** — Daily spending ledger with category tags, smart suggestions, and visual analytics.
- **Subscriptions** — Track recurring costs, renewal countdowns, monthly burn rate calculation.
- **EMI Tracker** — Loan management with cost distribution charts and payment schedules.

### 🎯 Goals & Metrics

- **Analytics** — Self-hosted page views, device breakdown, top pages, referrers — no third-party scripts!
- **AI Usage** — Track token counts across AI providers, monitor costs, optimize spending.
- **Crop History** — Agricultural tracking with formulas, area-based analytics for the farming-minded.

### 📦 Productivity & More

- **Blog** — Markdown editor with dual-pane preview, draft/publish/archive workflow, SEO-friendly.
- **Portfolio** — Hero section, bio, skills, social links, "Available for hire" badge.
- **Calculators** — Custom math tools with saved calculations.
- **Shopping List** — Inventory management with category filters.
- **Rain Tracker** — Precipitation logging with area-wise distribution.

---

## 🖥️ Screenshots

|                                 Admin Dashboard                                  |                              Portfolio                               |
| :------------------------------------------------------------------------------: | :------------------------------------------------------------------: |
| ![Admin Dashboard](https://placehold.co/600x400/1a1a2e/FFF?text=Admin+Dashboard) | ![Portfolio](https://placehold.co/600x400/1a1a2e/FFF?text=Portfolio) |

|                            Ideas Board                             |                             Habit Tracker                             |
| :----------------------------------------------------------------: | :-------------------------------------------------------------------: |
| ![Ideas](https://placehold.co/600x400/1a1a2e/FFF?text=Ideas+Board) | ![Habits](https://placehold.co/600x400/1a1a2e/FFF?text=Habit+Tracker) |

---

## 🛠️ Tech Stack

| Layer          | Technology                                    |
| -------------- | --------------------------------------------- |
| **Framework**  | Next.js 16 (App Router, Turbopack)            |
| **Styling**    | Tailwind CSS v4, Framer Motion                |
| **Database**   | MongoDB Atlas (polymorphic single collection) |
| **Validation** | Zod v4                                        |
| **Auth**       | jose (edge-compatible JWT)                    |
| **Deployment** | Any Node.js host                              |

```
┌─────────────────────────────────────────────────────────────┐
│                     Life OS Architecture                     │
├─────────────────────────────────────────────────────────────┤
│  Client (Next.js)                                           │
│  ├── Public Portfolio / Blog                                │
│  ├── Admin Dashboard (Bento Grid)                           │
│  └── 30 Modular AdminViews                                  │
├─────────────────────────────────────────────────────────────┤
│  API Layer                                                  │
│  ├── /api/content — Polymorphic CRUD                       │
│  ├── /api/auth/login — JWT Authentication                   │
│  ├── /api/system — Global config                            │
│  ├── /api/metrics — Self-hosted analytics                  │
│  ├── /api/notifications — Adapter config + dispatch         │
│  └── /api/export / import — Data portability               │
├─────────────────────────────────────────────────────────────┤
│  Database (MongoDB)                                        │
│  ├── system (config)                                        │
│  ├── content (polymorphic: module_type + payload)          │
│  ├── metrics (analytics events)                            │
│  ├── notification_channels (encrypted adapters)             │
│  ├── notification_deliveries (90-day delivery history)      │
│  └── notification_inbox (private alerts, 90 days)          │
└─────────────────────────────────────────────────────────────┘
```

---

## 🏃‍♂️ Quick Start

### Prerequisites

- **Node.js** ≥ 18
- **pnpm** — `npm install -g pnpm`
- **MongoDB Atlas** — [Free cluster](https://www.mongodb.com/cloud/atlas/register)

### 1. Clone & Install

```bash
git clone https://github.com/manthanmtg/LifeOS.git
cd LifeOS
pnpm install
```

### 2. Environment Variables

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/lifeos?retryWrites=true&w=majority
ADMIN_PASSWORD=YourSecurePassword123
JWT_SECRET=some-long-random-secret-string
```

In **Settings → Notifications** enable the private inbox, connect external
channels or use both. Turn on global delivery when ready. Choose an event in
module routing to change its destinations or allow it through quiet hours.
Set the LifeOS address in **Edit schedule** for links back to your workspace.

In **Reminders** select **Send a reminder alert**, then **10 min before** and
optionally **At due time**. Choose **Keep reminding me until done** and an
interval for follow-ups. Snoozing moves alerts to the new time. You can also
complete and snooze reminders from the bell in the admin shell.

External channels support Telegram, [Slack incoming webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) or [Discord webhooks](https://docs.discord.com/developers/resources/webhook).
Connecting sends a real test message. New channels in Settings start paused.
Review module routing before switching a channel on, especially for private
health and financial reminders. **Preview due** works with global delivery
paused. See the [delivery contract](src/lib/README.md#notifications) for defaults,
the catch-up window and retry behavior.

The admin UI can generate an encryption key in MongoDB. To store it separately,
set `NOTIFICATION_ENCRYPTION_KEY` before creating channels. Preserve the same
key across restarts and restores. Generate a key with

```bash
openssl rand -base64 32
```

### 3. Run

```bash
pnpm dev
```

- **Public site:** http://localhost:3091
- **Admin login:** http://localhost:3091/admin/login

> 💡 First run auto-seeds the database with default config.

---

## ☁️ Deploy

### Vercel (optional)

```bash
npm i -g vercel
vercel
```

Set environment variables in Vercel dashboard.

### Self-Host (Docker/Railway/Render)

```bash
pnpm build
pnpm start
```

Automatic notifications require a running Node.js process. In production the
built-in worker checks reminders every 15 seconds and other sources every minute
while global delivery is enabled. Sleeping or serverless hosts can delay alerts.
Use `LIFEOS_NOTIFICATION_WORKER=on` to opt in during development. To use a host
scheduler, set `LIFEOS_NOTIFICATION_WORKER=off` and run
`python3 scripts/dispatch-notifications.py` **every minute** with `ADMIN_PASSWORD`
in its environment. Set `LIFEOS_DISPATCH_ORIGIN` for a different loopback origin
(default `http://127.0.0.1:3091`). The script exits nonzero on failure or when
the batch limit is reached.

### Scheduled Backups

In **Settings → Notifications**, enable global delivery and test and enable a
Telegram channel. In **Settings → Data → Data Integrity**, turn on **Scheduled
Backups**, select that chat, choose a daily, weekly or monthly time and timezone,
and save. Months without the selected date use their last day. **Send Backup
Now** starts delivery in the background and leaves the next scheduled time
unchanged. You can leave the page while it runs. Check **View history** for the
result before sending another copy.

**The file is unencrypted.** Everyone in the chat can read your records and
attachments. Use a trusted private chat. Both manual JSON and Telegram gzip
exports contain the application’s system, content and metrics collections.
LifeOS omits stored credentials, notification keys and sharing tokens. Text
and attachments you supplied are retained verbatim, including any secrets
you put in them. Channel connections, backup schedules, execution history and
other collections are outside the export.

The same worker or host script described above checks for due backups once
a minute. After downtime it sends one current snapshot. Global delivery must
be on. If you change the chat or bot, review and save the destination again.
The card shows recent attempts, with metadata retained for 90 days. For an
unconfirmed upload, check the chat before resending.

Download the Telegram document and select it directly in **Restore System**.
Restore replaces the included collections. Existing local notification and TMDB
keys stay on the installation. On a new installation, reconnect integrations.
Scheduled delivery checks restore validation, 50,000 records per collection,
128 MiB of expanded JSON and Telegram’s 50 MB file limit. Your hosting provider
may impose a smaller request limit.

---

## 🗺️ Roadmap

- [ ] **Mobile App** — React Native companion for iOS/Android
- [ ] **AI Integration** — Smart suggestions,自动化, GPT-powered insights
- [ ] **Offline Mode** — PWA with local-first data sync
- [ ] **Multi-user Support** — Family/team sharing with role-based access
- [ ] **More Modules** — Budget planner, workout tracker, meal planner
- [ ] **Plugin System** — Third-party module marketplace

---

## 🤝 Contributing

Contributions welcome! Here's how to help:

1. **Fork** the repository
2. Create a feature branch: `git checkout -b feat/awesome-feature`
3. Make your changes and test: `pnpm lint && pnpm build`
4. Commit: `git commit -m 'feat: add awesome feature'`
5. Push: `git push origin feat/awesome-feature`
6. Open a **Pull Request**

See [CONTRIBUTING.md](./CONTRIBUTING.md) for detailed conventions.

---

## 📁 Project Structure

```
src/
├── app/
│   ├── page.tsx                    # Public portfolio
│   ├── admin/
│   │   ├── page.tsx                # Dashboard (Bento grid)
│   │   ├── settings/               # Theme/export/import
│   │   └── [module]/               # Dynamic module routes
│   └── api/
│       ├── auth/login/             # JWT auth
│       ├── content/                # Polymorphic CRUD
│       ├── system/                 # Global config
│       ├── metrics/                # Analytics
│       └── export/import/          # Backup/restore
├── lib/
│   ├── mongodb.ts                  # MongoDB singleton
│   ├── auth.ts                     # JWT helpers
│   ├── schemas.ts                  # Zod validation
│   ├── seed.ts                     # DB initializer
│   └── utils.ts                    # Utilities
├── modules/                        # 30 modules
│   ├── portfolio/, blog/, expenses/
│   ├── ideas/, compass/, habits/
│   └── ... (see full list below)
├── components/shell/               # Layout components
├── registry.ts                     # Module config
└── proxy.ts                        # Auth middleware
```

---

## 📜 License

MIT License — see [LICENSE](./LICENSE) for details.

---

_Built with ❤️ using Next.js, MongoDB & Tailwind_
