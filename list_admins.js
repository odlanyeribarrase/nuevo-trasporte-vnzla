import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import 'dotenv/config';

// Usa el service account de producción
const serviceAccount = JSON.parse(readFileSync('./prod-service-account.json', 'utf8'));

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const authAdmin = admin.auth();

async function listAdmins() {
    console.log('\n🔍 Buscando usuarios con rol "admin" en Firestore...\n');
    
    const snapshot = await db.collection('users').where('rol', '==', 'admin').get();
    
    if (snapshot.empty) {
        console.log('⚠️  No se encontró ningún usuario con rol "admin" en Firestore.');
        console.log('   Verifica en Firebase Console → Firestore → colección "users".');
        process.exit(0);
    }

    const admins = [];
    for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        // Intentar obtener el email de Auth si no está en Firestore
        let email = data.email || '(sin email en Firestore)';
        try {
            const authUser = await authAdmin.getUser(docSnap.id);
            email = authUser.email;
        } catch (_) {}

        admins.push({ uid: docSnap.id, nombre: data.nombre, email });
        console.log(`✅ Admin encontrado:`);
        console.log(`   Nombre : ${data.nombre || '(sin nombre)'}`);
        console.log(`   Email  : ${email}`);
        console.log(`   UID    : ${docSnap.id}`);
        console.log('');
    }

    // Solo resetea la contraseña si se define NEW_ADMIN_PASSWORD
    const NEW_PASSWORD = process.env.NEW_ADMIN_PASSWORD;
    if (!NEW_PASSWORD) {
        console.log('NEW_ADMIN_PASSWORD no está definida: no se modificó ninguna contraseña.');
        process.exit(0);
    }
    console.log('\n🔑 Reseteando contraseña de todos los admins...');
    for (const a of admins) {
        try {
            await authAdmin.updateUser(a.uid, { password: NEW_PASSWORD });
            console.log(`   ✅ Contraseña actualizada para ${a.email}`);
        } catch (err) {
            console.log(`   ❌ Error con ${a.email}: ${err.message}`);
        }
    }

    console.log('\n📋 RESUMEN DE ACCESO ADMIN:');
    for (const a of admins) {
        console.log(`   Email    : ${a.email}`);
        console.log(`   URL      : http://localhost:5174/login`);
        console.log('');
    }

    process.exit(0);
}

listAdmins().catch(err => {
    console.error('Error crítico:', err.message);
    process.exit(1);
});
