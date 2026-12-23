import admin from 'firebase-admin';
import { readFileSync, writeFileSync } from 'fs';
import 'dotenv/config';

const targetPassword = process.env.SEED_PASSWORD;
if (!targetPassword) {
    console.error('Falta la variable SEED_PASSWORD en el .env');
    process.exit(1);
}

// Cargar credenciales
const stagingAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));

// Inicializar app
const stagingApp = admin.initializeApp({
    credential: admin.credential.cert(stagingAccount)
});

const stagingAuth = stagingApp.auth();

async function setDefaultPassword() {
    console.log('--- Iniciando actualización de contraseñas en Pruebas ---');
    let nextPageToken;
    let count = 0;

    do {
        const listUsersResult = await stagingAuth.listUsers(1000, nextPageToken);

        for (const userRecord of listUsersResult.users) {
            try {
                await stagingAuth.updateUser(userRecord.uid, {
                    password: targetPassword
                });
                count++;
                console.log(`Contraseña actualizada para: ${userRecord.email}`);
            } catch (error) {
                console.error(`Error actualizando contraseña para ${userRecord.email}`, error);
            }
        }

        nextPageToken = listUsersResult.pageToken;
    } while (nextPageToken);

    console.log(`✅ ${count} usuarios actualizados con la contraseña por defecto.`);
    process.exit(0);
}

setDefaultPassword();
