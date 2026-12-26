# Places

Places is an admin-only collection for saving spots to explore, recording visits, and keeping favourites. It uses the `place` discriminator in the shared content collection; the registry slug is `places`. There is no public view.

## Payload

[`PlaceSchema`](model.ts) validates the payload and supplies defaults for optional fields.

| Field                             | Contract                                                                                                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`, `category`                | Required non-empty name (up to 140 characters) and category: `restaurants`, `cafes`, `nature`, `culture`, `destinations`, `stays`, `shopping`, `activities`, or `other`.                 |
| `city`, `address`, `notes`        | Trimmed strings, defaulting to empty; limits are 100, 350, and 3,000 characters respectively.                                                                                            |
| `mapUrl`                          | Empty or an HTTP(S) URL with a domain, up to 2,048 characters.                                                                                                                           |
| `tags`                            | Up to 15 non-empty trimmed strings, each at most 40 characters; defaults to `[]`.                                                                                                        |
| `visits`                          | Up to 1,000 `{ date, note }` objects; date is an ISO date or empty, and note is a trimmed string up to 500 characters. Defaults to `[]`.                                                 |
| `rating`, `favourite`, `priority` | Rating is an integer from 0 to 5; booleans default to false. Rating defaults to 0. Only visited places can have a rating or be favourites; only places without visits can have priority. |

## Behavior

- The admin view groups places by category across To explore, Visited, and Favourites. It supports adding, editing and deleting places, logging visits, pinning places to explore, and rating or favouriting visited places.
- Search includes names, categories, addresses, tags, and visit notes. City and tag filters are case- and accent-insensitive. Map links use the saved URL or a Google Maps search for the name, address, and city.
- The dashboard widget fetches `/api/widgets/summary?module_type=place` and displays counts for places to explore, visited places, and favourites.
- The admin view reads `/api/content?module_type=place` and writes through `/api/content` or `/api/content/[id]`. Updates and deletes include the record's `version` in `If-Match` for concurrency control.

## Example

Create a private place through an authenticated admin session:

```sh
curl -X POST http://localhost:3091/api/content \
  -H 'Content-Type: application/json' \
  -d '{"module_type":"place","is_public":false,"payload":{"name":"Garden Café","category":"cafes","city":"Panaji"}}'
```

Supply the authenticated session cookie when running the example. See [info.md](info.md) for the in-app user guide.
