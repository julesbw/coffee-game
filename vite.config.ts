import { defineConfig, loadEnv } from 'vite';
import packageJson from './package.json';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const commit = env.VITE_COMMIT_SHA?.trim() || 'dev';

  return {
    plugins: [{
      name: 'cafe-build-metadata',
      transformIndexHtml(html: string): string {
        return html.replaceAll('__APP_VERSION__', packageJson.version).replaceAll('__BUILD_COMMIT__', commit);
      },
    }],
    define: {
      __APP_VERSION__: JSON.stringify(packageJson.version),
      __BUILD_COMMIT__: JSON.stringify(commit),
    },
    build: {
      target: 'es2022',
      sourcemap: mode !== 'production',
    },
  };
});
