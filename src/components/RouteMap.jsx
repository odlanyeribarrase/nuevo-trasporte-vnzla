import React, { useEffect, useState } from 'react';
import {
    MapContainer, TileLayer, Marker, Polyline,
    Popup, ZoomControl, useMapEvents, useMap
} from 'react-leaflet';
import L from 'leaflet';

// ── Fix Leaflet default icon paths broken by Vite bundler ──────────────
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// ── Custom icon factories ──────────────────────────────────────────────
const mkStopIcon = (num, isSelected, isNext) => L.divIcon({
    className: '',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -20],
    html: `<div style="
        width:34px;height:34px;border-radius:50%;
        background:${isSelected ? '#4F46E5' : isNext ? '#F59E0B' : '#fff'};
        border:3px solid ${isSelected ? '#3730A3' : isNext ? '#D97706' : '#4F46E5'};
        display:flex;align-items:center;justify-content:center;
        font-weight:700;font-size:12px;font-family:Inter,sans-serif;
        color:${isSelected || isNext ? '#fff' : '#4F46E5'};
        box-shadow:0 2px 8px rgba(0,0,0,.25);">
        ${num}
    </div>`,
});

const mkBusIcon = () => L.divIcon({
    className: '',
    iconSize: [46, 46],
    iconAnchor: [23, 23],
    popupAnchor: [0, -26],
    html: `<div class="bus-icon-div" style="
        width:46px;height:46px;border-radius:50%;
        background:#059669;border:3px solid #047857;
        display:flex;align-items:center;justify-content:center;
        font-size:22px;box-shadow:0 2px 8px rgba(0,0,0,.3);
        transition: all 3s linear;">
        🚌
    </div>`,
});

const mkUserIcon = () => L.divIcon({
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<div style="
        width:18px;height:18px;border-radius:50%;
        background:#3B82F6;border:3px solid #fff;
        box-shadow:0 0 0 4px rgba(59,130,246,.3),0 2px 6px rgba(0,0,0,.3);">
    </div>`,
});

const mkPickerIcon = () => L.divIcon({
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="
        width:32px;height:32px;border-radius:50%;
        background:#EF4444;border:3px solid #DC2626;
        display:flex;align-items:center;justify-content:center;
        font-size:16px;box-shadow:0 2px 8px rgba(0,0,0,.3);">
        📍
    </div>`,
});

