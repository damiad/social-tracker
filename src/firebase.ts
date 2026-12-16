import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Same Firebase project as net-worth-tracker (public web client config).
// Security is enforced by Firestore rules + Auth, not by hiding these values.
const firebaseConfig = {
  apiKey: "AIzaSyBoIh4NrcG2dTmgyIO4zXOopMoTYuYwuMw",
  authDomain: "net-worth-tracker-1716b.firebaseapp.com",
  projectId: "net-worth-tracker-1716b",
  storageBucket: "net-worth-tracker-1716b.firebasestorage.app",
  messagingSenderId: "356747781950",
  appId: "1:356747781950:web:a0633ddad7c256d449ee6f",
  measurementId: "G-X3VHBNM233",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const APP_ID = "social-tracker";
