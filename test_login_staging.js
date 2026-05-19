import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import 'dotenv/config';

const firebaseConfig = {
    apiKey: process.env.VITE_FIREBASE_API_KEY,
    authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const email = 'admin@transporte.com';
const password = 'admin2026';

async function testLogin() {
    console.log(`Attempting login for ${email} with password ${password}...`);
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        console.log("SUCCESS! Logged in as:", userCredential.user.email);
        process.exit(0);
    } catch (error) {
        console.error("LOGIN FAILED:", error.code, error.message);
        process.exit(1);
    }
}

testLogin();
