import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { readFileSync } from 'fs';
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

// Lista local, fuera de Git (ver seed-users.example.json)
const personal = JSON.parse(readFileSync('./seed-users.local.json', 'utf8'));
const conductores = personal.filter(u => u.cargo === 'conductor').map(u => u.email);
const ayudantes = personal.filter(u => u.cargo === 'ayudante').map(u => u.email);

async function run() {
    console.log("Actualizando 'cargo' en la base de datos...");
    const snap = await getDocs(collection(db, 'users'));
    let actualizados = 0;

    for (const d of snap.docs) {
        const email = d.data().email || "";
        if (conductores.includes(email)) {
            await updateDoc(d.ref, { cargo: 'conductor' });
            actualizados++;
            console.log(`✅ ${email} clasificado como Conductor`);
        } else if (ayudantes.includes(email)) {
            await updateDoc(d.ref, { cargo: 'ayudante' });
            actualizados++;
            console.log(`✅ ${email} clasificado como Ayudante`);
        } else if (d.data().rol === 'empleado_interno' || d.data().rol === 'conductor') {
            // Default fallback para otros empleados internos viejos
            await updateDoc(d.ref, { cargo: 'conductor' });
            actualizados++;
            console.log(`✅ ${email} clasificado por defecto como Conductor`);
        }
    }

    console.log(`\n¡Actualización completada! ${actualizados} perfiles modificados.`);
    process.exit(0);
}

run();
