import admin from 'firebase-admin';
import { readFileSync } from 'fs';

const serviceAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function listAllUsers() {
    console.log('Listing all users in staging Firestore...');
    const snapshot = await db.collection('users').get();
    if (snapshot.empty) {
        console.log('No users found.');
    } else {
        snapshot.forEach(doc => {
            console.log(`${doc.id} =>`, doc.data());
        });
    }
    process.exit(0);
}

listAllUsers().catch(console.error);
