import type { StorybookConfig } from 'storybook-react-rsbuild';

const config: StorybookConfig = {
  framework: 'storybook-react-rsbuild',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  // og-image.png for manager-head.html's link-preview tags, served from the build root.
  staticDirs: ['./public'],
  rsbuildFinal: (rsbuildConfig) => rsbuildConfig,
};

export default config;
