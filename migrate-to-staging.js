import admin from 'firebase-admin';
import { readFileSync, writeFileSync } from 'fs';

// Cargar credenciales
const prodAccount = JSON.parse(readFileSync('./prod-service-account.json', 'utf8'));
const stagingAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));

// Inicializar apps
const prodApp = admin.initializeApp({
    credential: admin.credential.cert(prodAccount)
}, 'prod');

const stagingApp = admin.initializeApp({
    credential: admin.credential.cert(stagingAccount)
}, 'staging');

const prodAuth = prodApp.auth();
const stagingAuth = stagingApp.auth();
const prodDb = prodApp.firestore();
const stagingDb = stagingApp.firestore();

async function migrateUsers() {
    console.log('--- Iniciando migración de Usuarios ---');
    let nextPageToken;
    let count = 0;

    do {
        const listUsersResult = await prodAuth.listUsers(1000, nextPageToken);

        // Preparar usuarios para importación
        const usersToImport = listUsersResult.users.map(userRecord => {
            const user = {
                uid: userRecord.uid,
                email: userRecord.email,
                emailVerified: userRecord.emailVerified,
                displayName: userRecord.displayName,
                photoURL: userRecord.photoURL,
                phoneNumber: userRecord.phoneNumber,
                disabled: userRecord.disabled,
                metadata: {
                    creationTime: userRecord.metadata.creationTime,
                    lastSignInTime: userRecord.metadata.lastSignInTime,
                },
            };

            // Añadir la contraseña si existe (se necesitaría password hash, que Firebase Admin no lo exporta de forma fácil sin config extra,
            // para entornos de staging a menudo los desarrolladores simplemente re-crean las contraseñas o usan auth de prueba)
            // En este caso como ambos son de Firebase, importarlos solo por UID mantendrá su acceso de datos, pero la contraseña se pierde
            // Para poder copiar TODO (incluyendo hashes de contraseñas), tenemos que exportar con auth:export de firebase-tools

            return user;
        });

        try {
            if (usersToImport.length > 0) {
                const importResult = await stagingAuth.importUsers(usersToImport);
                count += usersToImport.length;
                importResult.errors.forEach(err => console.error(err.error.message));
            }
        } catch (error) {
            console.error('Error importando lote de usuarios', error);
        }

        nextPageToken = listUsersResult.pageToken;
    } while (nextPageToken);

    console.log(`✅ ${count} usuarios migrados.`);
}

async function exportUsersToJSON() {
    // Usaremos firebase-auth-export alternativo guardando por comando
    console.log('--- Recomendación para Usuarios ---');
    console.log('Para migrar los usuarios con sus contraseñas exactas, utiliza los comandos de firebase-tools desde tu terminal local:');
    console.log('1. npx firebase auth:export users.json --project vnzla-transporte');
    console.log('2. npx firebase auth:import users.json --project vnzla-transporte-pruebas');
}

async function migrateCollection(collectionName) {
    console.log(`--- Migrando colección: ${collectionName} ---`);
    const snapshot = await prodDb.collection(collectionName).get();
    let count = 0;

    const batchArray = [];
    batchArray.push(stagingDb.batch());
    let operationCounter = 0;
    let batchIndex = 0;

    snapshot.forEach(doc => {
        const docRef = stagingDb.collection(collectionName).doc(doc.id);
        batchArray[batchIndex].set(docRef, doc.data());

        operationCounter++;
        count++;

        if (operationCounter === 490) { // Firestore batch limit is 500
            batchArray.push(stagingDb.batch());
            batchIndex++;
            operationCounter = 0;
        }
    });

    for (const batch of batchArray) {
        await batch.commit();
    }

    console.log(`✅ ${count} documentos migrados de ${collectionName}.`);
}

async function runMigration() {
    try {
        // Migrar colecciones principales
        await migrateCollection('users');
        await migrateCollection('vehicles');
        await migrateCollection('routes');
        await migrateCollection('assignments'); // Asumiendo nombres de colecciones.
        // Si tienes otras colecciones, agrégalas aquí.

        console.log('\n✅ Migración de base de datos Firestore completada.');

        await exportUsersToJSON();

        process.exit(0);
    } catch (error) {
        console.error('Error durante la migración:', error);
        process.exit(1);
    }
}

runMigration();
