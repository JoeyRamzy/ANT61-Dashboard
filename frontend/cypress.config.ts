
import { defineConfig } from 'cypress';

export default defineConfig({
  component: {
    devServer: {
      framework: 'react',
      bundler: 'vite',
    },

    specPattern: 'src/**/*.cy.{js,jsx,ts,tsx}',
    supportFile: 'cypress/support/component.ts',

    // Use a realistic desktop viewport for dashboard tests
    viewportWidth: 1440,
    viewportHeight: 1000,
  },
});
