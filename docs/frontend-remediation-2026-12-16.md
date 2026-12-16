# Oppfølging av frontendgjennomgangen

Dato: 16. desember 2026. Repository: `datamann/openfilz-web`.

Utviklingsbranch: [develop](https://github.com/datamann/openfilz-web/tree/develop). Rapporten er bevart i `docs/frontend-review-2026-12-15.md`.

Hvert nummererte funn har en egen GitHub-sak og featurebranch. PR-ene er åpne for manuell gjennomgang; ingen er merget, og auto-merge er ikke aktivert.

| Funn | Issue | PR | Branch |
| --- | --- | --- | --- |
| F01 | [#1](https://github.com/datamann/openfilz-web/issues/1) | [#18](https://github.com/datamann/openfilz-web/pull/18) | `feature/f01-isolate-html-preview` |
| F02 | [#2](https://github.com/datamann/openfilz-web/issues/2) | [#19](https://github.com/datamann/openfilz-web/pull/19) | `feature/f02-sanitize-document-previews` |
| F03 | [#3](https://github.com/datamann/openfilz-web/issues/3) | [#21](https://github.com/datamann/openfilz-web/pull/21) | `feature/f03-scope-metadata-responses` |
| F04 | [#4](https://github.com/datamann/openfilz-web/issues/4) | [#20](https://github.com/datamann/openfilz-web/pull/20) | `feature/f04-save-empty-text` |
| F05 | [#5](https://github.com/datamann/openfilz-web/issues/5) | [#26](https://github.com/datamann/openfilz-web/pull/26) | `feature/f05-scope-folder-responses` |
| F06 | [#6](https://github.com/datamann/openfilz-web/issues/6) | [#22](https://github.com/datamann/openfilz-web/pull/22) | `feature/f06-fix-favorites-pagination` |
| F07 | [#7](https://github.com/datamann/openfilz-web/issues/7) | [#23](https://github.com/datamann/openfilz-web/pull/23) | `feature/f07-dispose-listing-subscriptions` |
| F08 | [#8](https://github.com/datamann/openfilz-web/issues/8) | [#29](https://github.com/datamann/openfilz-web/pull/29) | `feature/f08-paginate-recycle-bin` |
| F09 | [#9](https://github.com/datamann/openfilz-web/issues/9) | [#24](https://github.com/datamann/openfilz-web/pull/24) | `feature/f09-recover-search-suggestions` |
| F10 | [#10](https://github.com/datamann/openfilz-web/issues/10) | [#27](https://github.com/datamann/openfilz-web/pull/27) | `feature/f10-isolate-chat-streams` |
| F11 | [#11](https://github.com/datamann/openfilz-web/issues/11) | [#25](https://github.com/datamann/openfilz-web/pull/25) | `feature/f11-retain-recoverable-uploads` |
| F12 | [#12](https://github.com/datamann/openfilz-web/issues/12) | [#28](https://github.com/datamann/openfilz-web/pull/28) | `feature/f12-persist-upload-options` |
| F13 | [#13](https://github.com/datamann/openfilz-web/issues/13) | [#30](https://github.com/datamann/openfilz-web/pull/30) | `feature/f13-preserve-workflow-keys` |
| F14 | [#14](https://github.com/datamann/openfilz-web/issues/14) | [#31](https://github.com/datamann/openfilz-web/pull/31) | `feature/f14-guard-workflow-changes` |
| F15 | [#15](https://github.com/datamann/openfilz-web/issues/15) | [#32](https://github.com/datamann/openfilz-web/pull/32) | `feature/f15-restore-excluded-tests` |
| F16 | [#16](https://github.com/datamann/openfilz-web/issues/16) | [#33](https://github.com/datamann/openfilz-web/pull/33) | `feature/f16-lock-ci-dependencies` |
| F17 | [#17](https://github.com/datamann/openfilz-web/issues/17) | [#34](https://github.com/datamann/openfilz-web/pull/34) | `feature/f17-update-vulnerable-dependencies` |

## Rekkefølge for avhengige PR-er

- Merge PR #29 (F08) før PR #23 (F07). #23 har F08-featurebranchen som base fordi begge endrer papirkurvens lasting. Retarget #23 til `develop` etter at #29 er merget. Begge adferdene er beholdt og testet sammen.
- Merge PR #33 (F16) før PR #34 (F17). #34 har lockfilbranchen som base; retarget til `develop` etter #33.
- Øvrige PR-er er uavhengige og målretter `develop`. Start gjerne med P1-fiksene #18, #19 og #21.

## Verifikasjon

- Alle publiserte featurebrancher er testet med hele sin aktive testsuite og produksjonsbygg før push.
- F15 gjeninnfører de to utelatte testfilene: 200 tester passerer på denne branchen.
- En kombinert, midlertidig kildekodesnapshot av F01–F17 passerer **277 tester i 36 testfiler**, inkludert alle nye regresjoner og gjeninnførte tester. Streng Angular AOT-/type-/malkompilering (`ngc --noEmit`) passerer også. Snapshoten er ikke en merge eller commit i utviklingsbranchen.
- F16 og F17 er kontrollert med `npm ci` i tomme midlertidige mapper, uten lokale lenkereferanser. F17 installeres med peer-kontroll aktivert og passerer `npm ls --depth=0`.
- F17s `npm audit` rapporterer **0 varsler** i alle alvorlighetsgrader. Npm-kontrollen dekker ikke vendoret kode; avgrensningen for Monacos innebygde sanitizer er dokumentert i PR #34.
- PR #34 oppgraderer Angular 21 → 22 og TypeScript → 6 med tilhørende pakker. Offisielle Angular-migreringer bevarer tidligere endringsdeteksjon og XHR/opplastingsfremdrift. Denne PR-en har derfor et større migreringsomfang enn de andre.
- Backend, Keycloak, OnlyOffice-server, ekte signeringsleverandører og full manuell nettleser-/mobiltesting inngår ikke i denne verifikasjonen.

## Arbeidskopi

Den opprinnelige arbeidskopien står på `develop`. Din lokale `.gitignore`-endring er bevart uten å bli tatt med i våre commits. Featurearbeidet ligger i isolerte worktrees under `/private/tmp/openfilz-fixes/` og er publisert til GitHub.
