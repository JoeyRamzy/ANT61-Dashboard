
/*
 * Application Entry Point
 *
 * Initialises the React application and mounts it to the HTML root
 * element. Configures React Strict Mode, application routing, and
 * global stylesheets required by the dashboard and Leaflet map.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App';

import './index.css';
import 'leaflet/dist/leaflet.css';

// =========================================
// REACT APPLICATION INITIALISATION
// Locates the HTML root element and mounts
// the application with its global providers.
// =========================================

// Locate the HTML element where the React application will render.
const rootElement = document.getElementById('root');

// Ensure the application has a valid mounting element.
if (!rootElement) {
  throw new Error('Unable to initialise application: Root element not found.');
}

// Initialise the React root and render the application.
createRoot(rootElement).render(
  <StrictMode>
    {/* Provide routing functionality throughout the application. */}
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
