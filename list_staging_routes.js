import admin from 'firebase-admin';
import { readFileSync } from 'fs';

const serviceAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function listRoutes() {
    console.log('Listing all routes in staging Firestore...');
    const snapshot = await db.collection('routes').get();
    if (snapshot.empty) {
        console.log('No routes found.');
    } else {
        snapshot.forEach(doc => {
            console.log(`${doc.id} =>`, doc.data());
        });
    }
    process.exit(0);
}

listRoutes().catch(console.error);
