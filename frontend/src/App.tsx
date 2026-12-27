import { Routes, Route } from 'react-router-dom';

import './App.css';

import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';

import { SubmittedTasksProvider } from './Context/SubmittedTasksContext';
import { DashboardSettingsProvider } from './Context/DashboardSettingsContext';

function App() {
  return (
    <div className="app">
      <SubmittedTasksProvider>
        <DashboardSettingsProvider>
          <Navbar />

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