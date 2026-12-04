import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';

// The sidebar follows the system scheme, so the logo is the one drawn for that ground: the dark
// wordmark on light, the white wordmark on dark. Paths are relative so any base path serves them.
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

addons.setConfig({
  theme: create({
    base: prefersDark ? 'dark' : 'light',
    brandTitle: 'Calcifer Design',
    brandUrl: 'https://github.com/juansrodz/calcifer-design',
    brandImage: prefersDark ? './brand-dark.png' : './brand-light.png',
    brandTarget: '_self',
  }),
});
