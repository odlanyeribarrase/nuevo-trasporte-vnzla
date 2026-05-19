import React, { useState, useEffect, useRef, useCallback } from 'react';
import { collection, onSnapshot, query, where, doc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Users, ChevronDown, ChevronRight, Bus, LogOut, Info, Map, List } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import RouteMap, { haversineKm } from '../components/RouteMap';

export default function EmployeeStaffView() {
    const { currentUser } = useAuth();
    const [routes, setRoutes] = useState([]);
    const [selectedRouteId, setSelectedRouteId] = useState(null);
    const [stops, setStops] = useState([]);
    const [users, setUsers] = useState([]);
    const [expandedStop, setExpandedStop] = useState(null);

    // GPS & map state
    const [viewMode, setViewMode] = useState('map');   // 'map' | 'list'
    const [gpsActive, setGpsActive] = useState(false);
    const [busPosition, setBusPosition] = useState(null);
    const [nextStopId, setNextStopId] = useState(null);
    const [gpsError, setGpsError] = useState(null);
    const watchRef = useRef(null);

    // ── Firestore listeners ─────────────────────────────────────────────
    useEffect(() => {
        const unsubscribeRoutes = onSnapshot(collection(db, 'routes'), (snapshot) => {
            const routesData = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            setRoutes(routesData);
            const assigned = routesData.find(
                r => r.conductor_id === currentUser.uid || r.ayudante_id === currentUser.uid
            );
            setSelectedRouteId(assigned ? assigned.id : null);
        });

        const unsubscribeStops = onSnapshot(collection(db, 'stops'), (snapshot) => {
            const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => (a.orden || 0) - (b.orden || 0));
            setStops(data);
        });

        const q = query(collection(db, 'users'), where('rol', '==', 'empleado'));
        const unsubscribeUsers = onSnapshot(q, (snapshot) => {
            setUsers(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        });

        return () => { unsubscribeRoutes(); unsubscribeStops(); unsubscribeUsers(); };
    }, []);

    // ── Nearest stop computation ────────────────────────────────────────
    useEffect(() => {
        if (!busPosition || !selectedRouteId) return;
        const candidates = stops.filter(s => s.routeId === selectedRouteId && s.lat && s.lng);
        if (!candidates.length) return;
        const nearest = candidates.reduce((prev, curr) =>
            haversineKm(busPosition.lat, busPosition.lng, curr.lat, curr.lng) <
            haversineKm(busPosition.lat, busPosition.lng, prev.lat, prev.lng) ? curr : prev
        );
        setNextStopId(nearest.id);
    }, [busPosition, stops, selectedRouteId]);

    // ── GPS tracking ────────────────────────────────────────────────────
    const startGPS = useCallback(() => {
        if (!navigator.geolocation) { setGpsError('Tu navegador no soporta GPS.'); return; }
        setGpsError(null);
        watchRef.current = navigator.geolocation.watchPosition(
            async (pos) => {
                const lat = pos.coords.latitude;
                const lng = pos.coords.longitude;
                setBusPosition({ lat, lng });
                if (selectedRouteId) {
                    try {
                        await updateDoc(doc(db, 'routes', selectedRouteId), {
                            bus_lat: lat, bus_lng: lng, bus_last_update: new Date()
                        });
                    } catch (e) { console.error('GPS write:', e); }
                }
            },
            (err) => setGpsError('No se pudo obtener GPS: ' + err.message),
            { enableHighAccuracy: true, maximumAge: 4000, timeout: 12000 }
        );
        setGpsActive(true);
    }, [selectedRouteId]);

    const stopGPS = useCallback(async () => {
        if (watchRef.current !== null) {
            navigator.geolocation.clearWatch(watchRef.current);
            watchRef.current = null;
        }
        setBusPosition(null); setNextStopId(null); setGpsActive(false);
        if (selectedRouteId) {
            try {
                await updateDoc(doc(db, 'routes', selectedRouteId), {
                    bus_lat: null, bus_lng: null, bus_last_update: null
                });
            } catch (e) { console.error(e); }
        }
    }, [selectedRouteId]);

    // Cleanup on unmount
    useEffect(() => () => {
        if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    }, []);

    // ── Helpers ─────────────────────────────────────────────────────────
    const handleLogout = async () => {
        try {
            await auth.signOut();
            window.location.href = '/login';
        } catch (e) {
            window.location.href = '/login';
        }
    };
    const toggleExpand = (id) => setExpandedStop(prev => prev === id ? null : id);
    const getPassengersForStop = (stopId) => users.filter(u => u.parada_reservada === stopId);

    const currentRouteStops = stops.filter(s => s.routeId === selectedRouteId);
    const totalPassengers = users.filter(u =>
        u.parada_reservada && currentRouteStops.map(s => s.id).includes(u.parada_reservada)
    ).length;
    const nextStop = stops.find(s => s.id === nextStopId);

    // ── Render ──────────────────────────────────────────────────────────
    return (
        <div className="animate-fade-in" style={{ backgroundColor: '#F9FAFB', minHeight: '100vh', paddingBottom: '3rem' }}>

            {/* Header */}
            <div className="glass-header" style={{ backgroundColor: 'var(--primary)', color: 'white', borderBottom: 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Bus size={28} />
                    <div>
                        <h2 style={{ fontSize: '1.25rem', marginBottom: '0.1rem', color: 'white' }}>Panel del Conductor</h2>
                        <p style={{ fontSize: '0.85rem', margin: 0, color: 'rgba(255,255,255,0.8)' }}>
                            {selectedRouteId
                                ? `En Curso • ${totalPassengers} Pasajeros`
                                : 'Esperando asignación...'}
                        </p>
                    </div>
                </div>
                <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', padding: '0.5rem' }}>
                    <LogOut size={22} />
                </button>
            </div>

            <div className="container" style={{ paddingTop: '1.25rem' }}>

                {/* ── No route assigned ── */}
                {!selectedRouteId ? (
                    <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
                        <Info size={48} color="var(--text-muted)" style={{ marginBottom: '1rem', opacity: 0.5, margin: '0 auto 1rem' }} />
                        <h3 style={{ color: 'var(--text-main)', marginBottom: '0.5rem' }}>Sin ruta asignada</h3>
                        <p style={{ color: 'var(--text-muted)', lineHeight: '1.5' }}>
                            Actualmente no tienes ninguna ruta asignada. Contacta a un administrador.
                        </p>
                    </div>
                ) : (
                    <div className="animate-fade-in">

                        {/* ── GPS bar ── */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>

                            <div className="view-tabs">
                                <button className={`view-tab ${viewMode === 'map' ? 'active' : ''}`} onClick={() => setViewMode('map')}>
                                    <Map size={14} /> Mapa
                                </button>
                                <button className={`view-tab ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
                                    <List size={14} /> Lista
                                </button>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span className={`gps-badge ${gpsActive ? 'active' : 'inactive'}`}>
                                    <span className="gps-dot" />
                                    {gpsActive ? 'GPS activo' : 'GPS inactivo'}
                                </span>
                                <button
                                    onClick={gpsActive ? stopGPS : startGPS}
                                    style={{
                                        padding: '0.4rem 1rem', borderRadius: '2rem', border: 'none',
                                        background: gpsActive ? '#FEE2E2' : 'var(--primary)',
                                        color: gpsActive ? '#991B1B' : 'white',
                                        fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer',
                                        fontFamily: 'Inter, sans-serif'
                                    }}>
                                    {gpsActive ? 'Detener GPS' : 'Iniciar GPS'}
                                </button>
                            </div>
                        </div>

                        {gpsError && (
                            <div style={{ background: '#FEF2F2', color: '#991B1B', padding: '0.6rem 1rem', borderRadius: '0.5rem', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                                ⚠️ {gpsError}
                            </div>
                        )}

                        {/* ── Next stop banner (map mode) ── */}
                        {viewMode === 'map' && nextStop && (
                            <div style={{
                                background: 'linear-gradient(135deg, #F59E0B, #D97706)',
                                color: 'white', borderRadius: '0.75rem', padding: '0.75rem 1.25rem',
                                marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.6rem',
                                boxShadow: '0 4px 12px rgba(217,119,6,0.35)'
                            }}>
                                <span style={{ fontSize: '1.25rem' }}>📍</span>
                                <div>
                                    <p style={{ margin: 0, fontSize: '0.7rem', color: 'rgba(255,255,255,0.85)', fontWeight: 600 }}>PRÓXIMA PARADA</p>
                                    <p style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'white' }}>{nextStop.nombre}</p>
                                </div>
                                {nextStop.hora_estimada && (
                                    <span style={{ marginLeft: 'auto', background: 'rgba(255,255,255,0.25)', padding: '0.2rem 0.6rem', borderRadius: '1rem', fontSize: '0.8rem', fontWeight: 700 }}>
                                        🕐 {nextStop.hora_estimada}
                                    </span>
                                )}
                            </div>
                        )}

                        {/* ── MAP VIEW ── */}
                        {viewMode === 'map' && (
                            <div style={{ marginBottom: '1rem' }}>
                                <RouteMap
                                    stops={currentRouteStops}
                                    busPosition={busPosition}
                                    nextStopId={nextStopId}
                                    height="400px"
                                    flyToPosition={busPosition}
                                />
                                {!gpsActive && (
                                    <p style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                        Activa el GPS para que el mapa muestre la posición del bus en tiempo real.
                                    </p>
                                )}
                            </div>
                        )}

                        {/* ── LIST VIEW ── */}
                        {viewMode === 'list' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {currentRouteStops.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                                        No hay paradas para esta ruta.
                                    </div>
                                ) : (
                                    currentRouteStops.map((stop, index) => {
                                        const passengers = getPassengersForStop(stop.id);
                                        const hasPassengers = passengers.length > 0;
                                        const isExpanded = expandedStop === stop.id;
                                        const isNext = stop.id === nextStopId;

                                        return (
                                            <div key={stop.id} className="card animate-slide-up" style={{
                                                padding: 0, overflow: 'hidden',
                                                borderLeft: isNext ? '4px solid #F59E0B' : hasPassengers ? '4px solid var(--secondary)' : '4px solid #E5E7EB',
                                                animationDelay: `${index * 0.05}s`
                                            }}>
                                                <div
                                                    onClick={() => hasPassengers && toggleExpand(stop.id)}
                                                    style={{
                                                        padding: '1.25rem 1.5rem', display: 'flex',
                                                        alignItems: 'center', justifyContent: 'space-between',
                                                        cursor: hasPassengers ? 'pointer' : 'default',
                                                        backgroundColor: isNext ? 'rgba(245,158,11,0.06)' : isExpanded ? 'rgba(0,0,0,0.02)' : 'transparent',
                                                        transition: 'background-color 0.2s'
                                                    }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                        <div style={{ opacity: hasPassengers ? 1 : 0.4 }}>
                                                            <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>#{index + 1}</span>
                                                                {stop.nombre}
                                                                {isNext && <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'white', background: '#F59E0B', padding: '0.15rem 0.5rem', borderRadius: '1rem' }}>Próxima</span>}
                                                                {stop.hora_estimada && (
                                                                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'white', backgroundColor: 'var(--secondary)', padding: '0.15rem 0.5rem', borderRadius: '1rem', boxShadow: '0 2px 4px rgba(5,150,105,.2)' }}>
                                                                        {stop.hora_estimada}
                                                                    </span>
                                                                )}
                                                            </h3>
                                                        </div>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                        {hasPassengers ? (
                                                            <>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#ECFDF5', color: '#059669', padding: '0.25rem 0.75rem', borderRadius: '1rem', fontSize: '0.875rem', fontWeight: 600 }}>
                                                                    <Users size={16} /> {passengers.length}
                                                                </div>
                                                                {isExpanded ? <ChevronDown size={20} color="var(--text-muted)" /> : <ChevronRight size={20} color="var(--text-muted)" />}
                                                            </>
                                                        ) : (
                                                            <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>0</div>
                                                        )}
                                                    </div>
                                                </div>
                                                {isExpanded && hasPassengers && (
                                                    <div style={{ padding: '0 1.5rem 1.25rem', borderTop: '1px solid var(--border)', backgroundColor: '#F9FAFB' }}>
                                                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '1rem 0 0.5rem', fontWeight: 600 }}>PASAJEROS QUE BAJAN AQUÍ:</p>
                                                        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                                                            {passengers.map(p => (
                                                                <li key={p.id} style={{ padding: '0.75rem 0', borderBottom: '1px dashed #E5E7EB', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                    <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: 'var(--secondary)' }} />
                                                                    {p.nombre}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
