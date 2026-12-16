# Integration Register
An integration is not "available" until authorisation, scopes, sync, failure handling and tests work.

| Category | Candidate capability | Purpose | Status |
|---|---|---|---|
| Forms/webhooks | Lead capture | Enquiries and source | Planned |
| Email | Transactional email | Notifications/approved messages | Planned |
| Calendar | Calendar APIs | Appointments | Planned |
| Advertising | Meta/Google Ads | Spend and campaign results | Planned |
| Search | Search Console/analytics | Organic performance | Planned |
| Social | Supported platform APIs | Publishing/insights where approved | Planned |
| Payments | Payment provider | Payment links and verified status | Planned |
| Accounting | Accounting APIs | Invoice/reconciliation sync | Planned |
| Project tools | Optional APIs | Import/synchronise existing work | Later |

Every adapter documents provider/API version, scopes and review requirements, secret storage/revocation, read/write permissions, rate limits, webhook verification, sync cursor, retries, idempotency, data mapping/provenance, disconnect and deletion, sandbox availability.

Prefer official APIs and OAuth. Do not promise private-message access, ad actions, social publishing or analytics until permissions are approved and tests pass. Some channels may initially require user import/export.
