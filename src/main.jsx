import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import App from './App.jsx';
import './index.css';
import 'leaflet/dist/leaflet.css';

// Versiones anteriores guardaban la contraseña en texto plano; se elimina al abrir la app.
try {
  localStorage.removeItem('remembered_pass');
} catch {
  // Almacenamiento no disponible: no hay nada que borrar.
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
