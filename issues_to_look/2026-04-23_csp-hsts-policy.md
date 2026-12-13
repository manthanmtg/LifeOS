# CSP and HSTS policy still need review

Carried over from `issues_to_look/2026-04-23_security-audit.md` after the
`POST /api/import` schema revalidation finding was resolved on 2026-12-13.

Files:

- `next.config.ts`
- `src/proxy.ts`

Baseline browser hardening headers were added in earlier security-enhancer
runs: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
`Permissions-Policy`, `Cross-Origin-Opener-Policy`,
`Cross-Origin-Resource-Policy`, and `X-Permitted-Cross-Domain-Policies`.

CSP and HSTS remain intentionally unset because both require deployment-aware
policy decisions (asset hosts, CDN/TLS termination, allowed script/style
sources).

Suggested follow-up:

- Add a reviewed CSP and HSTS policy in `next.config.ts` or middleware once the
  deployment topology is known.

Why this is blocked for autonomous runs:

- A wrong CSP breaks the app in production; HSTS depends on TLS termination
  details that are not visible in this repository.
