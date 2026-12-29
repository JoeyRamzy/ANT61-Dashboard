
/*
 * App Component
 *
 * Serves as the root component of the ANT61 Beacon Mission Control
 * dashboard. Provides shared application contexts, renders the
 * navigation bar, and manages page routing between Dashboard
 * and Settings.
 */

import { Routes, Route } from 'react-router-dom';

import './App.css';

import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';

import { SubmittedTasksProvider } from './Context/SubmittedTasksContext';
import { DashboardSettingsProvider } from './Context/DashboardSettingsContext';

// =========================================
// APP COMPONENT
// Provides shared contexts and defines the
// application's navigation and page routes.
// =========================================

function App() {
  return (
    <div className="app">
      {/* Provide shared application state to all pages and components. */}
      <SubmittedTasksProvider>
        <DashboardSettingsProvider>
          {/* Display the main navigation across application pages. */}
          <Navbar />

          {/* Render the page associated with the current URL. */}
          <main>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </main>
        </DashboardSettingsProvider>
      </SubmittedTasksProvider>
    </div>
  );
}

export default App;
