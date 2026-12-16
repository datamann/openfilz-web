# OpenFilz Web on Dokploy

This stack builds the frontend from this repository and connects it to an existing
OpenFilz API and Keycloak realm. It does not start backend services.

## Deploy from Git

1. Create a **Docker Compose** application in Dokploy and connect this Git repository.
   Select the branch to test (initially `feature/dokploy-compose`, or `develop` after merge).
2. Set the Compose path to `compose.dokploy.yaml`, relative to the repository root.
   Use **Docker Compose**, rather than Docker Stack: this configuration builds the image.
3. Copy the contents of [env.example](env.example) into Dokploy's **Environment** settings.
   Replace the example URLs with your existing public API and Keycloak URLs.
4. Deploy. The first build installs the locked npm dependencies and builds Angular;
   the build server needs outbound internet access to npm, the SheetJS CDN, Google
   Fonts, and the container registries.
5. In **Domains**, select service **web**, container port **8080**, path `/`, and
   enable HTTPS for your frontend domain. No host port needs publishing.

The required URL settings fail Compose validation if missing. Their names differ
from the repository's development `.env` so its localhost defaults cannot silently
configure a remote deployment. Dokploy injects the values at startup; changing
these settings requires redeployment, but does not require rebuilding Angular.
All these values are sent to the browser in `/ngx-env.js`: never put passwords,
client secrets, or API tokens in them.

## Existing backend and Keycloak

For a frontend at `https://files.example.com`:

- Allow `https://files.example.com` in the API's CORS origins, including authorization
  headers and the methods needed for uploads. REST and GraphQL URLs must be reachable
  from the user's browser, not Docker service names such as `http://api:8080`.
- Configure the Keycloak client as a **public OIDC client** with Standard Flow enabled
  and client authentication disabled. Set Valid Redirect URIs to
  `https://files.example.com/*`, Web Origins to `https://files.example.com`, and Valid
  Post Logout Redirect URIs to `https://files.example.com/*`.
- `KEYCLOAK_AUTHORITY` is the public realm URL, such as
  `https://auth.example.com/realms/openfilz`; it must agree with the issuer accepted
  by the API. Use trusted HTTPS certificates for all three services.
- Match `OPENFILZ_ROLE_TOKEN_LOOKUP` and `OPENFILZ_ROOT_GROUP` to the API's
  `OPENFILZ_SECURITY_ROLE_TOKEN_LOOKUP` and `OPENFILZ_SECURITY_ROOT_GROUP`.
  Enable versioning only when the backend has MinIO versioning enabled. Enable
  OnlyOffice only when the backend and document server are configured for it.

## Local smoke test

Run from the repository root:

```sh
cp deploy/dokploy/env.example deploy/dokploy/.env
# Edit deploy/dokploy/.env to use your existing services.
docker compose --env-file deploy/dokploy/.env -f compose.dokploy.yaml config --quiet
docker compose --env-file deploy/dokploy/.env -f compose.dokploy.yaml build
# Publish a loopback port for this temporary local test (Dokploy uses Domains instead).
docker compose --env-file deploy/dokploy/.env -f compose.dokploy.yaml run --rm --service-ports -p 127.0.0.1:8088:8080 web
```

Open `http://localhost:8088`. Allow that origin and redirect URI in the existing
API/Keycloak configuration when testing locally. Stop the foreground container
with Ctrl+C. For a deployed container, check `/ngx-env.js` for the public settings
and open a nested application URL to verify SPA routing. The container health
check covers static serving; verify sign-in, listing, and upload against your
existing backend after deployment.

The existing release `Dockerfile` remains available for CI builds with prebuilt
`dist/` output. `Dockerfile.dokploy` performs its own build and runs Nginx as a
non-root user. Its Dockerfile-specific ignore file excludes local environment
files and build output without affecting the release build.

Dokploy references: [Compose](https://docs.dokploy.com/docs/core/docker-compose),
[domains](https://docs.dokploy.com/docs/core/docker-compose/domains).
