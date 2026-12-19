# Protokollflyt archive GUI on Dokploy

Create a NEW Compose app from this repository, using `./compose.protocolflow.yaml`.
Set only `ARCHIVE_NETWORK=protocolflow-archive`, identical to the PF backend and
archive API deployment. The external Docker network must already exist on the same
server. Do not add a public Domain to this app; PF's `archive-gateway` serves it
as `openfile-archive-web` over the dedicated archive network.

The Compose enables archive mode and disables the classic browser OIDC client.
The backend for frontend owns OAuth tokens; no Keycloak authority, API URL or client
secret is needed here. `Dockerfile.dokploy` defines `NG_APP_ARCHIVE_ENABLED` during
compilation so it remains selectable at runtime. The existing `compose.dokploy.yaml`
classic Keycloak deployment remains separate and retains its default behavior.

The complete instructions for the matching PF/core deployment are in
[Protokollflyt's existing-install runbook](https://github.com/datamann/protocolflow/blob/development/deploy/dokploy-openfile/README.md).
