// Script de recuperación de acceso admin - proyecto STAGING (entorno de desarrollo)
import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import 'dotenv/config';

const serviceAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const auth = admin.auth();

const NEW_PASSWORD = process.env.STAGING_ADMIN_PASSWORD;
if (!NEW_PASSWORD) {
    console.error('Falta la variable STAGING_ADMIN_PASSWORD en el .env');
    process.exit(1);
}

async function resetAdmin() {
    const snap = await db.collection('users').where('rol', '==', 'admin').get();

    if (snap.empty) { console.log('No hay admins en staging.'); process.exit(0); }

    for (const d of snap.docs) {
        const { nombre, email } = d.data();
        try {
            const authUser = await auth.getUserByEmail(email);
            await auth.updateUser(authUser.uid, { password: NEW_PASSWORD });
            console.log(`✅ ${nombre} — ${email} → contraseña reseteada`);
        } catch (e) {
            console.log(`❌ Error con ${email}: ${e.message}`);
        }
    }
    process.exit(0);
}

resetAdmin().catch(e => { console.error(e); process.exit(1); });
