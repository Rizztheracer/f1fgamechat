import { defineConfig } from 'vite';

declare const process: { env: Record<string, string | undefined> };

const repository = process.env.GITHUB_REPOSITORY?.split('/')[1];

export default defineConfig({
  // Local root paths stay simple; Actions sets the project-repository subpath.
  base: process.env.GITHUB_ACTIONS && repository ? `/${repository}/` : '/',
});
