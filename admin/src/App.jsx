import { Routes, Route, Link, Navigate } from 'react-router-dom';
import { useUser } from '@clerk/react';

import Hero from './pages/Hero';
import Home from './pages/Home';
import Add from './pages/Add';
import List from './pages/List';
import Appointments from './pages/Appointments';
import SerDashboard from './pages/SerDashboard';
import AddSer from './pages/AddSer';
import ListService from './pages/ListService';
import ServiceAppointments from './pages/ServiceAppointments';

function RequiredAuth({ children }) {
  const { isLoaded, isSignedIn } = useUser();

  // Wait until Clerk finishes loading the session.
  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-b from-emerald-50 via-green-50 to-emerald-100">
        <div
          className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600"
          role="status"
          aria-label="Checking authentication"
        />
      </div>
    );
  }

  // Redirect signed-out users to the home page.
  if (!isSignedIn) {
    return (
      <div className="min-h-screen font-mono flex items-center justify-center bg-linear-to-b from-emerald-50 via-green-50 to-emerald-100 px-4">
        <div className="text-center">
          <p className="text-emerald-800 font-semibold text-lg sm:text-2xl mb-4 animate-fade-in">
            Please sign in to view this page
          </p>

          <Link
            to="/"
            className="inline-block px-4 py-2 text-sm rounded-full bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 hover:shadow-md transition-all duration-300 ease-in-out animate-bounce-subtle"
          >
            HOME
          </Link>
        </div>
      </div>
    );
  }

  return children;
}

const App = () => {
  return (
    <Routes>
      <Route
        path="/"
        element={
          // <RequiredAuth>
          <Hero role="admin" />
          // </RequiredAuth>
        }
      />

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

      {/* Unknown routes return to the dashboard. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default App;
