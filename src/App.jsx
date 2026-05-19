import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import UserPassengerView from './pages/UserPassengerView';
import EmployeeStaffView from './pages/EmployeeStaffView';
import AdminView from './pages/AdminView';
import PrivateRoute from './components/PrivateRoute';
import { useAuth } from './context/AuthContext';
import { AlertCircle } from 'lucide-react';

function App() {
  const { currentUser, userRole, loading, configError } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column', gap: '1rem' }}>
        <div className="spinner" style={{ borderColor: 'var(--primary)', borderRightColor: 'transparent', width: '40px', height: '40px' }}></div>
        <p style={{ color: 'var(--text-muted)' }}>Cargando sistema...</p>
      </div>
    );
  }

  if (configError) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1rem', backgroundColor: '#F9FAFB' }}>
        <div className="card animate-fade-in" style={{ maxWidth: '500px', width: '100%', textAlign: 'center', borderTop: '4px solid #EF4444' }}>
          <AlertCircle size={48} color="#EF4444" style={{ margin: '0 auto 1rem auto' }} />
          <h1 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Falta Configuración</h1>
          <p style={{ marginBottom: '1rem', color: 'var(--text-muted)' }}>
            Parece que no has configurado tus credenciales de Firebase en el archivo <code>.env</code>.
          </p>
          <div style={{ backgroundColor: '#FEF2F2', padding: '1rem', borderRadius: 'var(--radius-md)', textAlign: 'left', fontSize: '0.875rem', color: '#991B1B' }}>
            <p style={{ margin: 0, fontWeight: 600 }}>Pasos para solucionarlo:</p>
            <ol style={{ marginTop: '0.5rem', marginLeft: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <li>Abre el archivo <strong>.env</strong> que he creado en los archivos locales.</li>
              <li>Pega los valores de tu proyecto Firebase (apiKey, projectId, etc).</li>
              <li>Guarda el archivo y esta pantalla desaparecerá.</li>
            </ol>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={
        currentUser ? <Navigate to={userRole === 'admin' ? '/admin' : userRole === 'empleado_interno' ? '/conductor' : '/'} /> : <Login />
      } />

      <Route path="/" element={
        <PrivateRoute roleRequired="usuario">
          <UserPassengerView />
        </PrivateRoute>
      } />

      <Route path="/conductor" element={
        <PrivateRoute roleRequired="empleado_interno">
          <EmployeeStaffView />
        </PrivateRoute>
      } />

      <Route path="/admin" element={
        <PrivateRoute roleRequired="admin">
          <AdminView />
        </PrivateRoute>
      } />

      {/* Fallback route */}
      <Route path="*" element={<Navigate to={userRole === 'admin' ? '/admin' : userRole === 'empleado_interno' ? '/conductor' : '/'} />} />
    </Routes>
  );
}

export default App;
