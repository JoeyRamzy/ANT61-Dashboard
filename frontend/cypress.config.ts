
import { defineConfig } from 'cypress';

// =========================================
// CYPRESS CONFIGURATION
// Configures Cypress Component Testing
// using React and Vite.
// =========================================

export default defineConfig({
  component: {
    devServer: {
      framework: 'react',
      bundler: 'vite',
    },

    specPattern: 'src/**/*.cy.{js,jsx,ts,tsx}',
    supportFile: 'cypress/support/component.ts',
  },
});
