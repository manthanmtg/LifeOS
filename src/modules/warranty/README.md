# Warranty module

The Warranty module stores private `warranty_item` and `warranty_document` records in the shared `content` collection. A stable `warranty_key` associates files with an item, so documents do not depend on a MongoDB ID surviving a backup restore.

The admin UI lives at `/admin/warranty`. Its dashboard widget uses `/api/widgets/summary?module_type=warranty_item`; it never loads document bytes. Item and document mutations use the dedicated `/api/warranty` routes, keeping uploads, private access, and coverage validation out of generic content CRUD.

Uploaded files are base64-backed content records, capped at 5 MB each. List responses omit file bytes. Downloads use `private, no-store`, `nosniff`, and attachment headers. Only PDF, JPEG, PNG, GIF, and WebP are preview-eligible; other files remain download-only.

The overview counts each owned item once if it has at least one current, dated coverage period. Upcoming expiries lists individual current periods in expiry order, excluding muted reminders, archived plans and items no longer owned. Muting a reminder leaves coverage intact. A missing start or end date leaves the period unconfirmed.

The inventory searches all pages by product, model, serial number, seller, location, order number and coverage label. Opening an item loads its document list. Use Edit details to change ownership or coverage and Add service to record a repair or inspection.

## Payload and API

A `warranty_item` payload has a required `name`, a server-generated `warranty_key` and `revision`, and an `archived` flag. Optional product details include brand, model, serial number, seller, location, purchase date, price and support contacts. `category` defaults to `other`, `currency` to `INR`, and `ownership_status` to `owned`.

Each `coverages` entry has a UUID `id`, a label, a type, optional start and end dates, and reminder settings. Dates must be in order; reminder offsets are unique and default to 7 and 30 days. Each `service_history` entry has a UUID, date and description, with optional provider, cost and notes. Stored `linked_bills` contain a bill ID and name snapshot. Documents have their own `warranty_document` payload and may reference either a coverage or service entry.

With an authenticated admin session, create an item with the dedicated route:

```js
await fetch("/api/warranty", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    payload: { name: "Coffee maker", category: "appliance" },
  }),
});
```

The input uses `linked_bill_ids` to link existing bills; the stored record uses `linked_bills`. List items with `GET /api/warranty?page=1&page_size=25`. The route also accepts `archived`, `category`, `ownership`, and `search` filters.
