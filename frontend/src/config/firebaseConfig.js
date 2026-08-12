// src/config/firebaseConfig.js
import { initializeApp } from 'firebase/app';
import { getDatabase, ref, push, set, get, update, remove, onValue, enableLogging } from 'firebase/database';
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  updateProfile 
} from 'firebase/auth';

// Firebase configuration for imsi-crowd-data project
const firebaseConfig = {
  apiKey: "AIzaSyDS-EfWuRPjjWp-TWh1qJMsh2vx3b5Kz3o",
  authDomain: "imsi-crowd-data.firebaseapp.com",
  projectId: "imsi-crowd-data",
  storageBucket: "imsi-crowd-data.firebasestorage.app",
  messagingSenderId: "152725579397",
  appId: "1:152725579397:web:0778ec0f0094249477ebec",
  databaseURL: "https://imsi-crowd-data-default-rtdb.firebaseio.com"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database and get a reference to the service
export const database = getDatabase(app);
export const auth = getAuth(app);

// Enable Firebase logging for debugging (disable in production)
enableLogging(true);

// Set database settings for better connectivity
export { 
  ref, 
  push, 
  set, 
  get, 
  update, 
  remove, 
  onValue,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
};
