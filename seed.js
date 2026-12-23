import { initializeApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword } from "firebase/auth";
import { getFirestore, doc, setDoc } from "firebase/firestore";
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

// Data DUMMY
const stops = [
    { id: "stop_1", nombre: "Parada 1 - Demo", orden: 1 },
    { id: "stop_2", nombre: "Parada 2 - Centro", orden: 2 },
    { id: "stop_3", nombre: "Parada 3 - Plaza", orden: 3 },
    { id: "stop_4", nombre: "Parada 4 - Norte", orden: 4 }
];

const users = [
    { email: "empleado1@demo.com", clave: SEED_PASSWORD, nombre: "María García", rol: "usuario", parada: "stop_1" },
    { email: "empleado2@demo.com", clave: SEED_PASSWORD, nombre: "José Pinto", rol: "usuario", parada: "stop_2" },
    { email: "empleado3@demo.com", clave: SEED_PASSWORD, nombre: "Ana López", rol: "usuario", parada: "stop_4" },
    { email: "empleado4@demo.com", clave: SEED_PASSWORD, nombre: "Pedro Sola", rol: "usuario", parada: "stop_2" },
    { email: "conductor2@demo.com", clave: SEED_PASSWORD, nombre: "Raúl Driver", rol: "empleado_interno", parada: null }
];

async function seedData() {
    console.log("Iniciando inyección de datos Dummy en Firebase...");

    try {
        // 1. Crear paradas
        for (const stop of stops) {
            await setDoc(doc(db, "stops", stop.id), {
                nombre: stop.nombre,
                orden: stop.orden
            });
            console.log(`✅ Parada creada: ${stop.nombre}`);
        }

        // 2. Crear Usuarios (Auth + Firestore)
        for (const u of users) {
            try {
                const userCredential = await createUserWithEmailAndPassword(auth, u.email, u.clave);
                const uid = userCredential.user.uid;

                await setDoc(doc(db, "users", uid), {
                    nombre: u.nombre,
                    rol: u.rol,
                    email: u.email,
                    parada_reservada: u.parada
                });

                console.log(`✅ Usuario creado: ${u.nombre} (${u.rol})`);
            } catch (e) {
                console.log(`⚠️ No se pudo crear a ${u.nombre}. Posiblemente ya existe el correo. Mensaje: ${e.message}`);
            }
        }

        console.log("¡Terminado! Revisa tu aplicación web ahora.");
        process.exit(0);

    } catch (err) {
        console.error("Error global:", err);
        process.exit(1);
    }
}

seedData();
