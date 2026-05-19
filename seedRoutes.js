import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";
import 'dotenv/config';

// Tomamos las credenciales desde el .env
const firebaseConfig = {
    apiKey: process.env.VITE_FIREBASE_API_KEY,
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Data de Rutas con Horarios y Conductores Fijos
const routes = [
    {
        id: "route_1",
        nombre: "Baruta - Chacaito",
        hora_inicio: "07:00 AM",
        conductor_id: "conductor_fijo_1",
        conductor_nombre: "Raúl Driver"
    },
    {
        id: "route_2",
        nombre: "Baruta - Hatillo",
        hora_inicio: "08:15 AM",
        conductor_id: "conductor_fijo_2",
        conductor_nombre: "Luis Driver"
    }
];

// Data de Paradas Vinculadas con Horas Estimadas
const stops = [
    // Ruta 1: Baruta - Chacaito
    { id: "stop_r1_1", routeId: "route_1", nombre: "Plaza Baruta", orden: 1, hora_estimada: "07:00 AM" },
    { id: "stop_r1_2", routeId: "route_1", nombre: "Concresa", orden: 2, hora_estimada: "07:15 AM" },
    { id: "stop_r1_3", routeId: "route_1", nombre: "Santa Fe", orden: 3, hora_estimada: "07:25 AM" },
    { id: "stop_r1_4", routeId: "route_1", nombre: "Las Mercedes", orden: 4, hora_estimada: "07:40 AM" },
    { id: "stop_r1_5", routeId: "route_1", nombre: "Chacaito", orden: 5, hora_estimada: "08:00 AM" },

    // Ruta 2: Baruta - Hatillo
    { id: "stop_r2_1", routeId: "route_2", nombre: "Plaza Baruta", orden: 1, hora_estimada: "08:15 AM" },
    { id: "stop_r2_2", routeId: "route_2", nombre: "Mc Donald Trinidad", orden: 2, hora_estimada: "08:30 AM" },
    { id: "stop_r2_3", routeId: "route_2", nombre: "La Boyera", orden: 3, hora_estimada: "08:45 AM" },
    { id: "stop_r2_4", routeId: "route_2", nombre: "El Hatillo", orden: 4, hora_estimada: "09:00 AM" }
];

async function seedRoutesData() {
    console.log("Iniciando inyección de configuración Multi-Ruta...");

    try {
        // 1. Crear las Rutas con horarios y conductores base
        for (const route of routes) {
            await setDoc(doc(db, "routes", route.id), {
                nombre: route.nombre,
                hora_inicio: route.hora_inicio,
                conductor_id: route.conductor_id,
                conductor_nombre: route.conductor_nombre
            });
            console.log(`✅ Ruta creada: ${route.nombre}`);
        }

        // 2. Crear las Paradas vinculadas a su Ruta con horas estimadas
        for (const stop of stops) {
            await setDoc(doc(db, "stops", stop.id), {
                routeId: stop.routeId,
                nombre: stop.nombre,
                orden: stop.orden,
                hora_estimada: stop.hora_estimada
            });
            console.log(`✅ Parada agregada a ${stop.routeId}: ${stop.nombre} - ${stop.hora_estimada}`);
        }

        console.log("¡Terminado! Revisa tu aplicación web ahora.");
        process.exit(0);

    } catch (err) {
        console.error("Error global:", err);
        process.exit(1);
    }
}

seedRoutesData();
