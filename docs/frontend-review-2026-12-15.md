# Gjennomgang av OpenFilz Web

Dato: 15. desember 2026. Omfang: hele frontend-repoet i lokal arbeidskopi, ikke bare siste diff.

Dette er en kodegjennomgang, ikke en endring av applikasjonen. Eksisterende lokal endring i `.gitignore` er beholdt. Backend, Keycloak, OnlyOffice-server og kjørende Kubernetes-miljø inngår ikke i verifikasjonen.

## Vurdering

Rapporten inneholder 17 prioriterte funn: tre P1 og 14 P2. De tre funnene med høy prioritet gjelder kjøring av dokumentinnhold i applikasjonens origin og risiko for å redigere metadata på feil dokument. Disse bør rettes før neste produksjonssetting. Øvrige funn gjelder konkrete funksjonsfeil, levetid på abonnementer og mangler i test- og leveranseoppsettet.

| Lag | P1 | P2 |
| --- | ---: | ---: |
| Dokumentvisning og metadata | 3 | 1 |
| Utforsker, favoritter og papirkurv | 0 | 4 |
| Søk og AI-chat | 0 | 2 |
| Opplasting | 0 | 2 |
| Arbeidsflyter | 0 | 2 |
| Tester, avhengigheter og leveranse | 0 | 3 |

Prioritet: **P1** = høy, bør stoppe produksjonssetting til retting eller dokumentert risikovurdering. **P2** = normal, bør inn i prioritert feilretting. Funnene er gruppert etter lag; referansene er relative til repoets rot. `scope` angir struktur, mønstre, kobling eller grensesnitt; andre kategorier kommer fra den supplerende funksjons-, Angular- og sikkerhetsgjennomgangen.

## Dokumentvisning og metadata

### F01 · P1 · Sikkerhet · HTML-forhåndsvisning kan kjøre kode med tilgang til foreldresiden

**Sted:** `src/app/dialogs/file-viewer-dialog/file-viewer-dialog.component.html:203` og `.ts:945`.

Opplastet HTML sendes uendret gjennom `bypassSecurityTrustHtml` til `iframe.srcdoc`. Rammen har både `allow-scripts` og `allow-same-origin`. Dokumentets skript kan dermed få tilgang til foreldresidens DOM og nettleserlagring i applikasjonens origin. En sandbox med denne kombinasjonen gir ikke den nødvendige isolasjonen.

**Reproduksjon:** Åpne en HTML-fil som inneholder et skript som setter en ufarlig testmarkør på `parent.document.documentElement`, og slå på forhåndsvisning. Koden har en direkte vei til foreldresiden. Dette er fastslått ved kodeinspeksjon og dokumenterte nettleserregler; en komplett angrepskjede er ikke kjørt mot et produksjonsmiljø.

**Tiltak:** Bruk en sandbox uten tillatelser dersom skript ikke er nødvendige. Dersom skript er nødvendige, bruk en isolert origin og behold en ugjennomsiktig origin i rammen. Ikke kombiner skripttillatelse med samme origin for brukerinnhold. [MDNs beskrivelse av iframe-sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox) forklarer problemet.

### F02 · P1 · Sikkerhet · Markdown- og Office-visning omgår HTML-rensing

**Sted:** `src/app/dialogs/file-viewer-dialog/file-viewer-dialog.component.ts:782`, `:799`, `:802` og `:959`; bindinger i `.html:210` og `:217`.

Markdown sendes fra `marked.parse` til `bypassSecurityTrustHtml` og deretter til hovedsidens `innerHTML`. Hendelsesattributter i rå HTML kan dermed overleve. DOCX-resultatet fra Mammoth behandles på samme måte. XLSX-visningen setter i tillegg arknavn direkte inn i `<h3>` før hele strengen merkes som betrodd. Dette er separate innholdsbaner til samme tillitsfeil.

**Reproduksjon:** En Markdown-fil med `<img src="x" onerror="document.documentElement.dataset.reviewProbe='1'">` gir aktiv HTML i forhåndsvisningen. For XLSX kan et arknavn med HTML brukes til å kontrollere markup i overskriften. DOCX med en `javascript:`-lenke krever et klikk for den aktuelle lenkebaserte angrepsbanen.

