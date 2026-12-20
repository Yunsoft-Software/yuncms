# npm Trusted Publishing

CircleCI obtains a short-lived npm identity for publication and tag management.
The publish and tag maintenance workflows both require an explicit trigger on
`main`. [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)

## CircleCI Cloud setup

1. Connect `Yunsoft-Software/yuncms` to a CircleCI Cloud project whose pipeline
   loads `.circleci/config.yml`. Record the organization, project, and pipeline
   definition IDs. [CircleCI project setup](https://circleci.com/docs/guides/deploy/deploy-to-npm-registry/#1-gather-required-parameters)
2. Create the empty context `yuncms-npm-dist-tags`. Restrict it to the YunCMS
   project and use the expression `pipeline.git.branch == "main" and not job.ssh.enabled`.
   Record its context ID. [CircleCI context restrictions](https://circleci.com/docs/guides/deploy/deploy-to-npm-registry/#3-lock-it-down-with-protected-contexts)
3. In each package's npm settings, add a CircleCI trusted publisher with those
   IDs and VCS origin `github.com/Yunsoft-Software/yuncms`. Select
   **Allow npm publish** and **Allow npm dist-tag**. A maintainer completes npm's interactive 2FA when
   saving the trust. The registry grants tag management at package scope, so
   keep the project and context restrictions in place. [npm registry API](https://api-docs.npmjs.com/)

Configure these connections when the CI pipeline is ready to validate them.
npm documents a two-day expiration for a new connection awaiting its first
successful publish. Confirm the connection's activation before relying on it for
future releases. [Trusted publisher configuration expiry](https://docs.npmjs.com/trusted-publishers/#trusted-publisher-configuration-expiry)

The npm packages are `@yunsoft/yuncms-extensions-sdk`, `@yunsoft/yuncms-core`,
`@yunsoft/yuncms-api`, and `@yunsoft/yuncms`. The job uses Node.js 24 and npm
11.21.0 for OIDC dist-tag support.

## Publish a release

Complete the release validation and review the current GitHub issues. Trigger
the CircleCI pipeline on `main` with the following parameters.

| Parameter | Value |
| --- | --- |
| `publish-npm-release` | `true` |
| `npm-release-version` | New workspace version, for example `2.1.5` |
| `npm-previous-version` | Previous `latest` version, for example `2.1.4` |
| `npm-release-commit` | Full Git SHA of the validated release |

The job tests and builds that checkout, publishes through `release-X-Y-Z`, and
verifies the downloaded bytes of all four tarballs before promoting `latest`.
It removes its temporary tags after promotion. To resume an interrupted run,
use the same commit and parameters. The job compares existing tarballs against
the packed artifacts before continuing.

CircleCI’de `main` için doğrulanan commit ve sürüm bilgileriyle yayın işini
başlatın. Dört paketin içeriği registry’den doğrulandıktan sonra `latest`
güncellenir. Yarım kalan bir çalışmayı aynı commit ve parametrelerle yeniden
başlatabilirsiniz.

## Clean up a release

After all four npm packages are downloadable and `latest` points to the
verified release, trigger the CircleCI pipeline with `clean-npm-release-tags`
set to `true` and `npm-release-version` set to that stable version. For `2.1.3`,
the job verifies `latest` on every package and removes `release-2-1-3` wherever
it points to `2.1.3`. The job verifies the published tags after removal.

For a read-only check from the source checkout, run:

```bash
node scripts/npm-release-tags.mjs check 2.1.3
```

The check reports how many packages still carry the release tag. If the registry
reports a different version, resolve the discrepancy before retrying. After a
partial cleanup, run the same pipeline again with the same release version to
remove the remaining matching tags.
