import { initializeApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword } from "firebase/auth";
import { getFirestore, collection, getDocs, doc, deleteDoc, setDoc } from "firebase/firestore";
import 'dotenv/config';

// 1. Tomamos las credenciales desde el .env
const firebaseConfig = {
    apiKey: process.env.VITE_FIREBASE_API_KEY,
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Data solicitada por el usuario
const newUsers = [
    // Conductores
    { nombre: "Reinaldo Ibarra", email: "reinaldo@transporte.com", clave: "123456789", rol: "empleado_interno" },
    { nombre: "Luis Ibarra", email: "luisi@transporte.com", clave: "123456789", rol: "empleado_interno" },

    // Ayudantes de conductor
    { nombre: "Odlanyer Ibarra", email: "odlanyer@transporte.com", clave: "123456789", rol: "empleado_interno" },
    { nombre: "Albert Ibarra", email: "albert@transporte.com", clave: "123456789", rol: "empleado_interno" },

    // Usuarios / Pasajeros
    { nombre: "Haydee Pino", email: "haydee@transporte.com", clave: "123456789", rol: "usuario" },
    { nombre: "Aidy Serrano", email: "aidy@transporte.com", clave: "123456789", rol: "usuario" },
    { nombre: "Siara Ibarra", email: "siara@transporte.com", clave: "123456789", rol: "usuario" },
    { nombre: "Luis Serrano", email: "luiss@transporte.com", clave: "123456789", rol: "usuario" },
    { nombre: "Danyer Serrano", email: "danyer@transporte.com", clave: "123456789", rol: "usuario" },
    { nombre: "Carlos Perez", email: "carlos@transporte.com", clave: "123456789", rol: "usuario" }
];

async function cleanAndSeed() {
    console.log("Iniciando limpieza de base de datos...");

    try {
        // 1. Borrar todos los documentos de la colección 'users' para limpiar el tablero
        const usersSnapshot = await getDocs(collection(db, "users"));
        let borrados = 0;
        for (const userDoc of usersSnapshot.docs) {
            await deleteDoc(doc(db, "users", userDoc.id));
            borrados++;
        }
        console.log(`✅ ${borrados} perfiles antiguos eliminados de Firestore.`);

        console.log("\nIniciando inyección de la nueva plantilla de empleados y pasajeros...");

        // 2. Crear los nuevos usuarios (Auth + Firestore)
        for (const u of newUsers) {
            let uid;
            try {
                // Intenta crear el usuario en Authentication
                const userCredential = await createUserWithEmailAndPassword(auth, u.email, u.clave);
                uid = userCredential.user.uid;
                console.log(`✅ Cuenta creada en Auth: ${u.email}`);
            } catch (e) {
                // Si el correo ya existe, firebase arroja error "auth/email-already-in-use".
                // Como solo tenemos el SDK cliente, no podemos obtener el UID del usuario existente fácilmente sin loguearnos con él.
                // Sin embargo, para no complicarlo logueando 1x1, si da error asumiremos un UID basado en el email para sobrescribir su doc localmente,
                // o mejor aún, indicaremos que ya existe y que puede usar el email y clave 123456789 que ya estaban generados previamente.
                if (e.code === 'auth/email-already-in-use') {
                    console.log(`ℹ️ La cuenta Auth ${u.email} ya existe. El usuario podrá iniciar sesión con ella (Clave original o 123456789). Se creará su perfil Firestore forzado usando una clave segura simulada.`);
                    // Fuerza un documento en Firestore para que sea visible (con un ID sintetico para este demo solo por ser cliente SDK, aunque lo ideal es admin sdk)
                    // Haremos algo ingenioso: loguearnos con la cuenta si ya existe (asumiendo que tiene la clave 123456789)
                    try {
                        const { signInWithEmailAndPassword } = await import("firebase/auth");
                        const loginCred = await signInWithEmailAndPassword(auth, u.email, u.clave);
                        uid = loginCred.user.uid;
                        console.log(`🔑 Login exitoso para cuenta existente: recuperar UID ${uid}`);
                    } catch (loginErr) {
                        console.log(`⚠️ No se pudo auto-loguear en ${u.email}. Creando documento huérfano para visualización.`);
                        // UID sintético legible
                        uid = "legacy_" + u.email.replace(/[@.]/g, '_');
                    }
                } else {
                    console.log(`⚠️ Error inesperado con ${u.nombre}: ${e.message}`);
                    continue;
                }
            }

            // Crear / Actualizar documento en Firestore
            if (uid) {
                await setDoc(doc(db, "users", uid), {
                    nombre: u.nombre,
                    rol: u.rol,
                    email: u.email,
                    parada_reservada: null,
                    ruta_seleccionada: null
                });
                console.log(`   -> Perfil Firestore guardado: ${u.nombre} (${u.rol})`);
            }
        }

        console.log("\n¡Proceso Terminado Exitosamente!");
        process.exit(0);

    } catch (err) {
        console.error("Error crítico durante la ejecución:", err);
        process.exit(1);
    }
}

cleanAndSeed();
