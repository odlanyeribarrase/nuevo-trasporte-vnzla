import { initializeApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword } from "firebase/auth";
import { getFirestore, collection, getDocs, doc, deleteDoc, setDoc } from "firebase/firestore";
import { readFileSync } from 'fs';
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

const SEED_PASSWORD = process.env.SEED_PASSWORD;
if (!SEED_PASSWORD) {
    console.error('Falta la variable SEED_PASSWORD en el .env');
    process.exit(1);
}

// Lista local, fuera de Git (ver seed-users.example.json)
const newUsers = JSON.parse(readFileSync('./seed-users.local.json', 'utf8'))
    .map(u => ({ ...u, clave: SEED_PASSWORD }));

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
                // o mejor aún, indicaremos que ya existe y que puede usar el email y la clave que ya estaban generados previamente.
                if (e.code === 'auth/email-already-in-use') {
                    console.log(`ℹ️ La cuenta Auth ${u.email} ya existe. El usuario podrá iniciar sesión con ella (clave original). Se creará su perfil Firestore forzado usando una clave segura simulada.`);
                    // Fuerza un documento en Firestore para que sea visible (con un ID sintetico para este demo solo por ser cliente SDK, aunque lo ideal es admin sdk)
                    // Haremos algo ingenioso: loguearnos con la cuenta si ya existe (asumiendo que tiene la clave SEED_PASSWORD)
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
