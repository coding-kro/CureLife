import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';

import AdminLogin from './pages/AdminLogin';

import Hero from './pages/Hero';
import Home from './pages/Home';
import Add from './pages/Add';
import List from './pages/List';
import Appointments from './pages/Appointments';
import SerDashboard from './pages/SerDashboard.jsx';
import AddSer from './pages/AddSer';
import ListService from './pages/ListService';
import ServiceAppointments from './pages/ServiceAppointments';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

function RequiredAuth({ children }) {
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const verifyAdmin = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/admin/me`, {
          method: 'GET',
          credentials: 'include',
        });

        if (!response.ok) {
          setStatus('unauthorized');
          return;
        }

        const data = await response.json();

        setStatus(data.success ? 'authenticated' : 'unauthorized');
      } catch (error) {
        console.error('Admin authentication check failed:', error);
        setStatus('unauthorized');
      }
    };

    verifyAdmin();
  }, []);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-b from-emerald-50 via-green-50 to-emerald-100">
        <div
          className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600"
          role="status"
          aria-label="Checking Admin authentication"
        />
      </div>
    );
  }

  if (status === 'unauthorized') {
    return <Navigate to="/" replace />;
  }

  return children;
}

const App = () => {
  return (
    <Routes>
      {/* Admin login */}
      <Route path="/" element={<AdminLogin />} />

      {/* Protected Admin dashboard */}
      <Route
        path="/h"
        element={
          <RequiredAuth>
            <Home />
          </RequiredAuth>
        }
      />

      <Route
        path="/add"
        element={
          <RequiredAuth>
            <Add />
          </RequiredAuth>
        }
      />

      <Route
        path="/list"
        element={
          <RequiredAuth>
            <List />
          </RequiredAuth>
        }
      />

      <Route
        path="/appointments"
        element={
          <RequiredAuth>
            <Appointments />
          </RequiredAuth>
        }
      />

      <Route
        path="/service-dashboard"
        element={
          <RequiredAuth>
            <SerDashboard />
          </RequiredAuth>
        }
      />

      <Route
        path="/add-service"
        element={
          <RequiredAuth>
            <AddSer />
          </RequiredAuth>
        }
      />

      <Route
        path="/list-service"
        element={
          <RequiredAuth>
            <ListService />
          </RequiredAuth>
        }
      />

      <Route
        path="/service-appointments"
        element={
          <RequiredAuth>
            <ServiceAppointments />
          </RequiredAuth>
        }
      />

      {/* Unknown routes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default App;