**Tiltak:** Rens det ferdig genererte HTML-resultatet, og escape arknavn som tekst. Gjenbruk en gjennomgått rendrer på tvers av AI-chat og dokumentvisning. AI-chatten renser allerede HTML før den betros (`ai-message.component.ts:260`), mens dokumentvisningen mangler tilsvarende kontroll. [Mammoth dokumenterer uttrykkelig at konverteringen ikke renser innholdet](https://github.com/mwilliamson/mammoth.js#security).

### F03 · P1 · Korrekthet · Et sent metadatasvar kan vises og redigeres som feil dokument

**Sted:** `src/app/components/metadata-panel/metadata-panel.component.ts:267`, `:299` og `:305`.

Når panelet bytter fra dokument A til B, startes en ny forespørsel uten å avbryte A eller kontrollere hvilken forespørsel som svarer. Hvis B svarer først og A sist, blir `documentInfo` og metadatafeltene fra A vist mens `documentId` fortsatt er B. Lagre- og slettemetodene bruker det nåværende `documentId`, slik at en bruker kan gjøre endringer i B basert på innhold fra A. Å nullstille paneltilstanden forhindrer ikke et sent svar.

**Reproduksjon:** Forsink GET for A, velg B, la B svare og deretter A. Kontroller at panelets felt tilhører A og at neste PATCH/DELETE adresserer B.

**Tiltak:** La dokument-ID drive en `switchMap`-strøm, eller bruk et forespørselsnummer og ignorer gamle svar. Bruk samme dokumentidentitet for lasting, audit/versjoner og alle asynkrone redigeringscallbacks. `commitEdit` har allerede en delvis identitetskontroll, men lesingen, `commitAdd` og `deleteEntry` trenger tilsvarende vern.

### F04 · P2 · Korrekthet · Tom tekst kan ikke lagres, og lukkeknappen kan bli virkningsløs

**Sted:** `src/app/dialogs/file-viewer-dialog/file-viewer-dialog.component.ts:859` og `:882`.

`saveDocument` returnerer når `textContent` er en tom streng. Å slette alt innholdet i en eksisterende tekstfil er en gyldig redigering, men utløser ingen PUT. Ved lukking oppdager `onClose` at filen er endret og kaller `saveDocument(true)`, som returnerer uten å lagre eller lukke. Dialogen har dessuten `disableClose = true`.

**Tiltak:** Skill mellom fraværende innhold (`undefined`/`null`) og `''`. Test både lagring av en tom fil og lukking etter at alt er slettet.

## Filutforsker, favoritter og papirkurv

### F05 · P2 · Korrekthet · Gamle mappeforespørsler kan overskrive den aktive mappen

**Sted:** `src/app/components/file-explorer/file-explorer.component.ts:775`, `:795` og `:808`.

`loadFolder` oppdaterer `currentFolder` med én gang, men abonnementets svar fyller listen uten avbrytelse eller identitetskontroll. Ved rask navigasjon A → B kan A svare sist og fylle B-visningen med As elementer. `loadItems` har samme problem ved raske side- og sorteringsendringer. Dette gir en liste som ikke samsvarer med URL, brødsmuler og opplastingsmål.

**Tiltak:** Bruk en samlet strøm av mappe, filter, sortering og side med `switchMap`, eller konsekvent sekvenskontroll. Søkekomponenten har allerede `requestSeq` for tilsvarende situasjon.

### F06 · P2 · Korrekthet · Favorittsiden kommer ikke videre enn side to

**Sted:** `src/app/pages/favorites/favorites.component.ts:78–82`; navigasjon i `src/app/components/base/file-operations.component.ts:1034–1049`.

Forespørselen bruker `pageIndex + 1`, men hvert vellykket svar setter `pageIndex = 0`. Etter at «Neste» har hentet side to, tror navigasjonen at side én vises. Neste klikk henter side to igjen, og «Forrige» kan ikke gå tilbake fordi indeksen er null.

**Tiltak:** Behold indeksen etter normal lasting. Nullstill bare når søke-/filterkriterier eller sidestørrelse endres, før den nye forespørselen sendes.

### F07 · P2 · scope / mønsterkonsistens · Ødelagte komponenter beholder aktive abonnementer

**Sted:** `src/app/components/base/file-operations.component.ts:116` og `:136`, `src/app/components/file-explorer/file-explorer.component.ts:538`, `src/app/pages/favorites/favorites.component.ts:60`, `src/app/pages/recycle-bin/recycle-bin.component.ts:107`.

Flere rutekomponenter abonnerer på singleton-tjenestenes preferences-, breadcrumb- og filterstrømmer uten opprydding. `FileExplorerComponent.ngOnDestroy` rydder noen abonnementer, men ikke brødsmulene eller baseklassens abonnementer. Etter gjentatt navigasjon kan gamle komponenter fortsatt laste data, endre felles brødsmuler og i utforskerens tilfelle oppdatere URL. Apollo `watchQuery().valueChanges` brukes også til enkeltstående listelastinger uten at abonnementene avsluttes.

**Tiltak:** Bruk eksisterende `DestroyRef` og `takeUntilDestroyed` på langlivede strømmer, også i baseklassen. Bruk `apollo.query` eller `take(1)` når kontrakten er ett resultat. Unngå at komponentens og baseklassens livssyklus må rydde uavhengige, skjulte abonnementer.

### F08 · P2 · Korrekthet / grensesnitt · Papirkurvmapper viser maksimalt 100 elementer

**Sted:** `src/app/pages/recycle-bin/recycle-bin.component.ts:184`, `:225` og `:230`.

Mappeinnholdet hentes alltid med side 1 og størrelse 100, selv om API-et også returnerer samlet antall. «Neste» og «Forrige» er tomme metoder. Element 101 og videre kan derfor ikke nås i mappevisningen. Kommentaren om at papirkurven ikke har serverpaginering stemmer ikke med denne eksisterende API-bruken.

**Tiltak:** Koble sidekontrollene til `listDeletedFolderAndCount` med faktisk side og størrelse. Skill mellom rotens REST-liste og mappenes paginerte GraphQL-kontrakt.

## Søk og AI-chat

### F09 · P2 · Korrekthet · Én feil i søkeforslag stopper senere forslag

**Sted:** `src/app/components/header/header.component.ts:84–92`.

HTTP-strømmen fra `getSuggestions` ligger i `switchMap` uten `catchError`. En nettverksfeil eller en 5xx-feil terminerer hele abonnementet på `searchSubject`. Senere tastetrykk oppretter dermed ingen nye forespørsler før headeren opprettes på nytt, normalt ved sidelasting.

**Tiltak:** Håndter feilen inne i `switchMap` og returner en tom forslagsliste eller egen feiltilstand, slik at inndatastrømmen lever videre.

### F10 · P2 · Korrekthet · En gammel AI-strøm kan skrive i en ny samtale

**Sted:** `src/app/services/ai-chat.service.ts:93`, `:101`, `:130`, `:244` og `:252`.

`startNewConversation` og `openConversation` bytter gjeldende meldinger uten å sikre at den gamle strømmen er avsluttet. `handleStreamEvent` skriver til siste assistentmelding i den globalt gjeldende listen, ikke meldingen eller samtalen som startet strømmen. Et sent `MESSAGE`/`DONE` kan dermed endre en annen samtale eller sette feil samtale-ID. Ved avbrudd og rask omstart kan den gamle kallstakkens `finally` dessuten sette `isStreaming=false` og nullstille den nye strømmenes `abortController`.

**Tiltak:** Gi hver strøm en identitet og egne meldingsreferanser. Ignorer hendelser og opprydding som ikke tilhører den aktive strømmen. Avbryt eller avslutt aktiv strøm før samtalebytte, og test bytte mens nettverket leverer data.

## Opplasting og gjenopptakelse

### F11 · P2 · Korrekthet · Midlertidig feil sletter gjenopptakbar opplasting lokalt

**Sted:** `src/app/services/resumable-upload.service.ts:680–697`.

Ved oppstart undersøkes lagrede TUS-opplastinger med HEAD. Alle feil, også offline, 401, 403 og 5xx, fører til `removeUpload`, som også sletter den lagrede opplastingsinformasjonen. En midlertidig nettverksfeil blir dermed behandlet som at opplastingen er borte fra serveren. Brukeren mister den eksplisitte gjenopptakelsesmuligheten i panelet selv om serveren fortsatt har dataene.

**Tiltak:** Fjern bare når serveren bekrefter at opplastingen er borte, typisk 404/410. Behold tilstanden og tilby nytt forsøk ved nettverks- og autentiseringsfeil.

### F12 · P2 · scope / grensesnittstabilitet · Gjenopptatt TUS-opplasting mister opprinnelige valg

**Sted:** `src/app/services/resumable-upload.service.ts:301–306`, `:459–465` og `:587–597`.

Den vanlige fullføringen sender `allowDuplicateFileNames` og `autoFile` til finalize-endepunktet. Persistensen lagrer ingen av disse verdiene. Ved gjenopptakelse hardkodes `allowDuplicateFileNames=false`, og `autoFile` mangler. En opplasting startet med tillatte duplikater kan dermed feile ved finalize etter omlasting. Et eksplisitt smartarkiveringsvalg kan bli erstattet av backendens standardvalg og plassere dokumentet annerledes enn valgt.

**Tiltak:** Definer én typet, versjonert tilstandskontrakt for både aktiv og lagret opplasting. Bevar finalize-valgene gjennom persistens og gjenopptakelse.

## Arbeidsflyter

### F13 · P2 · Korrekthet · Endret statusnavn kan bryte overgangene i en ny arbeidsflyt

**Sted:** `src/app/pages/workflows/designer/workflow-editor.component.ts:128–131` og `:217–219`.

Nye maler får statuser med `keyLocked=false`. Når en status får nytt visningsnavn, regenereres `s.key`, men andre statusers `transitions[].to` peker fremdeles på gammel nøkkel. En ellers gyldig mal blir dermed ugyldig bare ved å endre navn, og lagring blokkeres av valideringen.

**Tiltak:** Hold interne nøkler stabile når visningsnavnet endres, eller oppdater alle referanser atomisk. Samme prinsipp gjelder koblinger mellom overgangsnøkler og `review.approveTransition`.

### F14 · P2 · Korrekthet · Ulagrede arbeidsflytendringer forsvinner ved navigasjon

**Sted:** `src/app/pages/workflows/designer/workflow-editor.component.ts:107`, `:387` og `:450`; `src/app/app.routes.ts:31`.

Editoren setter og viser `dirty`, men ruten har ingen `canDeactivate`, `back()` navigerer direkte, og det finnes ingen vern ved nettleserlukking. Et klikk på tilbake eller en annen meny kaster hele den ulagrede arbeidsflyten uten spørsmål. Det finnes allerede en dialog for ulagrede endringer i andre deler av prosjektet.

**Tiltak:** Koble dirty-tilstanden til `canDeactivate` og et passende `beforeunload`-vern. Bruk samme lagre/forkast/avbryt-mønster som metadataredigering.

## Tester og leveranse

### F15 · P2 · scope / teknisk gjeld · Grønn testkommando utelater kjente feilende testfiler

**Sted:** `vitest.config.mjs:23–30`.

Konfigurasjonen utelater `ai-maintenance.service.spec.ts` og `signatures.component.spec.ts` fordi de ikke passerer. Testfeilene er dermed ikke synlige i `npm test` eller PR-jobben. Det gjelder blant annet signaturadministrasjon og AI-vedlikehold, ikke bare foreldreløse testfiler.

**Tiltak:** Rett Jasmine/Vitest-blandingen og manglende OIDC-provider, og ta filene inn igjen. Midlertidig karantene bør være synlig i testresultatet med en konkret oppfølgingssak. Legg til regresjonstester for feilbanene og de samtidige forespørslene beskrevet over; enhetstestene alene dekker ikke integrasjonen med ekte backend og identitetsleverandør.

### F16 · P2 · scope / avhengigheter · Testet og publisert avhengighetstre er ikke låst

**Sted:** `.github/workflows/pr-checks.yml:66–69`, `.github/workflows/build-ui.yml:111–112`, `package.json:12` og `.gitignore:12–13`.

Repoet har ingen innsjekket lockfil, og PR-kontroll og release kjører hver sin `npm install` mot versjonsintervaller. Release trenger derfor ikke å bygge det samme treet som PR-kontrollen testet. `.npmrc` slår i tillegg av peer dependency-kontrollen med `legacy-peer-deps=true`, noe som skjuler kompatibilitetskonflikter fra normal installasjon.

**Tiltak:** Sjekk inn én lockfil, bruk `npm ci` i begge arbeidsflytene og dokumenter eventuelle nødvendige peer-unntak. Ha kontrollerte avhengighetsoppdateringer som passerer både tester og produksjonsbygg.

### F17 · P2 · Sikkerhet / avhengigheter · Faste overrides beholder varslede sårbare versjoner

**Sted:** `package.json:34`, `:43–47` og `:59`.

`npm audit` rapporterte 22 berørte pakker i et midlertidig, låst tre fra dette manifestet: 2 med kritisk, 3 med høy og 17 med moderat alvorlighetsgrad. Dette er pakkevurderinger med arvede varsler, ikke 22 uavhengige, bekreftede angrep mot applikasjonen. De sentrale versjonene i audit-treet er kontrollert mot de faktisk installerte pakkene.

- `dompurify@3.3.3` og `undici@7.24.4` er låst av overrides og får dermed ikke nyere rettinger gjennom normal installasjon. DOMPurify ligger under Monaco, mens Undici ligger under Angulars byggeverktøy. [Et av DOMPurify-varslene omfatter versjon 3.3.3](https://github.com/advisories/GHSA-39q2-94rc-95cp), men krever en bestemt konfigurasjon; den angrepsbanen er ikke påvist her.
- `vitest@3.2.7` trekker inn `tinypool@1.1.1`. Den kritiske alvorlighetsgraden gjelder blant annet [prototype pollution-gadgets i Tinypool](https://github.com/advisories/GHSA-85c8-ppgw-ccpr). Dette er utviklings-/testverktøy og dokumenterer ikke en kritisk nettlesersårbarhet i den publiserte UI-en. [Vitests eget mocker-varsel](https://github.com/advisories/GHSA-82fw-gwwq-j7x9) gjelder også det installerte versjonsintervallet.
- `tar@7.5.24` er en transitiv avhengighet i installasjons-/byggeverktøyene.
- Monaco inneholder dessuten en innbakt DOMPurify-kopi merket 3.2.7 i `node_modules/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js:1`. En override av npm-pakken oppdaterer ikke denne kopien; Monaco må vurderes og oppdateres som en helhet.

**Tiltak:** Oppdater og begrunn overrides, oppgrader verktøyene til kompatible rettede versjoner, og kontroller også innebygde tredjepartsbiblioteker. Kjør audit, tester og produksjonsbygg på samme låste tre. Kontroller konkret rekkevidde for hvert varsel før det vurderes som en produksjonsutnyttelse. `npm ls` viser også at Angular build 21.2.33 forventer Vitest `^4.0.8`, mens prosjektet installerer 3.2.7; dette er et konkret peer-avvik som dagens `legacy-peer-deps` skjuler.

## Struktur, ytelse og tilgjengelighet

Modulgrensene er forholdsvis lette å finne: API-tjenester, modeller, utils, gjenbrukbare komponenter, dialoger og sider har egne kataloger. Dedikerte tjenester for signering, arbeidsflyter og dokumentversjoner gir tydelige funksjonsgrenser. Problemene er størst i koblingen mellom felles tilstand og store visningskomponenter.

- **Modulgrenser / scope:** `file-explorer.component.ts:1` er 2308 linjer og inneholder navigasjon, opplasting, duplikathåndtering, filoperasjoner og tastatursnarveier. Baseklassen `file-operations.component.ts:35` er 1070 linjer og er samtidig inngang til AI, PDF-verktøy, signaturer og arbeidsflyter. Skill ut opplastingsorkestrering og navigasjonstilstand før videre funksjonsvekst; F05/F07/F12 viser konkrete feil ved dagens ansvarsfordeling.
- **Mønsterkonsistens / scope:** Søk bruker sekvenskontroll, flere nyere sider bruker `takeUntilDestroyed`, mens utforsker/favoritter/baseklasse følger andre mønstre. Gjør håndtering av siste forespørsel og komponentlevetid lik på tvers av visningene, jf. F03/F05/F07.
- **Krysskobling / scope:** `file-operations.component.ts:74–88` injiserer mange funksjonstjenester i alle avledede visninger. Preferanse- og hendelsesstrømmer gjør at rutekomponenter kan påvirke hverandre etter navigasjon, jf. F07. Bruk eksplisitte funksjonskontrakter og livssyklusstyrte abonnementer.
- **Teknisk gjeld / scope:** F15/F16 gjør verifikasjonen svakere enn en grønn pipeline antyder. `Readme.md:157` viser også en lintkommando som ikke har tilsvarende prosjektoppsett eller script i `package.json`; oppdater utviklerdokumentasjonen.
- **Grensesnittstabilitet / scope:** F08/F12 viser avvik mellom UI, API og lagret klienttilstand. GraphQL-resultater er ofte `any` (`document-api.service.ts:377`), slik at endrede backendfelt ikke blir fanget av streng TypeScript-konfigurasjon. Genererte GraphQL-typer og typede lagringsmodeller vil redusere denne risikoen.
- **Innlasting:** `app.routes.ts:2–8` importerer seks hovedsider statisk. Utforsker og favoritter importerer dokumentviseren, som igjen importerer PDF.js, Mammoth, XLSX, Marked og teksteditor. Selv den offentlige signeringsruten laster derfor først applikasjonens felles startgraf. Produksjonsbygget måler **4,72 MB initialt, estimert overføring 1,05 MB**; hovedfilen alene er 2,19 MB. Vurder lazy loading av sidene, dokumentviseren og formatspesifikke rendrere, og innfør et initialt byggbudsjett i `angular.json`. Dette er målt pakkestørrelse, ikke målt brukeropplevd ventetid.
- **Tastatur:** `file-grid.component.ts:80`, `:328` og `:341` bruker fast fem kolonner for opp/ned, mens CSS bruker responsiv `auto-fill` (`file-grid.component.css:11`). På en visning med to kolonner hopper fokus fem elementer. Beregn faktisk rad-/kolonneplassering og test desktop, mobilbredde og RTL. Dette er en konkret tilgjengelighetsfeil med normal prioritet.
- **Semantikk:** `file-grid.component.html:4` har `gridcell` direkte under `grid`, uten `row`. HTML-rammen i F01 mangler også en tilgjengelig tittel. En automatisk axe-kjøring og manuell skjermlesertest bør inngå før prosjektets dokumenterte WCAG AA-påstand behandles som verifisert.

## Positive observasjoner

- `tsconfig.json` aktiverer streng TypeScript og `strictTemplates`.
- Alle åtte språkfiler har 1757 nøkler og samme nøkkelsett. Dette bekrefter nøkkelparitet, ikke oversettelseskvalitet. Tre statiske referanser mangler: `fileList.dragToMove`, `dashboard.loadingRecentError` og `fileViewer.downloadStarted`.
- Offentlig signering har egen rute og shell og bruker tokenbaserte endepunkter.
- Nyere komponenter viser etablerte løsninger som kan gjenbrukes: identitetskontroll i søk, rensing i AI-chat og `takeUntilDestroyed` i innstillinger.
- Feature-flagg fra `/settings` brukes på tvers av menyer og funksjoner. Backendens autorisasjon må fortsatt være sikkerhetsgrensen; frontendguards verifiserer ikke dette alene.
- Runtime-konfigurasjon og språkfiler har egne regler mot caching i nginx.

## Verifikasjon

| Kontroll | Resultat |
| --- | --- |
| `npm test` | **185 tester passerer i 19 testfiler**. De to eksplisitt utelatte filene inngår ikke. |
| De to utelatte filene, aktivert gjennom midlertidig konfigurasjon | **15 tester feiler i 2 filer**. Første årsaker er `jasmine is not defined` og manglende `StsConfigLoader` gjennom OIDC. Flere senere feil er følgefeil fra testoppsettet. |
| `NG_BUILD_MAX_WORKERS=2 npm run build openfilz-ui -- --configuration production` | **Passerer**. 4,72 MB initialt, estimert overføring 1,05 MB. CommonJS-advarsler for `file-saver`, `mammoth` og `url-parse`. |
| Kontrollerte prøver av eksisterende kildemetoder | **10 bekreftelser**, se under. |
| `npm audit --json`, med lockfil kun i midlertidig mappe | **22 berørte pakker: 2 kritiske, 3 høye, 17 moderate**. Se F17 for rekkevidde og begrensninger. |
| Språkfiler | Alle åtte har samme 1757 nøkler. Tre manglende statiske referanser er nevnt over. |

De kontrollerte prøvene hentet eksisterende metoder fra kildekoden og kjørte dem med styrte svar og minimal tilstand. F03/F04/F05/F06/F11/F12/F13 ble bekreftet ved å kontrollere henholdsvis dokumentidentitet, manglende lagring/lukking, mappeidentitet, forespurte sider, sletting ved nettverksfeil, persisterte felter og overgangsmål. F09 ble bekreftet med faktisk RxJS: en feil i første forespørsel stoppet neste søkeforespørsel. F10 ble bekreftet ved at en gammel strømhendelse endret en ny samtale og satte gammel samtale-ID. F02 ble bekreftet med faktisk Marked og Angular `DomSanitizer`: den betrodde Markdown-utdataen beholdt `onerror` etter sanitiseringsleddet. Dette er metode-/bibliotekprøver, ikke komplette nettleser- eller backendtester.

Miljø: Node 22.23.1, npm 12.0.0, installert Vitest 3.2.7 og Angular build 21.2.33. CI bruker Node 24, så lokal verifikasjon erstatter ikke kjøring i CI-miljøet. Installasjonsskript var deaktivert, og manifestet og prosjektets lockfilstatus ble ikke endret. Installasjon og audit trengte nettverkstilgang utenfor sandboxen. To byggforsøk i sandboxen avbrøt Node med exit 134 uten kompileringsdiagnostikk; det endelige bygget uten denne begrensningen passerte.

Omfangskartleggingen fant 377 filer under `src`, hvorav 204 TypeScript-filer og 21 testfiler. Dette er en gjennomgang av alle hovedlag med fordypning i sentrale flyter, ikke en påstand om linjevis kontroll av hver fil.

Gjennomgangen dekker kildekode, konfigurasjon, testoppsett, CI, nginx, containeroppstart og Helm-maler. Den er ikke en penetrasjonstest eller full WCAG-sertifisering. Funksjoner som avhenger av backendens datamodell og tilgangskontroll må også testes i et integrert miljø.

## Foreslått rekkefølge

1. Rett F01–F03 og legg til sikkerhets- og samtidighetsregresjoner.
2. Rett F04–F06 og F08–F14 med tester av brukerens feilbane.
3. Samordne livssyklushåndtering (F07), aktiver utelatte tester (F15), lås leveransene (F16) og oppdater varslede avhengigheter etter rekkeviddevurdering (F17).
4. Del opp de største komponentenes ansvar, innfør typede API-kontrakter og mål forbedringer fra lazy loading.
5. Kjør integrasjonstester for innlogging/fornyelse, opplasting etter nettverksbrudd, signering/OTP, arbeidsflyter, metadata og tastatur/RTL mot et testmiljø.
