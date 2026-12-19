import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyA7Tv7ia0mhUrPGSYLz1cStiAxlT156zfc",
  authDomain: "who-was-it-59538.firebaseapp.com",
  projectId: "who-was-it-59538",
  storageBucket: "who-was-it-59538.firebasestorage.app",
  messagingSenderId: "916441597705",
  appId: "1:916441597705:web:d3010b1bc2192f9535f5d8",
  measurementId: "G-SEGEE82Z2Y"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);