
import { initializeApp } from 'firebase/app';

import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';

import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
    apiKey: "AIzaSyBGynWU_B5uErCUb25SvTTQ9_cbkfEe5NQ",
    authDomain: "inventory-317a9.firebaseapp.com",
    projectId: "inventory-317a9",
    storageBucket: "inventory-317a9.firebasestorage.app",
    messagingSenderId: "829099861819",
    appId: "1:829099861819:web:48c1d6b1a8107bb728391e",
    measurementId: "G-1VHLT3537X"
};
// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Authentication
export const auth = getAuth(app);

// Keep login session in browser
export const authPersistence = setPersistence(
  auth,
  browserLocalPersistence
);

// Initialize Firestore
export const db = getFirestore(app);

export default app;
