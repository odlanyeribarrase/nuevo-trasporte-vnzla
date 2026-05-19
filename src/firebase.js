import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";

// Tu configuración de Firebase desde el archivo .env
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const appCheckKey = import.meta.env.VITE_RECAPTCHA_V3_KEY;

export const hasFirebaseConfig = !!(firebaseConfig.apiKey && firebaseConfig.apiKey.length > 0);

let app;
let auth;
let db;
let appCheck;

try {
  if (hasFirebaseConfig) {
    app = initializeApp(firebaseConfig);
    
    // Configuración de App Check para blindaje de SPAM y Bots maliciosos
    // Solo se inicializa si hay una clave de reCAPTCHA configurada en el .env
    /* 
    if (appCheckKey) {
        appCheck = initializeAppCheck(app, {
            provider: new ReCaptchaV3Provider(appCheckKey),
            isTokenAutoRefreshEnabled: true
        });
    }
    */

    auth = getAuth(app);
    db = getFirestore(app);
  }
} catch (error) {
  console.error("Firebase config error:", error);
}

export { app, auth, db };
