import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import fetch from 'node-fetch';

const serviceAccount = JSON.parse(readFileSync('./staging-service-account.json', 'utf8'));
const MAPBOX_TOKEN = process.env.VITE_MAPBOX_TOKEN || 'YOUR_MAPBOX_TOKEN';

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function simulateRealRoute(routeName) {
    console.log(`--- INICIANDO SIMULACIÓN MAPBOX: ${routeName} ---`);
    
    const routesSnap = await db.collection('routes').where('nombre', '==', routeName).get();
    if (routesSnap.empty) { console.error('❌ Ruta no encontrada'); process.exit(1); }
    const routeDoc = routesSnap.docs[0];
    const routeId = routeDoc.id;

    const stopsSnap = await db.collection('stops').where('routeId', '==', routeId).get();
    const stops = stopsSnap.docs.map(d => d.data()).sort((a, b) => (a.orden || 0) - (b.orden || 0));

    if (stops.length < 2) { console.error('❌ Necesitas al menos 2 paradas'); process.exit(1); }

    const coords = stops.map(s => `${s.lng},${s.lat}`).join(';');
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?geometries=geojson&access_token=${MAPBOX_TOKEN}`;
    
    const response = await fetch(url);
    const data = await response.json();
    
    if (!data.routes?.[0]) { console.error('❌ No se pudo calcular la ruta'); process.exit(1); }

    const fullPath = data.routes[0].geometry.coordinates;
    console.log(`--- RECORRIDO CALCULADO: ${fullPath.length} puntos de navegación ---`);

    for (let i = 0; i < fullPath.length; i++) {
        const [lng, lat] = fullPath[i];
        
        await db.collection('routes').doc(routeId).update({
            bus_lat: lat,
            bus_lng: lng,
            bus_last_update: admin.firestore.FieldValue.serverTimestamp(),
            bus_status: 'en_camino',
            conductor_nombre: 'Unidad Mapbox #01'
        });

        // Movimiento rápido cada 1 segundo para ver la fluidez
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (i % 10 === 0) console.log(`[GPS] Avanzando... (${i}/${fullPath.length})`);
    }

    console.log('--- RECORRIDO FINALIZADO ---');
    process.exit(0);
}

// Ejecutamos la simulación para la ruta que tienes activa
simulateRealRoute('Baruta - La Guaira ').catch(console.error);
