import packageJson from '../../package.json';

export interface BuildInfo {
  version: string;
  commit: string;
}

const injectedVersion = typeof __APP_VERSION__ === 'undefined' ? undefined : __APP_VERSION__;
const injectedCommit = typeof __BUILD_COMMIT__ === 'undefined' ? undefined : __BUILD_COMMIT__;

export const buildInfo: BuildInfo = Object.freeze({
  version: injectedVersion ?? packageJson.version,
  commit: injectedCommit ?? import.meta.env.VITE_COMMIT_SHA ?? 'test',
});

export function buildLabel(): string {
  return `v${buildInfo.version} · build ${buildInfo.commit}`;
}
