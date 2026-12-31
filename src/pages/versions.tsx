import React from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Link from '@docusaurus/Link';
import Translate, {translate} from '@docusaurus/Translate';
import Layout from '@theme/Layout';
import { useVersions, useLatestVersion } from '@docusaurus/plugin-content-docs/client';

function Version() {
  const {
    siteConfig: {organizationName, projectName},
  } = useDocusaurusContext();
  const versions = useVersions();
  const latestVersion = useLatestVersion();
  const currentVersion = versions.find((version) => version.name === 'current');
  const pastVersions = versions.filter(
    (version) => version !== latestVersion && version.name !== 'current',
  );
  const documentation = translate({id: 'versions.documentation', message: 'Documentation'});
  const releaseNotes = translate({id: 'versions.releaseNotes', message: 'Release Notes'});
  const repoUrl = `https://github.com/${organizationName}/${projectName}`;
  const getReleaseTag = (version) => {
    // The current docs version uses its release label as the Git tag version.
    const releaseVersion = version.name === 'current' ? version.label : version.name;
    return releaseVersion === '2.3.0-Legacy' ? '2.3.0' : `v${releaseVersion}`;
  };

  return (
    <Layout
      title={translate({id: 'versions.title', message: 'Versions'})}
      description={translate({
        id: 'versions.description',
        message: 'Apache ShenYu Versions page listing all documented site versions',
      })}>
      <main className="container margin-vert--lg">
        <h1><Translate id="versions.heading">Apache ShenYu documentation versions</Translate></h1>

        {latestVersion && (
          <div className="margin-bottom--lg">
            <h3 id="latest"><Translate id="versions.latest">Current version (Stable)</Translate></h3>
            <p>
              <Translate id="versions.latestDescription">
                Here you can find the documentation for the current released version.
              </Translate>
            </p>
            <table>
              <tbody>
                <tr>
                  <th>{latestVersion.label}</th>
                  <td>
                    <Link to={latestVersion.path}>{documentation}</Link>
                  </td>
                  <td>
                    <a href={`${repoUrl}/releases/tag/${getReleaseTag(latestVersion)}`}>
                      {releaseNotes}
                    </a>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {currentVersion && currentVersion !== latestVersion && (
          <div className="margin-bottom--lg">
            <h3 id="next"><Translate id="versions.next">Next version (Unreleased)</Translate></h3>
            <p>
              <Translate id="versions.nextDescription">
                Here you can find the documentation for the next version under development.
              </Translate>
            </p>
            <table>
              <tbody>
                <tr>
                  <th>{currentVersion.label}</th>
                  <td>
                    <Link to={currentVersion.path}>{documentation}</Link>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {pastVersions.length > 0 && (
          <div className="margin-bottom--lg">
            <h3 id="archive">
              <Translate id="versions.archive">Past versions (Not maintained anymore)</Translate>
            </h3>
            <p>
              <Translate id="versions.archiveDescription">
                Here you can find documentation for previous versions of Apache ShenYu.
              </Translate>
            </p>
            <table>
              <tbody>
                {pastVersions.map((version) => (
                  <tr key={version.name}>
                    <th>{version.label}</th>
                    <td>
                      <Link to={version.path}>{documentation}</Link>
                    </td>
                    <td>
                      <a href={`${repoUrl}/releases/tag/${getReleaseTag(version)}`}>
                        {releaseNotes}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </Layout>
  );
}

export default Version;
