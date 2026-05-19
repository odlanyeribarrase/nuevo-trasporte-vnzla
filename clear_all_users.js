import admin from 'firebase-admin';
import { readFileSync } from 'fs';

const env = process.argv[2] || 'prod';
const serviceAccountFile = env === 'staging' ? './staging-service-account.json' : './prod-service-account.json';

try {
    const account = JSON.parse(readFileSync(serviceAccountFile, 'utf8'));
    admin.initializeApp({
        credential: admin.credential.cert(account)
    });
} catch (e) {
    console.error(`Error cargando los credenciales para ${env}:`, e.message);
    process.exit(1);
}

const auth = admin.auth();
const db = admin.firestore();

async function clearUsers() {
    console.log(`--- Iniciando borrado masivo de Usuarios en entorno: ${env.toUpperCase()} ---`);
    try {
        // 1. Borrar de Authentication (para permitir usar los mismos emails nuevamente)
        console.log("1. Borrando usuarios de Authentication...");
        let nextPageToken;
        let deletedAuthUsers = 0;
        do {
            const listUsersResult = await auth.listUsers(1000, nextPageToken);
            const uids = listUsersResult.users.map(u => u.uid);
            
            if (uids.length > 0) {
                const deleteResult = await auth.deleteUsers(uids);
                deletedAuthUsers += deleteResult.successCount;
                if (deleteResult.failureCount > 0) {
                    console.error(`⚠️ Hubo fallos al borrar ${deleteResult.failureCount} usuarios.`);
                    deleteResult.errors.forEach(err => console.error(err.error.message));
                }
            }
            nextPageToken = listUsersResult.pageToken;
        } while (nextPageToken);
        
        console.log(`✅ ${deletedAuthUsers} usuarios borrados de Authentication.`);

        // 2. Borrar de Firestore (limpiar los perfiles y datos relacionados en la app)
        console.log("2. Borrando documentos de la colección 'users' en Firestore...");
        const usersSnapshot = await db.collection('users').get();
        let deletedDocs = 0;
        const batchArray = [db.batch()];
        let operationCounter = 0;
        let batchIndex = 0;

        usersSnapshot.forEach(doc => {
            batchArray[batchIndex].delete(doc.ref);
            operationCounter++;
            deletedDocs++;

            if (operationCounter === 490) { // Firestore permite hasta 500 operaciones por batch
                batchArray.push(db.batch());
                batchIndex++;
                operationCounter = 0;
            }
        });

        // Ejecutar todos los batches
        for (const batch of batchArray) {
            await batch.commit();
        }
        console.log(`✅ ${deletedDocs} documentos borrados de Firestore.`);

        console.log("\n¡Proceso de reseteo completado exitosamente! Ahora la data de usuarios está en 0.");
        process.exit(0);

    } catch (error) {
        console.error('Error crítico durante el borrado:', error);
        process.exit(1);
    }
}

clearUsers();
