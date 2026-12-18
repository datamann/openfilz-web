# Protokollflyt archive GUI

Set `NG_APP_ARCHIVE_ENABLED=true` only in the dedicated integration web deployment.
The default remains `false`; the classic OpenFile/Keycloak admin/test deployment
keeps its original bootstrap and must use separate data.

Archive mode bootstraps an independent shell inside the same OpenFile web build.
It calls only the same-origin confidential BFF, without browser OAuth tokens,
client secrets, classic settings calls or global GraphQL APIs. Route
`/api/openfile/**`, `/oauth2/authorization/openfile` and
`/login/oauth2/code/openfile` to the Protokollflyt BFF backend; other paths serve
this web application. See the backend's `docs/integrations/openfile-bff.md`.

Party users open the archive from Protokollflyt's launch button in a new tab with
`noopener`. Direct visits without a BFF session display instructions to reopen
from Protokollflyt. The selected party and account remain visible. A context UUID
is retained in per-tab session storage; a mismatch or revoked session clears the
visible documents and requires reopening. No OAuth token is stored in browser
storage or appended to a document URL.

The GUI lists permitted files, downloads attachments, searches names/content with
plain-text excerpts and supports meeting-bound uploads for authorized secretaries.
Approved protocol/signed-copy ingestion is a separate Protokollflyt operation.
Search follows asynchronous content extraction; a successful upload explains that
indexing may take time. Unsupported classic functions (global dashboards,
suggestions, sharing, editing, workflows and public links) are absent from this
mode. The backend remains responsible for every authorization decision.

Current limits: listing fetches the authorized catalog before paging locally;
search pages on the server. Downloads use a browser Blob. Set appropriate file
quotas for the pilot; large-file streaming downloads and catalog pagination can
be introduced without exposing legacy endpoints.

Validation: both bootstraps compile in the production build; seven Vitest tests
cover per-tab context/CSRF, no browser tokens, stale-context invalidation, restricted
API paths, logout, reader upload visibility and safe text excerpts. Full live
cross-service browser verification belongs to the isolated integration deployment.