// ── Sub-components ─────────────────────────────────────────────────────
function MapClickHandler({ onMapClick }) {
    useMapEvents({ click: (e) => onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
    return null;
}

function FlyTo({ position }) {
    const map = useMap();
    useEffect(() => {
        if (position) map.flyTo([position.lat, position.lng], 15, { duration: 1.2 });
    }, [position?.lat, position?.lng]);
    return null;
}

// ── Haversine distance (km) ────────────────────────────────────────────
export function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371, toRad = d => d * Math.PI / 180;
    const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Main component ─────────────────────────────────────────────────────
/**
 * @param {object[]}  stops          - stop objects with lat, lng, nombre, orden, id
 * @param {object}    busPosition    - { lat, lng } live bus
 * @param {object}    userPosition   - { lat, lng } passenger's device
 * @param {string}    selectedStopId - passenger's reserved stop id
 * @param {string}    nextStopId     - driver's next stop id (highlighted in amber)
 * @param {function}  onMapClick     - admin picker callback (receives { lat, lng })
 * @param {object}    clickedPosition- admin's last clicked { lat, lng }
 * @param {string}    height         - CSS height string (default '360px')
 * @param {object}    flyToPosition  - { lat, lng } to animate the map to
 */
export default function RouteMap({
    stops = [],
    busPosition = null,
    userPosition = null,
    selectedStopId = null,
    nextStopId = null,
    onMapClick = null,
    clickedPosition = null,
    height = '360px',
    flyToPosition = null,
}) {
    const [routeLine, setRouteLine] = useState([]);
    const [loadingRoute, setLoadingRoute] = useState(false);

    const sorted = [...stops]
        .filter(s => s.lat && s.lng)
        .sort((a, b) => (a.orden || 0) - (b.orden || 0));

    // ── Fetch OSRM road route ──────────────────────────────────────────
    useEffect(() => {
        if (sorted.length < 2) { setRouteLine([]); return; }
        setLoadingRoute(true);
        const token = import.meta.env.VITE_MAPBOX_TOKEN;
        const coords = sorted.map(s => `${s.lng},${s.lat}`).join(';');
        
        // Usamos la API de Direcciones de Mapbox para un trazado perfecto
        fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?geometries=geojson&access_token=${token}`)
            .then(r => r.json())
            .then(data => {
                if (data.routes?.[0]) {
                    setRouteLine(data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]));
                } else {
                    setRouteLine(sorted.map(s => [s.lat, s.lng]));
                }
            })
            .catch(() => setRouteLine(sorted.map(s => [s.lat, s.lng])))
            .finally(() => setLoadingRoute(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sorted.map(s => `${s.id}${s.lat}${s.lng}`).join()]);

    // ── Map center ────────────────────────────────────────────────────
    let center = [10.48, -66.88]; // Caracas fallback
    if (sorted.length) {
        center = [
            sorted.reduce((s, p) => s + p.lat, 0) / sorted.length,
            sorted.reduce((s, p) => s + p.lng, 0) / sorted.length,
        ];
    } else if (busPosition?.lat) center = [busPosition.lat, busPosition.lng];
    else if (userPosition?.lat) center = [userPosition.lat, userPosition.lng];
    else if (clickedPosition?.lat) center = [clickedPosition.lat, clickedPosition.lng];

    // ── No coords yet and not admin picker ───────────────────────────
    const noData = sorted.length === 0 && !busPosition && !userPosition && !onMapClick;
    if (noData) {
        return (
            <div style={{
                height, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                background: '#F9FAFB', borderRadius: '12px',
                border: '2px dashed #D1D5DB', gap: '0.5rem'
            }}>
                <span style={{ fontSize: '2.5rem' }}>🗺️</span>
                <p style={{ color: '#6B7280', fontSize: '0.875rem', textAlign: 'center', padding: '0 1.5rem', margin: 0 }}>
                    Las paradas aún no tienen coordenadas GPS.<br />
                    El Admin debe configurarlas en el panel de administración.
                </p>
            </div>
        );
    }

    return (
        <div className="map-wrapper" style={{ position: 'relative', height }}>
            {loadingRoute && (
                <div style={{
                    position: 'absolute', top: 8, right: 8, zIndex: 1000,
                    background: 'rgba(255,255,255,.92)', padding: '3px 10px',
                    borderRadius: '20px', fontSize: '0.75rem', color: '#6B7280',
                    boxShadow: '0 1px 4px rgba(0,0,0,.15)'
                }}>
                    Calculando ruta...
                </div>
            )}

            <MapContainer center={center} zoom={sorted.length ? 13 : 12}
                style={{ height: '100%', width: '100%' }} zoomControl={false}>

                <TileLayer
                    attribution='&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a>'
                    url={`https://api.mapbox.com/styles/v1/mapbox/streets-v11/tiles/{z}/{x}/{y}?access_token=${import.meta.env.VITE_MAPBOX_TOKEN}`}
                />
                <ZoomControl position="bottomright" />

                {/* Road polyline */}
                {routeLine.length > 1 && (
                    <Polyline positions={routeLine} color="#4F46E5" weight={4} opacity={0.75} />
                )}

                {/* Stop markers */}
                {sorted.map((stop, i) => (
                    <Marker key={stop.id} position={[stop.lat, stop.lng]}
                        icon={mkStopIcon(i + 1, stop.id === selectedStopId, stop.id === nextStopId)}>
                        <Popup>
                            <strong>#{i + 1} — {stop.nombre}</strong>
                            {stop.hora_estimada && <><br /><small>🕐 {stop.hora_estimada}</small></>}
                            {stop.id === selectedStopId && <><br /><small style={{ color: '#4F46E5' }}>📌 Tu parada</small></>}
                            {stop.id === nextStopId && <><br /><small style={{ color: '#D97706' }}>⬆️ Próxima parada</small></>}
                        </Popup>
                    </Marker>
                ))}

                {/* Live bus */}
                {busPosition?.lat && (
                    <Marker position={[busPosition.lat, busPosition.lng]} icon={mkBusIcon()}>
                        <Popup><strong>🚌 Bus en camino</strong></Popup>
                    </Marker>
                )}

                {/* User position */}
                {userPosition?.lat && (
                    <Marker position={[userPosition.lat, userPosition.lng]} icon={mkUserIcon()}>
                        <Popup>📍 Tu ubicación</Popup>
                    </Marker>
                )}

                {/* Admin click marker */}
                {clickedPosition?.lat && (
                    <Marker position={[clickedPosition.lat, clickedPosition.lng]} icon={mkPickerIcon()}>
                        <Popup>Coordenadas seleccionadas</Popup>
                    </Marker>
                )}

                {onMapClick && <MapClickHandler onMapClick={onMapClick} />}
                {flyToPosition?.lat && <FlyTo position={flyToPosition} />}
            </MapContainer>
        </div>
    );
}
