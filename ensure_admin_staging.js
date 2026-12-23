import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import 'dotenv/config';

const serviceAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const auth = admin.auth();

const ADMIN_EMAIL = process.env.STAGING_ADMIN_EMAIL;
if (!ADMIN_EMAIL) {
    console.error('Falta la variable STAGING_ADMIN_EMAIL en el .env');
    process.exit(1);
}
const ADMIN_PASSWORD = process.env.STAGING_ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
    console.error('Falta la variable STAGING_ADMIN_PASSWORD en el .env');
    process.exit(1);
}
const ADMIN_NAME = 'Administrador Staging';

async function ensureAdmin() {
    console.log(`Checking for admin: ${ADMIN_EMAIL}`);
    let uid;
    try {
        const userRecord = await auth.getUserByEmail(ADMIN_EMAIL);
        uid = userRecord.uid;
        console.log(`User exists in Auth with UID: ${uid}. Updating password...`);
        await auth.updateUser(uid, { password: ADMIN_PASSWORD });
    } catch (error) {
        if (error.code === 'auth/user-not-found') {
            console.log('User not found in Auth. Creating...');
            const userRecord = await auth.createUser({
                email: ADMIN_EMAIL,
                password: ADMIN_PASSWORD,
                displayName: ADMIN_NAME
            });
            uid = userRecord.uid;
            console.log(`User created with UID: ${uid}`);
        } else {
            throw error;
        }
    }

    console.log('Ensuring user record in Firestore...');
    await db.collection('users').doc(uid).set({
        nombre: ADMIN_NAME,
        email: ADMIN_EMAIL,
        rol: 'admin'
    }, { merge: true });

    console.log('\nSUCCESS!');
    console.log(`Email: ${ADMIN_EMAIL}`);
    process.exit(0);
}

ensureAdmin().catch(err => {
    console.error('FAILED:', err);
    process.exit(1);
});
