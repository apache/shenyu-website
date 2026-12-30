# Apache ShenYu Official Website

![Website Deploy](https://github.com/apache/shenyu-website/workflows/Website%20Deploy/badge.svg)
[![Contribute with Gitpod](https://img.shields.io/badge/Contribute%20with-Gitpod-908a85?logo=gitpod&color=green)](https://gitpod.io/#https://github.com/apache/shenyu-website)

This project keeps all sources used for building up Apache ShenYu official website which's served at <https://shenyu.apache.org/>. 

This website is built using [Docusaurus 3](https://docusaurus.io/), a modern static website generator.

## Requirements

- Node.js 22, matching the [website build workflow](.github/workflows/deploy.yml). Check with `node -v`.
- Yarn Classic (1.22.x). Check with `yarn --version`.

## Installation

```console
nvm use
corepack enable
yarn install --frozen-lockfile
yarn lint
yarn build
```

If you manage Node.js without nvm, use the major version in `.nvmrc` and skip
`nvm use`. Corepack selects the Yarn version in `package.json`. The lint script
uses the repository's Markdown CLI. When changing dependencies, run `yarn install`
and include the updated `yarn.lock` in the same change.

## Local Development

- Start your localized site using the default locale. Then Your site is accessible at http://localhost:3000/.

```console
yarn start
```

- Start your localized site in dev mode, using the locale of your choice.Then Your site is accessible at http://localhost:3000/zh/.

```console
yarn start --locale zh
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

## Contributing

* Create new branch
* Commit and push changes to content (e.g. The `.md` file in `/docs`).
* Translate the markdown file, commit  and push changes to content (e.g. The `.md` file in `/i18n/zh/docusaurus-plugin-content-docs/current`).
* Check the format by `yarn lint`.
* Submit pull request to `main` branch

## License

[Apache 2.0 License.](/LICENSE)

