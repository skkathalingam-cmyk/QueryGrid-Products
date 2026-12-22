// Version of the QueryGrid Server product bundled with this installer build.
// Bump this independently of package.json's "version" (which drives the installer executable itself),
// so re-running an already-distributed installer to upgrade still reports the correct server version.
const SERVER_BUNDLE_VERSION = '27.1';

module.exports = { SERVER_BUNDLE_VERSION };
