import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ExecutiveDashboard from './pages/ExecutiveDashboard';
import HospitalOS from './pages/HospitalOS';
import PatientConnect from './pages/PatientConnect';
import Scribe from './pages/Scribe';
import Records from './pages/Records';
import Predict from './pages/Predict';
import Analytics from './pages/Analytics';
import Research from './pages/Research';
import Agents from './pages/Agents';
import Clinical from './pages/Clinical';
import Imaging from './pages/Imaging';
import Compliance from './pages/Compliance';
import Security from './pages/Security';
import Integrations from './pages/Integrations';
import Investor from './pages/Investor';
import Settings from './pages/Settings';
import LanguageCenter from './pages/LanguageCenter';
import Docs from './pages/Docs';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<ExecutiveDashboard />} />
        <Route path="/hospital-os" element={<HospitalOS />} />
        <Route path="/patient-connect" element={<PatientConnect />} />
        <Route path="/scribe" element={<Scribe />} />
        <Route path="/records" element={<Records />} />
        <Route path="/predict" element={<Predict />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/research" element={<Research />} />
        <Route path="/agents" element={<Agents />} />
        <Route path="/clinical" element={<Clinical />} />
        <Route path="/imaging" element={<Imaging />} />
        <Route path="/compliance" element={<Compliance />} />
        <Route path="/security" element={<Security />} />
        <Route path="/integrations" element={<Integrations />} />
        <Route path="/investor" element={<Investor />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/language" element={<LanguageCenter />} />
        <Route path="/docs" element={<Docs />} />
      </Route>
    </Routes>
  );
}
