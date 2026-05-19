import * as React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PrivateRoute({ children, roleRequired }) {
    const { currentUser, userRole } = useAuth();

    if (!currentUser) {
        return <Navigate to="/login" />;
    }

    // Si requiere un rol especifico y no coincide (y tenemos los roles cargados)
    if (roleRequired && userRole && userRole !== roleRequired) {
        // Redirigimos a su respectiva vista
        if (userRole === 'admin') return <Navigate to="/admin" />;
        if (userRole === 'empleado_interno') return <Navigate to="/conductor" />;
        return <Navigate to="/" />; // Asumiendo que "/" es del usuario pasajero
    }

    return children;
}
