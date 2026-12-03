import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import Overview from './pages/Overview';
import IncidentList from './pages/IncidentList';
import IncidentDetail from './pages/IncidentDetail';
import BackendData from './pages/BackendData';
import AIAnalyst from './pages/AIAnalyst';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DashboardLayout />}>
          <Route index element={<Overview />} />
          <Route path="incidents" element={<IncidentList />} />
          <Route path="incidents/:id" element={<IncidentDetail />} />
          <Route path="stories" element={<IncidentList />} />
          <Route path="alerts" element={<BackendData resource="alerts" />} />
          <Route path="endpoints" element={<BackendData resource="endpoints" />} />
          <Route path="mitre" element={<BackendData resource="mitre" />} />
          <Route path="ai-analyst" element={<AIAnalyst />} />
          <Route path="settings" element={<BackendData resource="manager" />} />
          <Route path="health" element={<BackendData resource="health" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
