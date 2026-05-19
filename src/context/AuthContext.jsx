import * as React from 'react';
import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, hasFirebaseConfig } from '../firebase';

const AuthContext = createContext();

export function useAuth() {
    return useContext(AuthContext);
}

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [userRole, setUserRole] = useState(null);
    const [loading, setLoading] = useState(true);
    const [configError, setConfigError] = useState(!hasFirebaseConfig);

    useEffect(() => {
        if (!hasFirebaseConfig || !auth) {
            setLoading(false);
            return;
        }

        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                // Obtenemos el rol desde firestore
                try {
                    const docRef = doc(db, 'users', user.uid);
                    const docSnap = await getDoc(docRef);
                    if (docSnap.exists()) {
                        let dbRole = docSnap.data().rol;

                        // Maps legacy roles to new roles in memory to avoid infinite redirects
                        if (dbRole === 'conductor') dbRole = 'empleado_interno';
                        if (dbRole === 'empleado') dbRole = 'usuario';

                        setUserRole(dbRole);
                        setCurrentUser({ ...user, ...docSnap.data(), rol: dbRole });
                    } else {
                        // Documento no encontrado, por defecto usuario
                        setUserRole('usuario');
                        setCurrentUser(user);
                    }
                } catch (error) {
                    console.error("Error fetching user data:", error);
                    setCurrentUser(user);
                }
            } else {
                setCurrentUser(null);
                setUserRole(null);
            }
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    const value = {
        currentUser,
        userRole,
        loading,
        configError
    };

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
}
