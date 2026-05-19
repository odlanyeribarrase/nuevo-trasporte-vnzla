import React, { useState, useEffect, useRef, useCallback } from 'react';
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { MapPin, CheckCircle, Navigation, LogOut, Map, List, LocateFixed } from 'lucide-react';
import RouteMap, { haversineKm } from '../components/RouteMap';

export default function UserPassengerView() {
    const { currentUser } = useAuth();
    const [routes, setRoutes] = useState([]);
    const [stops, setStops] = useState([]);
    const [selectedRouteId, setSelectedRouteId] = useState(null);
    const [selectedStopId, setSelectedStopId] = useState(currentUser?.parada_reservada || null);
    const [busPosition, setBusPosition] = useState(null);
    const [userPosition, setUserPosition] = useState(null);
    const [viewMode, setViewMode] = useState('map');  // 'map' | 'list'
    const [locating, setLocating] = useState(false);
    const watchRef = useRef(null);

    // ── Firestore listeners ─────────────────────────────────────────────
    useEffect(() => {
        const unsubRoutes = onSnapshot(collection(db, 'routes'), (snapshot) => {
            setRoutes(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        const unsubStops = onSnapshot(collection(db, 'stops'), (snapshot) => {
            const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => (a.orden || 0) - (b.orden || 0));
            setStops(data);
        });
        const unsubUser = onSnapshot(doc(db, 'users', currentUser.uid), (snap) => {
            if (snap.exists()) setSelectedStopId(snap.data().parada_reservada || null);
        });
        return () => { unsubRoutes(); unsubStops(); unsubUser(); };
    }, [currentUser]);

    // ── Live bus position from route doc ────────────────────────────────
    useEffect(() => {
        if (!selectedRouteId) { setBusPosition(null); return; }
        const unsubRoute = onSnapshot(doc(db, 'routes', selectedRouteId), (snap) => {
            if (snap.exists()) {
                const d = snap.data();
                setBusPosition(d.bus_lat && d.bus_lng ? { lat: d.bus_lat, lng: d.bus_lng } : null);
            }
        });
        return () => unsubRoute();
    }, [selectedRouteId]);

    // ── Cleanup user watch on unmount ───────────────────────────────────
    useEffect(() => () => {
        if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    }, []);

    // ── Handlers ────────────────────────────────────────────────────────
    const handleSelectStop = async (stopId, routeId) => {
        try {
            await updateDoc(doc(db, 'users', currentUser.uid), {
                parada_reservada: stopId,
                ruta_seleccionada: routeId
            });
        } catch (error) {
            console.error('Error al reservar parada:', error);
            alert('No se pudo guardar la reserva. Asegúrate de tener conexión.');
        }
    };

    const handleLocateMe = useCallback(() => {
        if (!navigator.geolocation) return;
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setUserPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                setLocating(false);
            },
            () => setLocating(false),
            { enableHighAccuracy: true }
        );
    }, []);

    const handleLogout = async () => {
        try {
            await auth.signOut();
            window.location.href = '/login';
        } catch (e) {
            window.location.href = '/login';
        }
    };

    // ── Computed values ──────────────────────────────────────────────────
    const currentRouteStops = stops.filter(s => s.routeId === selectedRouteId);
    const myStop = stops.find(s => s.id === selectedStopId);

    // ETA estimate: distance bus → reserved stop  (rough: 30 km/h avg in city)
    const etaMinutes = (() => {
        if (!busPosition || !myStop?.lat) return null;
        const km = haversineKm(busPosition.lat, busPosition.lng, myStop.lat, myStop.lng);
        return Math.round((km / 30) * 60);
    })();

    // ── Render ──────────────────────────────────────────────────────────
    return (
        <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>

            {/* Header */}
            <div className="glass-header">
                <div>
                    <h2 style={{ fontSize: '1.25rem', marginBottom: '0.1rem' }}>Hola, {currentUser.nombre || 'Compañero'}</h2>
                    <p style={{ fontSize: '0.85rem', margin: 0 }}>¿Dónde te bajas hoy?</p>
                </div>
                <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.5rem' }}>
                    <LogOut size={22} />
                </button>
            </div>

            <div className="container" style={{ paddingTop: '1.5rem' }}>

                {/* ── ROUTE SELECTOR ── */}
                {!selectedRouteId ? (
                    <div className="animate-slide-up">
                        <h3 style={{ fontSize: '1rem', color: 'var(--text-muted)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Navigation size={18} /> Selecciona tu ruta hoy
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {routes.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No hay rutas configuradas.</div>
                            ) : (
                                routes.filter(r => r.nombre?.trim()).map((route, index) => {
                                    const routeStops = stops.filter(s => s.routeId === route.id);
                                    const lastStop = routeStops.length
                                        ? routeStops.reduce((p, c) => (p.orden > c.orden ? p : c))
                                        : null;
                                    return (
                                        <div key={route.id} className="card"
                                            style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', animationDelay: `${index * 0.1}s`, transition: 'all 0.2s' }}
                                            onClick={() => setSelectedRouteId(route.id)}>
                                            <div>
                                                <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--primary)' }}>{route.nombre}</h3>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                                                    {route.hora_inicio && (
                                                        <span style={{ fontSize: '0.8rem', color: 'var(--secondary)', fontWeight: 600, backgroundColor: 'rgba(5,150,105,.1)', padding: '0.15rem 0.5rem', borderRadius: '1rem' }}>
                                                            ⏱️ Inicio {route.hora_inicio}
                                                        </span>
                                                    )}
                                                    {lastStop?.hora_estimada && (
                                                        <span style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 600, backgroundColor: 'rgba(239,68,68,.1)', padding: '0.15rem 0.5rem', borderRadius: '1rem' }}>
                                                            🏁 Finalización {lastStop.hora_estimada}
                                                        </span>
                                                    )}
                                                    {route.conductor_nombre ? (
                                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                            <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#059669', display: 'inline-block' }} />
                                                            Conductor: {route.conductor_nombre}
                                                        </span>
                                                    ) : (
                                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Sin conductor asig.</span>
                                                    )}
                                                </div>
                                            </div>
                                            <div style={{ backgroundColor: 'var(--bg-card)', padding: '0.5rem', borderRadius: '50%' }}>
                                                <Navigation size={20} color="var(--primary)" />
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                ) : (
                    /* ── STOPS VIEW ── */
                    <div className="animate-slide-left">
                        <button onClick={() => setSelectedRouteId(null)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', marginBottom: '1rem', padding: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                            ← Cambiar de ruta
                        </button>

                        {/* Reserved stop card */}
                        {selectedStopId && (
                            <div className="card animate-slide-up" style={{ marginBottom: '1rem', borderLeft: '4px solid var(--primary)', backgroundColor: 'rgba(99,102,241,.05)', padding: '1rem 1.25rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                        <CheckCircle size={24} color="var(--primary)" />
                                        <div>
                                            <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--primary)', margin: 0 }}>Parada Reservada</p>
                                            <p style={{ margin: 0, color: 'var(--text-main)', fontWeight: 600 }}>{myStop?.nombre || '—'}</p>
                                        </div>
                                    </div>
                                    {/* ETA badge */}
                                    {busPosition && etaMinutes !== null && (
                                        <div style={{ background: etaMinutes <= 5 ? '#DCFCE7' : '#FEF9C3', color: etaMinutes <= 5 ? '#15803D' : '#854D0E', padding: '0.35rem 0.75rem', borderRadius: '1rem', fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                            🚌 ~{etaMinutes} min
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Bus active banner */}
                        {busPosition && (
                            <div style={{ background: 'linear-gradient(135deg,#059669,#047857)', color: 'white', borderRadius: '0.75rem', padding: '0.65rem 1.25rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.6rem', boxShadow: '0 4px 12px rgba(5,150,105,.35)' }}>
                                <span style={{ fontSize: '1.2rem' }}>🚌</span>
                                <p style={{ margin: 0, fontWeight: 600, color: 'white', fontSize: '0.9rem' }}>Bus en camino — posición en tiempo real</p>
                            </div>
                        )}

                        {/* View tabs + locate button */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', gap: '0.5rem' }}>
                            <div className="view-tabs">
                                <button className={`view-tab ${viewMode === 'map' ? 'active' : ''}`} onClick={() => setViewMode('map')}>
                                    <Map size={14} /> Mapa
                                </button>
                                <button className={`view-tab ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
                                    <List size={14} /> Lista
                                </button>
                            </div>
                            <button onClick={handleLocateMe} disabled={locating}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.4rem 0.85rem', borderRadius: '2rem', border: '1px solid var(--border)', background: userPosition ? 'rgba(59,130,246,.08)' : 'var(--surface)', color: userPosition ? '#3B82F6' : 'var(--text-muted)', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}>
                                <LocateFixed size={14} />
                                {locating ? 'Buscando...' : 'Mi ubicación'}
                            </button>
                        </div>

                        {/* MAP VIEW */}
                        {viewMode === 'map' && (
                            <div style={{ marginBottom: '1rem' }}>
                                <RouteMap
                                    stops={currentRouteStops}
                                    busPosition={busPosition}
                                    userPosition={userPosition}
                                    selectedStopId={selectedStopId}
                                    height="380px"
                                    flyToPosition={busPosition || userPosition}
                                />
                            </div>
                        )}

                        {/* LIST VIEW */}
                        {viewMode === 'list' && (
                            <>
                                <h3 style={{ fontSize: '1rem', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Navigation size={18} /> Paradas de {routes.find(r => r.id === selectedRouteId)?.nombre}
                                </h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {currentRouteStops.length === 0 ? (
                                        <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Sin paradas configuradas.</div>
                                    ) : (
                                        currentRouteStops.map((stop, index) => {
                                            const isSelected = selectedStopId === stop.id;
                                            return (
                                                <div key={stop.id}
                                                    className={`list-item animate-slide-up ${isSelected ? 'selected' : ''}`}
                                                    style={{ animationDelay: `${index * 0.05}s` }}
                                                    onClick={() => handleSelectStop(stop.id, selectedRouteId)}>
                                                    <div style={{ width: 36, height: 36, borderRadius: '50%', backgroundColor: isSelected ? 'var(--primary)' : 'var(--border)', color: isSelected ? 'white' : 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: '1rem', fontWeight: 'bold', flexShrink: 0 }}>
                                                        {index + 1}
                                                    </div>
                                                    <div style={{ flex: 1 }}>
                                                        <h4 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                            {stop.nombre}
                                                            {stop.hora_estimada && (
                                                                <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--secondary)', backgroundColor: 'rgba(5,150,105,.1)', padding: '0.1rem 0.5rem', borderRadius: '1rem' }}>
                                                                    Llega {stop.hora_estimada}
                                                                </span>
                                                            )}
                                                        </h4>
                                                    </div>
                                                    <div style={{ marginLeft: '1rem' }}>
                                                        {isSelected
                                                            ? <CheckCircle size={22} color="var(--primary)" />
                                                            : <MapPin size={22} color="var(--text-muted)" style={{ opacity: 0.5 }} />
                                                        }
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
