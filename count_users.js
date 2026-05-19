import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";
import 'dotenv/config';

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

async function countUsers() {
    try {
        const querySnapshot = await getDocs(collection(db, "users"));
        let usuariosList = [];
        let empleadosList = [];

        querySnapshot.forEach((doc) => {
            const data = doc.data();
            const userInfo = `- ${data.nombre} (${data.email}) [Rol: ${data.rol}]`;
            console.log(userInfo);

            if (data.rol === 'usuario' || data.rol === 'empleado') {
                usuariosList.push(userInfo);
            } else if (data.rol === 'empleado_interno' || data.rol === 'conductor') {
                empleadosList.push(userInfo);
            }
        });

        console.log("\n=== PASAJEROS REGISTRADOS (Usuarios) ===");
        if (usuariosList.length === 0) console.log("Ninguno");
        else usuariosList.forEach(u => console.log(u));
        console.log(`\nTotal Pasajeros: ${usuariosList.length}`);

        console.log("\n=== PERSONAL DE LA EMPRESA (Choferes/Ayudantes) ===");
        if (empleadosList.length === 0) console.log("Ninguno");
        else empleadosList.forEach(e => console.log(e));
        console.log(`\nTotal Empleados: ${empleadosList.length}`);
        console.log("\n===========================\n");

        process.exit(0);
    } catch (err) {
        console.error("Error al consultar:", err);
        process.exit(1);
    }
}

countUsers();
