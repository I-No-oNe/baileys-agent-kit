# Changelog

## [0.5.4](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.5.3...v0.5.4) (2026-12-28)


### Bug Fixes

* **deps:** update hono to 4.13.28 ([44f44c8](https://github.com/I-No-oNe/baileys-agent-kit/commit/44f44c8613b884eb3c574dd40bc3542eb55e09c2))
* **docs:** install from an unversioned release tarball so release-please keeps the URLs current ([ac7ea5f](https://github.com/I-No-oNe/baileys-agent-kit/commit/ac7ea5fd6b5ca9962b727c856491153e3d2fb924))
* **security:** refuse pairing in public repos, validate broker session id ([58e80ec](https://github.com/I-No-oNe/baileys-agent-kit/commit/58e80ec65197592acb35c3cad067535088a0ec7d))
* **send:** wait for the delivery receipt before closing the connection ([3db5c51](https://github.com/I-No-oNe/baileys-agent-kit/commit/3db5c51ac89e09898a4149feaa560cbcdcb76fba))

## [0.5.3](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.5.2...v0.5.3) (2026-12-20)


### Bug Fixes

* **auth:** restore app-state sync keys as bytes after a reload ([2bd218a](https://github.com/I-No-oNe/baileys-agent-kit/commit/2bd218a3dc570550672249c1cdef125d96551bb3))

## [0.5.2](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.5.1...v0.5.2) (2026-12-20)


### Bug Fixes

* **deps:** bump semver to 7.8.6 (CVE-2026-137201) ([#91](https://github.com/I-No-oNe/baileys-agent-kit/issues/91)) ([4bad101](https://github.com/I-No-oNe/baileys-agent-kit/commit/4bad10166241db05725897043cb8d06a431aa3a0))

## [0.5.1](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.5.0...v0.5.1) (2026-12-07)


### Bug Fixes

* **deps:** move to Baileys 7.1.1 ([c8ea0b6](https://github.com/I-No-oNe/baileys-agent-kit/commit/c8ea0b6bdd2f238589c2f2ec3ee4a43eafe8d94d))
* **deps:** take ws 8.23.1 for GHSA-37g9-w4hg-h9qr ([dc88466](https://github.com/I-No-oNe/baileys-agent-kit/commit/dc88466a18e9c64e970dd78375f27d6dba9c32d3))

## [0.5.0](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.4.0...v0.5.0) (2026-12-01)


### Features

* export resolveWhatsAppVersion and explain 405 refusals ([980f31c](https://github.com/I-No-oNe/baileys-agent-kit/commit/980f31c403e0baf5b8b90844b4de56f40bb52a31))


### Bug Fixes

* connect with the live WhatsApp Web version ([502a795](https://github.com/I-No-oNe/baileys-agent-kit/commit/502a795f4289e40ea506a3b72bd849d199973d28))
* **deps:** take cross-spawn 7.1.2 for GHSA-ghv9-86vm-4v8m ([8a63c30](https://github.com/I-No-oNe/baileys-agent-kit/commit/8a63c301f393221e8fda13024314f84f24a5f1e6))

## [0.4.0](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.3.3...v0.4.0) (2026-10-17)


### Features

* cancel pairWhatsApp with an AbortSignal ([e6c0f6c](https://github.com/I-No-oNe/baileys-agent-kit/commit/e6c0f6c3592b9e077ca756fe232dcd2bdc2f453e))
* check_numbers action with a daily lookup budget ([0135a94](https://github.com/I-No-oNe/baileys-agent-kit/commit/0135a94fe7a79202aeea676ba5e5da6e7abfa9a9))
* download_media action for received files ([39dfeb2](https://github.com/I-No-oNe/baileys-agent-kit/commit/39dfeb24514d62014a7d687951010b51e49a0b6d))
* encrypted Google Cloud Storage session backend (`WA_STORAGE_BACKEND=gcs`) ([e6c0f6c](https://github.com/I-No-oNe/baileys-agent-kit/commit/e6c0f6c3592b9e077ca756fe232dcd2bdc2f453e))
* inbound media metadata and onIncomingMessage helper ([b7acb8f](https://github.com/I-No-oNe/baileys-agent-kit/commit/b7acb8f2b1f4b80ca84764019711fecf2c0bbf6b))
* injectable session store (`authState`) for connectWhatsApp, pairWhatsApp and diagnoseWhatsApp ([e6c0f6c](https://github.com/I-No-oNe/baileys-agent-kit/commit/e6c0f6c3592b9e077ca756fe232dcd2bdc2f453e))
* send_document accepts inline base64 `data` ([e6c0f6c](https://github.com/I-No-oNe/baileys-agent-kit/commit/e6c0f6c3592b9e077ca756fe232dcd2bdc2f453e))


### Bug Fixes

* preserve [@lid](https://github.com/lid) recipients and request pairing code after socket is ready ([#60](https://github.com/I-No-oNe/baileys-agent-kit/issues/60)) ([8a37472](https://github.com/I-No-oNe/baileys-agent-kit/commit/8a3747269eebab8b6976116f5578eea0a24a3bf0))
* update vulnerable transitive dependencies ([ea21bcf](https://github.com/I-No-oNe/baileys-agent-kit/commit/ea21bcf1e1eb79d54beac9bbb96fdc0dc70b1f5d))

## [0.3.3](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.3.2...v0.3.3) (2026-09-11)


### Bug Fixes

* **state:** stop the state branch growing without bound ([681c6c3](https://github.com/I-No-oNe/baileys-agent-kit/commit/681c6c3642c656f74f61996a70ba31cbf63d52ba))

## [0.3.2](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.3.1...v0.3.2) (2026-09-11)


### Bug Fixes

* **state:** survive a ref read that 404s right after creating the branch ([099f259](https://github.com/I-No-oNe/baileys-agent-kit/commit/099f2595ef245faea0bebca5f6c37631526abc83))

## [0.3.1](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.3.0...v0.3.1) (2026-09-11)


### Bug Fixes

* **ci:** give the publish trigger an explicit repository ([6831e0e](https://github.com/I-No-oNe/baileys-agent-kit/commit/6831e0ef22259164dec9bacadb52062cb09d1ab0))

## [0.3.0](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.2.0...v0.3.0) (2026-09-11)


### Features

* export auth state factories ([def4087](https://github.com/I-No-oNe/baileys-agent-kit/commit/def408729e2c8c3a77bddbd037405e62864db13b))


### Bug Fixes

* **deps:** patch critical Next.js AVIF image-optimization RCE ([edc3561](https://github.com/I-No-oNe/baileys-agent-kit/commit/edc356125a7d7b29a8de1a65d0ee3de11fd996c4))

## [0.2.0](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.9...v0.2.0) (2026-08-04)

### Features

* publish Actions results through live Check annotations, step output, summaries, and short-lived private-repository artifacts ([d73a066](https://github.com/I-No-oNe/baileys-agent-kit/commit/d73a06632e2133a7b041f8e75d9682bf64b52ee4))

### Bug Fixes

* silence Baileys protocol logs by default so structured action results remain readable ([d73a066](https://github.com/I-No-oNe/baileys-agent-kit/commit/d73a06632e2133a7b041f8e75d9682bf64b52ee4))

### Documentation

* explain billed wait windows, per-account Actions serialization, and the single-socket backend pattern

### Integration

* upgrade with `npm install baileys-agent-kit@0.2.0`
* private GitHub Actions repositories receive detailed results automatically; public repositories keep detailed summaries and artifacts disabled
* `WA_BAILEYS_LOG_LEVEL` defaults to `silent`; use `error` or `debug` only for temporary diagnosis
* conversational backends should reuse one connection per WhatsApp account and serialize outbound mutations internally

## [0.1.9](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.8...v0.1.9) (2026-08-03)

### Bug Fixes

* use an available GitHub context for the encrypted state directory

### Integration

* upgrade with `npm install baileys-agent-kit@0.1.9`
* GitHub Actions users should update the included `whatsapp-action.yml`; local CLI/MCP and existing Upstash integrations need no configuration changes from `0.1.8`

## [0.1.8](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.7...v0.1.8) (2026-08-03)

### Features

* use free secure local file storage by default with optional Upstash compatibility
* add encrypted GitHub Actions state synchronization without caches, artifacts, Vercel, or a hosted database
* automatically prefer one-time-code pairing on Israeli machines without external geolocation

### Security

* persist safety reservations before GitHub Actions sends and use unified account concurrency
* require the patched Hono release used by the MCP transport

### Integration

* upgrade with `npm install baileys-agent-kit@0.1.8`
* local CLI and MCP users need no database configuration; run `baileys-agent doctor`, then `baileys-agent pair`
* Israeli interactive terminals now prompt for a `+972...` number and return a one-time code; JSON or other non-interactive use must pass `--phone-number` or `WA_PHONE_NUMBER`
* existing Upstash users continue unchanged; new GitHub Actions users can pair locally and run `baileys-agent github-state setup --repository OWNER/REPO`

## [0.1.7](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.6...v0.1.7) (2026-08-03)

### Bug Fixes

* verify Redis write access in doctor and return structured pairing API failures
* preserve credentials before pairing reconnects and classify broker HTTP failures correctly

### Features

* load local environment files in CLI, MCP, and scripts
* add the `recent-accounts` CLI command

## [0.1.6](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.5...v0.1.6) (2026-08-03)

### Features

* add QR-alternative one-time-code pairing to the private page, CLI, MCP, and core API
* add bounded, opt-in recent-account metadata prefetching

### Performance

* skip dependency installation in GitHub Actions on exact-lockfile cache hits

## [0.1.5](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.4...v0.1.5) (2026-08-03)

### Features

* add replies, media albums, bounded message receiving, and profile lookup
* add private square-QR pairing links with manual refresh

## [0.1.4](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.3...v0.1.4) (2026-08-02)


### Bug Fixes

* allow empty send limits ([07c0d9b](https://github.com/I-No-oNe/baileys-agent-kit/commit/07c0d9b8aeafda754f866c75602f4375cdf92636))

## [0.1.3](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.2...v0.1.3) (2026-08-02)


### Bug Fixes

* refresh expired pairing QR codes ([41d7fcd](https://github.com/I-No-oNe/baileys-agent-kit/commit/41d7fcdcf28ec8682761f2ad852fd8963617b800))

## [0.1.2](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.1...v0.1.2) (2026-08-02)


### Bug Fixes

* explain failures to agents ([347902f](https://github.com/I-No-oNe/baileys-agent-kit/commit/347902fb8216d3d1134b11c4bca4d40a5ce929aa))

## [0.1.1](https://github.com/I-No-oNe/baileys-agent-kit/compare/v0.1.0...v0.1.1) (2026-08-02)


### Bug Fixes

* add reliable npm publishing ([6b396df](https://github.com/I-No-oNe/baileys-agent-kit/commit/6b396df58d5c96a771161f11112f72da7d7da07f))
