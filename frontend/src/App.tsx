
import { Routes, Route } from 'react-router-dom';

import './App.css';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';

import {
  SubmittedTasksProvider,
} from './context/SubmittedTasksContext';

function App() {
  return (
    <div className="app">
      <SubmittedTasksProvider>
        <Navbar />

        <main>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </SubmittedTasksProvider>
    </div>
  );
}

export default App;
