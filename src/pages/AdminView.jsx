import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, doc, updateDoc, setDoc } from 'firebase/firestore';
import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { db, auth } from '../firebase';
import { ShieldCheck, LogOut, Users, Bus, UserPlus, Map } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import RouteMap from '../components/RouteMap';

const TABS = [
    { id: 'monitoreo', label: '📍 Monitoreo', icon: Map },
    { id: 'gestion', label: '⚙️ Gestión Rutas', icon: Bus },
    { id: 'asignacion', label: '👥 Asignación', icon: Users },
    { id: 'coordenadas', label: '🗺️ Coordenadas', icon: Map },
    { id: 'personal', label: '👤 Personal', icon: Users },
];

export default function AdminView() {
    const { currentUser } = useAuth();
    const [routes, setRoutes] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [stops, setStops] = useState([]);
    const [activeTab, setActiveTab] = useState('monitoreo');
    const [selectedMonitorRoute, setSelectedMonitorRoute] = useState(null);

    // HR fields
    const [newEmpName, setNewEmpName] = useState('');
    const [newEmpEmail, setNewEmpEmail] = useState('');
    const [newEmpPassword, setNewEmpPassword] = useState('');
    const [newEmpCargo, setNewEmpCargo] = useState('conductor');
    const [regMessage, setRegMessage] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);

    // Coordinates picker state
    const [coordRouteFilter, setCoordRouteFilter] = useState('');
    const [pickerStop, setPickerStop] = useState(null);   // stop being edited
    const [clickedPos, setClickedPos] = useState(null);   // { lat, lng }
    const [savingCoords, setSavingCoords] = useState(false);
    const [coordMsg, setCoordMsg] = useState('');

    // Route management state
    const [newRouteName, setNewRouteName] = useState('');
    const [newRouteTime, setNewRouteTime] = useState('');
    const [selectedRouteForStops, setSelectedRouteForStops] = useState('');
    const [newStopName, setNewStopName] = useState('');
    const [newStopOrder, setNewStopOrder] = useState(1);
    const [newStopLat, setNewStopLat] = useState(null);
    const [newStopLng, setNewStopLng] = useState(null);
    const [mgmtMsg, setMgmtMsg] = useState('');

    // ── Firestore listeners ─────────────────────────────────────────────
    useEffect(() => {
        const unsubRoutes = onSnapshot(collection(db, 'routes'), (snap) => {
            setRoutes(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
        const unsubEmployees = onSnapshot(collection(db, 'users'), (snap) => {
            const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setEmployees(all.filter(u => u.rol === 'empleado_interno' || u.rol === 'conductor'));
        });
        const unsubStops = onSnapshot(collection(db, 'stops'), (snap) => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => (a.orden || 0) - (b.orden || 0));
            setStops(data);
        });
        return () => { unsubRoutes(); unsubEmployees(); unsubStops(); };
    }, []);

    // ── Route assignment ────────────────────────────────────────────────
    const handleAssignConductor = async (routeId, employeeId) => {
        const employee = employees.find(e => e.id === employeeId);
        await updateDoc(doc(db, 'routes', routeId), {
            conductor_id: employeeId || null,
            conductor_nombre: employee ? employee.nombre : null
        });
    };

    const handleAssignAyudante = async (routeId, employeeId) => {
        const employee = employees.find(e => e.id === employeeId);
        await updateDoc(doc(db, 'routes', routeId), {
            ayudante_id: employeeId || null,
            ayudante_nombre: employee ? employee.nombre : null
        });
    };

    // ── Create employee ─────────────────────────────────────────────────
    const handleCreateEmployee = async (e) => {
        e.preventDefault();
        setRegMessage(''); setIsRegistering(true);
        try {
            const secondaryApp = initializeApp({
                apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
                authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
                projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
                storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
                messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
                appId: import.meta.env.VITE_FIREBASE_APP_ID
            }, 'SecondaryAppRegistration');
            const secondaryAuth = getAuth(secondaryApp);
            const userCreds = await createUserWithEmailAndPassword(secondaryAuth, newEmpEmail, newEmpPassword);
            await setDoc(doc(db, 'users', userCreds.user.uid), {
                nombre: newEmpName, email: newEmpEmail,
                rol: 'empleado_interno', cargo: newEmpCargo
            });
            await secondaryAuth.signOut();
            setRegMessage(`✅ ${newEmpName} registrado exitosamente como ${newEmpCargo}.`);
            setNewEmpName(''); setNewEmpEmail(''); setNewEmpPassword('');
        } catch (error) {
            console.error(error);
            setRegMessage('❌ Ocurrió un error al crear la cuenta.');
        } finally { setIsRegistering(false); }
    };

    // ── Coordinates picker ──────────────────────────────────────────────
    const handleMapClick = ({ lat, lng }) => {
        setClickedPos({ lat, lng });
        setCoordMsg('');
    };

    const handleSaveCoords = async () => {
        if (!pickerStop || !clickedPos) return;
        setSavingCoords(true);
        try {
            await updateDoc(doc(db, 'stops', pickerStop.id), { lat: clickedPos.lat, lng: clickedPos.lng });
            setCoordMsg(`✅ Coordenadas guardadas para "${pickerStop.nombre}"`);
            setClickedPos(null);
            // auto-advance to next stop without coords
            const remaining = filteredStops.filter(s => !s.lat && s.id !== pickerStop.id);
            setPickerStop(remaining[0] || null);
        } catch (err) {
            setCoordMsg('❌ Error al guardar: ' + err.message);
        } finally { setSavingCoords(false); }
    };

    // ── Route & Stop Creation ──────────────────────────────────────────
    const handleCreateRoute = async (e) => {
        e.preventDefault();
        if (!newRouteName.trim()) return;
        try {
            const routeId = `route_${Date.now()}`;
            await setDoc(doc(db, 'routes', routeId), {
                nombre: newRouteName,
                hora_inicio: newRouteTime,
                active: true
            });
            setMgmtMsg(`✅ Ruta "${newRouteName}" creada.`);
            setNewRouteName(''); setNewRouteTime('');
        } catch (err) { setMgmtMsg('❌ Error: ' + err.message); }
    };

    const handleCreateStop = async (e) => {
        e.preventDefault();
        if (!selectedRouteForStops || !newStopName.trim()) return;
        try {
            const stopId = `stop_${Date.now()}`;
            await setDoc(doc(db, 'stops', stopId), {
                nombre: newStopName,
                routeId: selectedRouteForStops,
                orden: parseInt(newStopOrder),
                lat: newStopLat, 
                lng: newStopLng
            });
            setMgmtMsg(`✅ Parada "${newStopName}" añadida con éxito.`);
            setNewStopName(''); 
            setNewStopOrder(prev => parseInt(prev) + 1);
            setNewStopLat(null); setNewStopLng(null); // Reset coords
        } catch (err) { setMgmtMsg('❌ Error: ' + err.message); }
    };

    // Auto-set next order number when route is selected
    useEffect(() => {
        if (selectedRouteForStops) {
            const count = stops.filter(s => s.routeId === selectedRouteForStops).length;
            setNewStopOrder(count + 1);
        }
    }, [selectedRouteForStops, stops]);

    const handleImportStop = (stopId) => {
        const existing = stops.find(s => s.id === stopId);
        if (existing) {
            setNewStopName(existing.nombre);
            setNewStopLat(existing.lat);
            setNewStopLng(existing.lng);
        }
    };

    const handleDeleteRoute = async (routeId) => {
        if (!window.confirm('¿Estás seguro de eliminar esta ruta y todas sus paradas?')) return;
        try {
            // Delete route
            // Note: For simplicity we only delete the route doc here, 
            // a production app should also delete associated stops.
            await updateDoc(doc(db, 'routes', routeId), { active: false }); 
            setMgmtMsg('✅ Ruta desactivada.');
        } catch (err) { setMgmtMsg('❌ Error al eliminar.'); }
    };

    const handleLogout = async () => {
        try {
            await auth.signOut();
            window.location.href = '/login'; // Forzamos la redirección total
        } catch (error) {
            console.error("Error al cerrar sesión:", error);
            // Fallback: intentar ir al login de todas formas
            window.location.href = '/login';
        }
    };

    // ── Derived data ────────────────────────────────────────────────────
    const filteredStops = coordRouteFilter
        ? stops.filter(s => s.routeId === coordRouteFilter)
        : stops;

    const stopsWithCoords = stops.filter(s => s.lat && s.lng).length;
    const stopsTotal = stops.length;

    // ── Render ──────────────────────────────────────────────────────────
    return (
        <div className="animate-fade-in" style={{ backgroundColor: '#F3F4F6', minHeight: '100vh', paddingBottom: '3rem' }}>

            {/* Header */}
            <div className="glass-header" style={{ backgroundColor: '#1E3A8A', color: 'white', borderBottom: 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <ShieldCheck size={28} />
                    <div>
                        <h2 style={{ fontSize: '1.25rem', marginBottom: '0.1rem', color: 'white' }}>Panel de Control</h2>
                        <p style={{ fontSize: '0.85rem', margin: 0, color: 'rgba(255,255,255,0.8)' }}>Administración</p>
                    </div>
                </div>
                <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', padding: '0.5rem' }}>
                    <LogOut size={22} />
                </button>
            </div>

            {/* Tab bar */}
            <div style={{ backgroundColor: '#1E3A8A', paddingBottom: '0', borderBottom: '1px solid rgba(255,255,255,.15)' }}>
                <div style={{ display: 'flex', maxWidth: '900px', margin: '0 auto', padding: '0 1.5rem' }}>
                    {TABS.map(tab => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                            style={{
                                padding: '0.85rem 1.25rem', background: 'none', border: 'none',
                                color: activeTab === tab.id ? 'white' : 'rgba(255,255,255,0.6)',
                                fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer',
                                borderBottom: activeTab === tab.id ? '3px solid white' : '3px solid transparent',
                                transition: 'all 0.2s', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap'
                            }}>
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '2rem 1.5rem' }}>

                {/* ══ TAB: GESTIÓN DE RUTAS ═════════════════════════════════════════ */}
                {activeTab === 'gestion' && (
                    <div className="animate-fade-in">
                        <div style={{ marginBottom: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.2rem', color: '#1F2937', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Bus size={20} /> Configuración de Nuevas Rutas
                            </h3>
                            <p style={{ color: 'var(--text-muted)' }}>Crea rutas desde cero y define sus paradas obligatorias.</p>
                        </div>

                        {mgmtMsg && (
                            <div style={{ padding: '0.75rem 1rem', borderRadius: '0.5rem', fontSize: '0.875rem', marginBottom: '1.5rem', backgroundColor: mgmtMsg.includes('❌') ? '#FEE2E2' : '#D1FAE5', color: mgmtMsg.includes('❌') ? '#991B1B' : '#065F46' }}>
                                {mgmtMsg}
                            </div>
                        )}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                            {/* Step 1: Create Route */}
                            <div className="card">
                                <h4 style={{ margin: '0 0 1rem', color: 'var(--primary)' }}>1. Crear Nueva Ruta</h4>
                                <form onSubmit={handleCreateRoute} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Nombre de la Ruta</label>
                                        <input type="text" className="input-field" value={newRouteName} onChange={e => setNewRouteName(e.target.value)} placeholder="Ej. Ruta Nocturna - Sur" required />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Hora de Salida</label>
                                        <input type="text" className="input-field" value={newRouteTime} onChange={e => setNewRouteTime(e.target.value)} placeholder="Ej. 06:30 PM" />
                                    </div>
                                    <button type="submit" style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '0.75rem', borderRadius: '0.5rem', border: 'none', fontWeight: 600, cursor: 'pointer' }}>Crear Ruta</button>
                                </form>
                            </div>

                            {/* Step 2: Add Stops */}
                            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <h4 style={{ margin: '0', color: 'var(--secondary)' }}>2. Agregar Paradas con GPS</h4>
                                <form onSubmit={handleCreateStop} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Ruta Objetivo</label>
                                            <select className="select-input" value={selectedRouteForStops} onChange={e => setSelectedRouteForStops(e.target.value)} required 
                                                style={{ width: '100%', padding: '0.4rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }}>
                                                <option value="">-- Elige una ruta --</option>
                                                {routes.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Orden</label>
                                            <input type="number" className="input-field" value={newStopOrder} onChange={e => setNewStopOrder(e.target.value)} required 
                                                style={{ width: '100%', padding: '0.4rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                        </div>
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>📍 Reutilizar punto existente (Opcional)</label>
                                        <select className="select-input" onChange={e => handleImportStop(e.target.value)} 
                                            style={{ width: '100%', padding: '0.4rem', borderRadius: '0.375rem', border: '1px dotted var(--primary)', backgroundColor: '#F0F9FF' }}>
                                            <option value="">-- Buscar punto ya registrado --</option>
                                            {/* Get unique stops by coordinates/name to avoid huge lists */}
                                            {Array.from(new Set(stops.filter(s => s.lat).map(s => s.nombre))).map(name => {
                                                const stop = stops.find(s => s.nombre === name);
                                                return <option key={stop.id} value={stop.id}>{name}</option>;
                                            })}
                                        </select>
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Nombre Parada</label>
                                        <input type="text" className="input-field" value={newStopName} onChange={e => setNewStopName(e.target.value)} placeholder="Ej. Terminal La Guaira" required 
                                            style={{ width: '100%', padding: '0.4rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                    </div>

                                    {/* Manual Coordinates Input */}
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Latitud (Manual)</label>
                                            <input type="number" step="any" className="input-field" value={newStopLat || ''} 
                                                onChange={(e) => setNewStopLat(parseFloat(e.target.value))} placeholder="Ej. 10.4304"
                                                style={{ width: '100%', padding: '0.4rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Longitud (Manual)</label>
                                            <input type="number" step="any" className="input-field" value={newStopLng || ''} 
                                                onChange={(e) => setNewStopLng(parseFloat(e.target.value))} placeholder="Ej. -66.8617"
                                                style={{ width: '100%', padding: '0.4rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                        </div>
                                    </div>

                                    {/* Mini Map Picker */}
                                    <div style={{ height: '280px', borderRadius: '0.5rem', overflow: 'hidden', border: '1px solid var(--border)', position: 'relative' }}>
                                        <RouteMap 
                                            onMapClick={({lat, lng}) => { setNewStopLat(lat); setNewStopLng(lng); }}
                                            clickedPosition={newStopLat ? { lat: newStopLat, lng: newStopLng } : null}
                                            height="100%"
                                        />
                                        <div style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 1000, background: 'rgba(255,255,255,0.9)', padding: '0.4rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.75rem', border: '1px solid var(--border)', fontWeight: 700, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
                                            {newStopLat ? `📍 Ubicación capturada` : 'O usa el mapa para fijar el punto'}
                                        </div>
                                    </div>

                                    <button type="submit" disabled={!selectedRouteForStops || !newStopLat}
                                        style={{ backgroundColor: 'var(--secondary)', color: 'white', padding: '0.75rem', borderRadius: '0.5rem', border: 'none', fontWeight: 600, cursor: (selectedRouteForStops && newStopLat) ? 'pointer' : 'not-allowed', opacity: (selectedRouteForStops && newStopLat) ? 1 : 0.5 }}>
                                        {newStopLat ? `Guardar Parada en GPS` : 'Falta marcar posición en mapa'}
                                    </button>
                                </form>
                            </div>
                        </div>

                        {/* Route List Summary */}
                        <div className="card" style={{ marginTop: '2rem' }}>
                            <h4 style={{ margin: '0 0 1rem', color: 'var(--text-main)' }}>Rutas Existentes</h4>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                                {routes.map(r => (
                                    <div key={r.id} style={{ padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'white' }}>
                                        <div>
                                            <p style={{ margin: 0, fontWeight: 600, fontSize: '0.9rem' }}>{r.nombre}</p>
                                            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>{stops.filter(s => s.routeId === r.id).length} paradas configuradas</p>
                                        </div>
                                        <button onClick={() => handleDeleteRoute(r.id)} style={{ padding: '0.25rem 0.5rem', background: '#FEE2E2', color: '#B91C1C', border: 'none', borderRadius: '0.25rem', fontSize: '0.7rem', cursor: 'pointer' }}>Eliminar</button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ══ TAB: MONITOREO EN VIVO ══════════════════════════════════════ */}
                {activeTab === 'monitoreo' && (
                    <div className="animate-fade-in">
                        <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ fontSize: '1.2rem', color: '#1F2937', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Map size={20} /> Monitoreo de Flota en Tiempo Real
                                </h3>
                                <p style={{ color: 'var(--text-muted)' }}>Visualiza la ubicación de todas las unidades en servicio.</p>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 3fr', gap: '1.5rem' }}>
                            {/* Route List */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {routes.map(route => {
                                    const isActive = route.bus_lat && route.bus_lng;
                                    const isSelected = selectedMonitorRoute?.id === route.id;
                                    return (
                                        <div key={route.id} 
                                             onClick={() => setSelectedMonitorRoute(route)}
                                             style={{ 
                                                 padding: '1rem', borderRadius: '0.75rem', background: 'white', 
                                                 border: `2px solid ${isSelected ? '#1E3A8A' : 'transparent'}`,
                                                 cursor: 'pointer', boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                                                 transition: 'all 0.2s'
                                             }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                                                <div style={{ width: 8, height: 8, borderRadius: '50%', background: isActive ? '#059669' : '#D1D5DB' }} />
                                                <h4 style={{ margin: 0, fontSize: '1rem', color: '#1F2937' }}>{route.nombre}</h4>
                                            </div>
                                            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                {isActive ? `🚌 En camino - ${route.conductor_nombre || 'Sin conductor'}` : '💤 Fuera de servicio'}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Map */}
                            <div className="card" style={{ padding: '0.5rem', height: '500px' }}>
                                {(() => {
                                    const currentData = routes.find(r => r.id === selectedMonitorRoute?.id);
                                    return (
                                        <RouteMap 
                                            stops={currentData ? stops.filter(s => s.routeId === currentData.id) : []}
                                            busPosition={currentData?.bus_lat ? { lat: currentData.bus_lat, lng: currentData.bus_lng } : null}
                                            height="100%"
                                            flyToPosition={currentData?.bus_lat ? { lat: currentData.bus_lat, lng: currentData.bus_lng } : null}
                                        />
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                )}

                {/* ══ TAB: ASIGNACIÓN ══════════════════════════════════════════════ */}
                {activeTab === 'asignacion' && (
                    <div className="animate-fade-in">
                        <div style={{ marginBottom: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.2rem', color: '#1F2937', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Bus size={20} /> Asignación de Rutas
                            </h3>
                            <p style={{ color: 'var(--text-muted)' }}>Selecciona los equipos de trabajo para cada ruta activa.</p>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                            {routes.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>Cargando rutas...</div>
                            ) : (
                                routes.map((route, index) => (
                                    <div key={route.id} className="card animate-slide-up" style={{ animationDelay: `${index * 0.1}s` }}>
                                        <h4 style={{ fontSize: '1.1rem', margin: '0 0 1rem', color: 'var(--primary)', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                                            {route.nombre} <span style={{ fontSize: '0.8rem', fontWeight: 'normal', color: 'var(--text-muted)' }}>(Inicio: {route.hora_inicio})</span>
                                        </h4>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Conductor Titular</label>
                                                <select className="select-input" value={route.conductor_id || ''} onChange={e => handleAssignConductor(route.id, e.target.value)}
                                                    style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }}>
                                                    <option value="">-- Sin Asignar --</option>
                                                    {employees.filter(e => e.cargo === 'conductor').map(emp => (
                                                        <option key={emp.id} value={emp.id}>{emp.nombre}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Ayudante de Unidad</label>
                                                <select className="select-input" value={route.ayudante_id || ''} onChange={e => handleAssignAyudante(route.id, e.target.value)}
                                                    style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }}>
                                                    <option value="">-- Sin Asignar --</option>
                                                    {employees.filter(e => e.cargo === 'ayudante').map(emp => (
                                                        <option key={emp.id} value={emp.id}>{emp.nombre}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {/* ══ TAB: COORDENADAS GPS ═══════════════════════════════════════ */}
                {activeTab === 'coordenadas' && (
                    <div className="animate-fade-in">
                        <div style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                            <div>
                                <h3 style={{ fontSize: '1.2rem', color: '#1F2937', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    🗺️ Coordenadas de Paradas
                                </h3>
                                <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                                    Selecciona una parada y haz click en el mapa para asignarle coordenadas GPS.
                                </p>
                            </div>
                            {/* Progress */}
                            <div style={{ background: 'white', borderRadius: '0.75rem', padding: '0.75rem 1.25rem', border: '1px solid var(--border)', textAlign: 'center', minWidth: '130px' }}>
                                <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: stopsWithCoords === stopsTotal && stopsTotal > 0 ? '#059669' : 'var(--primary)' }}>
                                    {stopsWithCoords}/{stopsTotal}
                                </p>
                                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>PARADAS CONFIG.</p>
                            </div>
                        </div>

                        {coordMsg && (
                            <div style={{ padding: '0.75rem 1rem', borderRadius: '0.5rem', fontSize: '0.875rem', marginBottom: '1rem', backgroundColor: coordMsg.includes('❌') ? '#FEE2E2' : '#D1FAE5', color: coordMsg.includes('❌') ? '#991B1B' : '#065F46' }}>
                                {coordMsg}
                            </div>
                        )}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.25rem', alignItems: 'start' }}>

                            {/* Stops list */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                <div style={{ marginBottom: '0.5rem' }}>
                                    <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '0.3rem' }}>Filtrar por ruta</label>
                                    <select value={coordRouteFilter} onChange={e => setCoordRouteFilter(e.target.value)}
                                        style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '0.375rem', border: '1px solid var(--border)', fontSize: '0.875rem', backgroundColor: 'white' }}>
                                        <option value="">Todas las rutas</option>
                                        {routes.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                                    </select>
                                </div>

                                {filteredStops.map((stop) => {
                                    const hasCoords = !!(stop.lat && stop.lng);
                                    const isSelected = pickerStop?.id === stop.id;
                                    return (
                                        <div key={stop.id}
                                            onClick={() => { setPickerStop(stop); setClickedPos(null); setCoordMsg(''); }}
                                            style={{
                                                padding: '0.75rem 1rem', borderRadius: '0.625rem', border: `2px solid ${isSelected ? '#4F46E5' : 'var(--border)'}`,
                                                background: isSelected ? 'rgba(99,102,241,.06)' : 'white', cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', transition: 'all 0.15s'
                                            }}>
                                            <div>
                                                <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-main)' }}>{stop.nombre}</p>
                                                {hasCoords && <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-muted)' }}>{stop.lat.toFixed(5)}, {stop.lng.toFixed(5)}</p>}
                                            </div>
                                            <span style={{ fontSize: '1rem' }}>{hasCoords ? '✅' : '⚠️'}</span>
                                        </div>
                                    );
                                })}
                                {filteredStops.length === 0 && (
                                    <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1.5rem' }}>Sin paradas disponibles.</p>
                                )}
                            </div>

                            {/* Map picker */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {pickerStop ? (
                                    <>
                                        <div style={{ background: 'rgba(79,70,229,.08)', borderRadius: '0.625rem', padding: '0.75rem 1rem', border: '1px solid rgba(79,70,229,.2)' }}>
                                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600 }}>
                                                📌 Asignando: <strong>{pickerStop.nombre}</strong>
                                            </p>
                                            <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                {clickedPos
                                                    ? `Coordenadas: ${clickedPos.lat.toFixed(6)}, ${clickedPos.lng.toFixed(6)}`
                                                    : 'Haz click en el mapa para marcar la ubicación exacta de la parada.'}
                                            </p>
                                        </div>

                                        <RouteMap
                                            stops={filteredStops}
                                            onMapClick={handleMapClick}
                                            clickedPosition={clickedPos}
                                            height="380px"
                                            flyToPosition={pickerStop.lat ? { lat: pickerStop.lat, lng: pickerStop.lng } : null}
                                        />

                                        {clickedPos && (
                                            <button onClick={handleSaveCoords} disabled={savingCoords}
                                                style={{ padding: '0.75rem', borderRadius: '0.625rem', background: '#4F46E5', color: 'white', border: 'none', fontWeight: 700, fontSize: '0.95rem', cursor: savingCoords ? 'not-allowed' : 'pointer', opacity: savingCoords ? 0.7 : 1, fontFamily: 'Inter, sans-serif' }}>
                                                {savingCoords ? 'Guardando...' : `✅ Guardar ubicación de "${pickerStop.nombre}"`}
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    <div style={{ height: 380, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#F9FAFB', borderRadius: '12px', border: '2px dashed #D1D5DB', gap: '0.5rem' }}>
                                        <span style={{ fontSize: '2.5rem' }}>👈</span>
                                        <p style={{ color: '#6B7280', fontSize: '0.875rem', textAlign: 'center', padding: '0 2rem', margin: 0 }}>
                                            Selecciona una parada de la lista para asignarle coordenadas en el mapa.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* ══ TAB: PERSONAL ══════════════════════════════════════════════ */}
                {activeTab === 'personal' && (
                    <div className="animate-fade-in" style={{ maxWidth: '480px' }}>
                        <div style={{ marginBottom: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.2rem', color: '#1F2937', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <UserPlus size={20} /> Alta de Nuevo Personal
                            </h3>
                            <p style={{ color: 'var(--text-muted)' }}>Registra nuevos conductores o ayudantes en la plataforma.</p>
                        </div>

                        <div className="card" style={{ borderTop: '4px solid var(--primary)' }}>
                            <form onSubmit={handleCreateEmployee} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Nombre Completo</label>
                                    <input type="text" className="input-field" value={newEmpName} onChange={e => setNewEmpName(e.target.value)} required placeholder="Ej. Carlos Pérez"
                                        style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Cargo</label>
                                    <select className="select-input" value={newEmpCargo} onChange={e => setNewEmpCargo(e.target.value)}
                                        style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid var(--border)', backgroundColor: '#F9FAFB' }}>
                                        <option value="conductor">Conductor / Chofer Titular</option>
                                        <option value="ayudante">Ayudante de Unidad</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Correo Electrónico</label>
                                    <input type="email" className="input-field" value={newEmpEmail} onChange={e => setNewEmpEmail(e.target.value)} required placeholder="empleado@transporte.com"
                                        style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Contraseña Inicial</label>
                                    <input type="password" className="input-field" value={newEmpPassword} onChange={e => setNewEmpPassword(e.target.value)} required minLength="6" placeholder="Mínimo 6 caracteres"
                                        style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid var(--border)' }} />
                                </div>
                                <button type="submit" disabled={isRegistering}
                                    style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '0.75rem', borderRadius: '0.5rem', fontWeight: 600, border: 'none', cursor: isRegistering ? 'not-allowed' : 'pointer', marginTop: '0.5rem', fontFamily: 'Inter, sans-serif' }}>
                                    {isRegistering ? 'Registrando...' : 'Inscribir en Plataforma'}
                                </button>
                                {regMessage && (
                                    <div style={{ padding: '0.75rem', borderRadius: '0.375rem', fontSize: '0.85rem', backgroundColor: regMessage.includes('❌') ? '#FEE2E2' : '#D1FAE5', color: regMessage.includes('❌') ? '#991B1B' : '#065F46' }}>
                                        {regMessage}
                                    </div>
                                )}
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
