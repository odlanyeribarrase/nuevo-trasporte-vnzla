import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification } from 'firebase/auth';
import { doc, setDoc, collection, addDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Bus, User, LogIn, UserPlus, AlertCircle, CheckCircle } from 'lucide-react';

export default function Login() {
    const [isLogin, setIsLogin] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [birthDate, setBirthDate] = useState('');
    const [documentNumber, setDocumentNumber] = useState('');
    const [gender, setGender] = useState('');
    const [countryCode, setCountryCode] = useState('+58'); // Default to Venezuela
    const [phoneNumber, setPhoneNumber] = useState('');
    const [role, setRole] = useState('usuario'); // usuario | empleado_interno
    const [cargo, setCargo] = useState('conductor'); // conductor | ayudante
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [rememberEmail, setRememberEmail] = useState(false);
    const [rememberPass, setRememberPass] = useState(false);

    // Load remembered credentials
    React.useEffect(() => {
        const savedEmail = localStorage.getItem('remembered_email');
        const savedPass = localStorage.getItem('remembered_pass');
        if (savedEmail) {
            setEmail(savedEmail);
            setRememberEmail(true);
        }
        if (savedPass) {
            setPassword(savedPass);
            setRememberPass(true);
        }
    }, []);

    // Proactively save email if rememberEmail is true
    React.useEffect(() => {
        if (rememberEmail && email) {
            localStorage.setItem('remembered_email', email);
        } else if (!rememberEmail) {
            localStorage.removeItem('remembered_email');
        }
    }, [email, rememberEmail]);

    // Proactively save password if rememberPass is true
    React.useEffect(() => {
        if (rememberPass && password) {
            localStorage.setItem('remembered_pass', password);
        } else if (!rememberPass) {
            localStorage.removeItem('remembered_pass');
        }
    }, [password, rememberPass]);

    // Token Verification States
    const [isEmailSent, setIsEmailSent] = useState(false);

    const navigate = useNavigate();

    const handleAuth = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            if (isLogin) {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                
                /* Temporalmente desactivado para facilitar pruebas en staging
                if (!userCredential.user.emailVerified) {
                    await auth.signOut();
                    setError('Por favor, verifica tu correo haciendo clic en el enlace que enviamos antes de iniciar sesión.');
                    return;
                }
                */
                navigate('/');
            } else {
                // Modo Registro: Crear cuenta directa y enviar verificación de Firebase
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;

                // Guardar informacion adicional en firestore
                await setDoc(doc(db, 'users', user.uid), {
                    nombre: name,
                    fechaNacimiento: birthDate,
                    cedula: documentNumber,
                    genero: gender,
                    telefono: `${countryCode} ${phoneNumber}`,
                    rol: 'usuario',
                    email: email
                });

                // Enviar correo de confirmación de registro oficial
                await sendEmailVerification(user);

                // Forzar desconexión hasta que verifique
                await auth.signOut();
                
                setIsEmailSent(true);
                setError('');
            }
        } catch (err) {
            console.error(err);
            if (err.code === 'auth/email-already-in-use') {
                 setError('Este correo ya está registrado.');
            } else if (err.code === 'auth/invalid-credential') {
                 setError('Credenciales incorrectas. Verifica tu correo y contraseña.');
            } else {
                 setError('Ocurrió un error. Revisa tus credenciales o intenta de nuevo.');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '1rem' }}>

            <div style={{ textAlign: 'center', marginBottom: '2rem', width: '100%' }}>
                <div style={{ width: '100%', maxWidth: '800px', margin: '0 auto 1.5rem auto', animation: 'float 6s ease-in-out infinite' }}>
                    <img
                        src="/hero-bus.png"
                        alt="Autobús y Ruta"
                        style={{
                            width: '100%',
                            height: '300px',
                            objectFit: 'cover',
                            borderRadius: '1rem',
                            filter: 'drop-shadow(0px 20px 25px rgba(0, 0, 0, 0.15))'
                        }}
                    />
                </div>
                <h1 style={{ fontSize: '1.8rem', fontWeight: '800', background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: '0.5rem' }}>Transporte Múltiple</h1>
                <p style={{ fontSize: '1.05rem', color: 'var(--text-main)', fontWeight: '500' }}>Sistema inteligente de transporte privado para empresas y usuarios autorizados.</p>
            </div>

            <div className="card" style={{ width: '100%' }}>
                <h2 style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    {isEmailSent ? 'Verifica tu Correo' : (isLogin ? 'Iniciar Sesión' : 'Crear Cuenta')}
                </h2>

                {error && (
                    <div style={{ backgroundColor: '#FEE2E2', color: '#B91C1C', padding: '0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                        <AlertCircle size={18} />
                        {error}
                    </div>
                )}

                {isEmailSent ? 
                    <div style={{ textAlign: 'center', padding: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
                            <CheckCircle size={64} color="var(--primary)" />
                        </div>
                        <h3 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: 'var(--text-main)' }}>¡Registro exitoso!</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>Hemos enviado un enlace de verificación a: <strong>{email}</strong>.</p>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '2rem' }}>Por favor, revisa tu bandeja de entrada o carpeta de spam y haz clic en el enlace para activar tu cuenta.</p>
                        
                        <button 
                            type="button" 
                            className="btn btn-primary" 
                            onClick={() => { setIsEmailSent(false); setIsLogin(true); }}
                            style={{ width: '100%' }}
                        >
                            Ir a Iniciar Sesión
                        </button>
                    </div>
                : 
                    <form onSubmit={handleAuth}>
                    {!isLogin && (
                        <>
                            <div className="form-group">
                                <label>Nombre Completo</label>
                                <div style={{ position: 'relative' }}>
                                    <User size={18} style={{ position: 'absolute', top: '14px', left: '12px', color: 'var(--text-muted)' }} />
                                    <input
                                        type="text"
                                        placeholder="Ej. Juan Pérez"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        required
                                        style={{ width: '100%', paddingLeft: '2.5rem' }}
                                    />
                                </div>
                            </div>

                            <div className="form-group" style={{ marginTop: '1rem' }}>
                                <label>Cédula de Identidad</label>
                                <input
                                    type="text"
                                    placeholder="Ej. 12345678"
                                    value={documentNumber}
                                    onChange={(e) => setDocumentNumber(e.target.value)}
                                    required
                                    style={{ width: '100%' }}
                                />
                            </div>

                            <div className="form-group" style={{ marginTop: '1rem' }}>
                                <label>Número de Teléfono</label>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <select
                                        value={countryCode}
                                        onChange={(e) => setCountryCode(e.target.value)}
                                        style={{ width: '100px', padding: '0.6rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', fontSize: '0.95rem' }}
                                    >
                                        <option value="+58">🇻🇪 +58</option>
                                        <option value="+57">🇨🇴 +57</option>
                                        <option value="+54">🇦🇷 +54</option>
                                        <option value="+56">🇨🇱 +56</option>
                                        <option value="+51">🇵🇪 +51</option>
                                        <option value="+1">🇺🇸 +1</option>
                                        <option value="+34">🇪🇸 +34</option>
                                        <option value="+52">🇲🇽 +52</option>
                                        <option value="+55">🇧🇷 +55</option>
                                        <option value="+593">🇪🇨 +593</option>
                                        <option value="+507">🇵🇦 +507</option>
                                    </select>
                                    <input
                                        type="tel"
                                        placeholder="Ej. 412 1234567"
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value)}
                                        required
                                        style={{ flex: 1 }}
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                    <label>Fecha de Nacimiento</label>
                                    <input
                                        type="date"
                                        value={birthDate}
                                        onChange={(e) => setBirthDate(e.target.value)}
                                        required
                                        style={{ width: '100%' }}
                                    />
                                </div>

                                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                    <label>Género</label>
                                    <select 
                                        value={gender} 
                                        onChange={(e) => setGender(e.target.value)}
                                        required
                                        style={{ width: '100%', padding: '0.6rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', fontSize: '0.95rem' }}
                                    >
                                        <option value="" disabled>Selecciona...</option>
                                        <option value="Masculino">Masculino</option>
                                        <option value="Femenino">Femenino</option>
                                    </select>
                                </div>
                            </div>
                        </>
                    )}

                    <div className="form-group">
                        <label>Correo Electrónico</label>
                        <input
                            type="email"
                            placeholder="tu@correo.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            style={{ width: '100%' }}
                        />
                    </div>

                    <div className="form-group">
                        <label>Contraseña</label>
                        <input
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            style={{ width: '100%' }}
                        />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                id="remEmail"
                                checked={rememberEmail}
                                onChange={(e) => setRememberEmail(e.target.checked)}
                                style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                            />
                            <label htmlFor="remEmail" style={{ marginBottom: 0, fontSize: '0.85rem', color: 'var(--text-main)', cursor: 'pointer', userSelect: 'none' }}>
                                Recordar mi correo electrónico
                            </label>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                id="remPass"
                                checked={rememberPass}
                                onChange={(e) => setRememberPass(e.target.checked)}
                                style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                            />
                            <label htmlFor="remPass" style={{ marginBottom: 0, fontSize: '0.85rem', color: 'var(--text-main)', cursor: 'pointer', userSelect: 'none' }}>
                                Recordar mi contraseña (opcional)
                            </label>
                        </div>
                    </div>

                    <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: '1rem' }}>
                        {loading ? <div className="spinner"></div> : (isLogin ? <><LogIn size={20} /> Entrar</> : <><UserPlus size={20} /> Continuar</>)}
                    </button>
                </form>
                }

                {!isEmailSent && (
                    <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
                        <p style={{ fontSize: '0.875rem' }}>
                            {isLogin ? "¿No tienes cuenta? " : "¿Ya tienes cuenta? "}
                            <button
                                type="button"
                                onClick={() => setIsLogin(!isLogin)}
                                style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: '600', cursor: 'pointer', padding: 0 }}
                            >
                                {isLogin ? "Regístrate aquí" : "Inicia sesión aquí"}
                            </button>
                        </p>
                    </div>
                )}
            </div>

            <div style={{ textAlign: 'center', marginTop: '3rem', maxWidth: '600px', padding: '0 1rem' }}>
                <p style={{ fontSize: '1.2rem', color: 'var(--text-main)', fontWeight: '500', lineHeight: '1.6', letterSpacing: '-0.3px' }}>
                    Accede a rutas, horarios y gestión de transporte empresarial en un solo lugar.
                </p>
            </div>
        </div>
    );
}
