import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithCredential,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";

let services = null;

export const FIREBASE_CONFIG = {
  apiKey:
    (typeof process !== "undefined" &&
      process.env &&
      (process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
        process.env.VITE_FIREBASE_API_KEY)) ||
    "AIzaSyDIxSqdpOF1uFIuRj7GKH2-SRvCP4ZsIXo",
  authDomain:
    (typeof process !== "undefined" &&
      process.env &&
      (process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ||
        process.env.VITE_FIREBASE_AUTH_DOMAIN)) ||
    "athelete-cbacd.firebaseapp.com",
  projectId:
    (typeof process !== "undefined" &&
      process.env &&
      (process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ||
        process.env.VITE_FIREBASE_PROJECT_ID)) ||
    "athelete-cbacd",
  storageBucket:
    (typeof process !== "undefined" &&
      process.env &&
      (process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
        process.env.VITE_FIREBASE_STORAGE_BUCKET)) ||
    "athelete-cbacd.firebasestorage.app",
  messagingSenderId:
    (typeof process !== "undefined" &&
      process.env &&
      (process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
        process.env.VITE_FIREBASE_MESSAGING_SENDER_ID)) ||
    "908708987805",
  appId:
    (typeof process !== "undefined" &&
      process.env &&
      (process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
        process.env.VITE_FIREBASE_APP_ID)) ||
    "1:908708987805:android:9aa18f6f96a8d2f5216574",
};

// In-memory fallback cache
const memoryCache = new Map();

export function getLocalCache(key) {
  try {
    if (typeof localStorage !== "undefined") {
      const val = localStorage.getItem(key);
      if (val) return JSON.parse(val);
    }
  } catch (e) {}
  return memoryCache.get(key) || null;
}

export function setLocalCache(key, value) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (e) {}
  memoryCache.set(key, value);
}

export function withTimeout(promise, ms = 2500, fallbackVal = null) {
  let timer;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallbackVal), ms);
  });
  return Promise.race([
    Promise.resolve(promise)
      .then((res) => {
        clearTimeout(timer);
        return res;
      })
      .catch((err) => {
        clearTimeout(timer);
        console.warn("Firestore op warning (handled gracefully):", err?.message || err);
        return fallbackVal;
      }),
    timeoutPromise,
  ]);
}

export function initializeFirebase(customConfig) {
  if (services && services.app && services.auth) return services;

  const config = customConfig || FIREBASE_CONFIG;
  let app = null;
  try {
    app = getApps().length ? getApp() : initializeApp(config);
  } catch (appErr) {
    console.warn("Firebase initializeApp error, attempting getApp fallback:", appErr);
    try {
      app = getApp();
    } catch (e) {
      console.error("Firebase could not get or initialize app:", e);
    }
  }

  let auth = null;
  if (app) {
    try {
      auth = getAuth(app);
    } catch (e1) {
      try {
        auth = initializeAuth(app);
      } catch (e2) {
        console.warn("Firebase initializeAuth error:", e2);
      }
    }
  }

  let db = null;
  if (app) {
    try {
      db = getFirestore(app);
    } catch (e) {
      console.warn("Firebase getFirestore warning:", e);
    }
  }

  if (app && auth) {
    services = { app, auth, db };
  } else if (app) {
    services = { app, auth: auth || null, db };
  }

  return services;
}

export function getFirebaseServices() {
  if (!services || !services.auth) {
    return initializeFirebase();
  }
  return services;
}

export function athleteStressPath(athleteId) {
  return `athletes/${athleteId}/stressReadings`;
}

// ----------------------------------------------------
// Authentication Helpers
// ----------------------------------------------------

export async function verifyUserRole(fbUser, profile = null) {
  if (!fbUser) return "client";
  try {
    if (typeof fbUser.getIdTokenResult === "function") {
      const tokenResult = await fbUser.getIdTokenResult();
      const claims = tokenResult?.claims || {};
      if (claims.admin === true || claims.role === "admin") {
        return "admin";
      }
    }
  } catch (e) {
    console.warn("Could not read Firebase custom claims:", e?.message || e);
  }
  return profile?.role === "admin" ? "admin" : "client";
}

export async function loginWithEmail(email, password) {
  const s = getFirebaseServices();
  if (!s || !s.auth) {
    throw new Error("Firebase Auth service is not initialized. Please verify configuration.");
  }
  const credential = await signInWithEmailAndPassword(s.auth, email.trim(), password);
  return credential.user;
}

export async function registerWithEmail(email, password, profileData = {}) {
  const s = getFirebaseServices();
  if (!s || !s.auth) {
    throw new Error("Firebase Auth service is not initialized. Please verify configuration.");
  }
  const { auth, db } = s;
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const user = credential.user;

  if (profileData.name) {
    try {
      await updateProfile(user, { displayName: profileData.name });
    } catch (err) {
      console.warn("Failed to update user displayName:", err);
    }
  }

  // Always enforce "client" role on self-registration; admin roles must be granted server-side.
  const athleteDoc = {
    id: user.uid,
    uid: user.uid,
    name: profileData.name || user.displayName || email.split("@")[0],
    email: user.email,
    age: profileData.age ? parseInt(profileData.age, 10) : null,
    gender: profileData.gender || "Unspecified",
    trainingLevel: profileData.trainingLevel || "Elite Pro",
    sport: profileData.sport || "General Athletics",
    phone: profileData.phone || "",
    role: "client",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Cache locally immediately so user is never blocked
  setLocalCache(`athlete_profile_${user.uid}`, athleteDoc);

  // Background sync to Firestore with timeout
  if (db) {
    withTimeout(
      setDoc(doc(db, "athletes", user.uid), {
        ...athleteDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true }),
      3000
    );
  }

  return user;
}

export async function loginWithGoogleCredential(idToken, accessToken) {
  let s = getFirebaseServices();
  if (!s || !s.auth) {
    s = initializeFirebase();
  }
  if (!s || !s.auth) {
    throw new Error("Firebase Auth service could not be initialized.");
  }
  if (!idToken && !accessToken) {
    throw new Error("No Google authentication tokens were received.");
  }
  const { auth, db } = s;
  const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
  const userCredential = await signInWithCredential(auth, credential);
  const user = userCredential.user;

  const defaultProfile = {
    id: user.uid,
    uid: user.uid,
    name: user.displayName || user.email?.split("@")[0] || "Athlete",
    email: user.email,
    avatar: user.photoURL || "",
    age: null,
    gender: "Unspecified",
    trainingLevel: "Elite Pro",
    sport: "General Athletics",
    phone: user.phoneNumber || "",
    role: "client",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  setLocalCache(`athlete_profile_${user.uid}`, defaultProfile);

  // Sync athlete record in Firestore safely
  if (db) {
    withTimeout(
      (async () => {
        const athleteRef = doc(db, "athletes", user.uid);
        const snapshot = await getDoc(athleteRef);
        if (!snapshot.exists()) {
          await setDoc(athleteRef, {
            ...defaultProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      })(),
      3000
    );
  }

  return user;
}

export async function loginWithGooglePopup() {
  const s = getFirebaseServices();
  if (!s || !s.auth) {
    throw new Error("Firebase Auth is not initialized.");
  }
  const { auth, db } = s;
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  const user = result.user;

  const defaultProfile = {
    id: user.uid,
    uid: user.uid,
    name: user.displayName || user.email?.split("@")[0] || "Athlete",
    email: user.email,
    avatar: user.photoURL || "",
    age: null,
    gender: "Unspecified",
    trainingLevel: "Elite Pro",
    sport: "General Athletics",
    phone: user.phoneNumber || "",
    role: "client",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  setLocalCache(`athlete_profile_${user.uid}`, defaultProfile);

  if (db) {
    withTimeout(
      (async () => {
        const athleteRef = doc(db, "athletes", user.uid);
        const snapshot = await getDoc(athleteRef);
        if (!snapshot.exists()) {
          await setDoc(athleteRef, {
            ...defaultProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      })(),
      3000
    );
  }

  return user;
}

export async function resetUserPassword(email) {
  const s = getFirebaseServices();
  if (!s || !s.auth) return;
  return sendPasswordResetEmail(s.auth, email.trim());
}

export async function logoutUser() {
  const s = getFirebaseServices();
  const uid = s?.auth?.currentUser?.uid;
  if (s && s.auth) {
    await signOut(s.auth);
  }
  try {
    memoryCache.clear();
    const keysToRemove = ["athletes_all", "assessments_all"];
    if (uid) {
      keysToRemove.push(`athlete_profile_${uid}`, `assessments_${uid}`);
    }
    if (typeof localStorage !== "undefined") {
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch (e) {}
}

export function subscribeAuthState(callback) {
  const s = getFirebaseServices();
  if (!s || !s.auth) return () => {};
  return onAuthStateChanged(s.auth, callback);
}

// ----------------------------------------------------
// Firestore Database Helpers (Profiles & Assessments)
// ----------------------------------------------------

export async function saveAthleteProfile(uid, profileData) {
  // Strip privileged/immutable identity fields so clients cannot alter their role or uid.
  const { role: _ignoredRole, id: _ignoredId, uid: _ignoredUid, ...safeProfileData } = profileData || {};
  const existingCached = getLocalCache(`athlete_profile_${uid}`);
  const updatedData = {
    ...safeProfileData,
    uid,
    id: uid,
    updatedAt: new Date().toISOString(),
  };

  // 1. Cache locally first
  setLocalCache(`athlete_profile_${uid}`, {
    ...(existingCached || {}),
    ...updatedData,
  });

  // 2. Attempt Firestore sync safely
  const s = getFirebaseServices();
  if (s && s.db) {
    await withTimeout(
      setDoc(doc(s.db, "athletes", uid), {
        ...updatedData,
        updatedAt: serverTimestamp(),
      }, { merge: true }),
      2500
    );
  }
  return updatedData;
}

export async function getAthleteProfile(uid) {
  // Check local cache
  const cached = getLocalCache(`athlete_profile_${uid}`);

  const s = getFirebaseServices();
  if (!s || !s.db) {
    return cached || {
      id: uid,
      uid,
      name: "Athlete",
      role: "client",
      sport: "General Athletics",
      trainingLevel: "Elite Pro",
      gender: "Unspecified",
    };
  }

  try {
    const snap = await withTimeout(getDoc(doc(s.db, "athletes", uid)), 2000, null);
    if (snap && snap.exists && snap.exists()) {
      const data = snap.data();
      setLocalCache(`athlete_profile_${uid}`, data);
      return data;
    }
  } catch (err) {
    console.warn("getAthleteProfile fallback to cached profile:", err?.message || err);
  }

  return (
    cached || {
      id: uid,
      uid,
      name: "Athlete",
      role: "client",
      sport: "General Athletics",
      trainingLevel: "Elite Pro",
      gender: "Unspecified",
    }
  );
}

export async function saveAssessment(uid, assessmentRecord) {
  const assessmentId = assessmentRecord.id || `ASM-${Date.now().toString(36).toUpperCase()}`;
  const recordWithMeta = {
    ...assessmentRecord,
    id: assessmentId,
    athleteId: uid,
    createdAt: new Date().toISOString(),
  };

  // 1. Save to local assessments list
  const cachedList = getLocalCache(`assessments_${uid}`) || [];
  const updatedList = [recordWithMeta, ...cachedList.filter((a) => a.id !== assessmentId)];
  setLocalCache(`assessments_${uid}`, updatedList);

  // Save to global assessments cache
  const globalCached = getLocalCache("assessments_all") || [];
  setLocalCache("assessments_all", [recordWithMeta, ...globalCached.filter((a) => a.id !== assessmentId)]);

  // 2. Background sync to Firestore with timeout
  const s = getFirebaseServices();
  if (s && s.db) {
    const firestoreRecord = {
      ...recordWithMeta,
      createdAt: serverTimestamp(),
    };

    withTimeout(
      Promise.all([
        setDoc(doc(s.db, "athletes", uid, "assessments", assessmentId), firestoreRecord),
        setDoc(doc(s.db, "assessments", assessmentId), firestoreRecord),
        setDoc(
          doc(s.db, "athletes", uid),
          {
            lastAssessmentDate: assessmentRecord.date || new Date().toISOString(),
            stressCategory: assessmentRecord.category || "LOW",
            stressStatus: "V3 AI Active",
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
      ]),
      3000
    );
  }

  return recordWithMeta;
}

export async function getAthleteAssessments(uid) {
  const cached = getLocalCache(`assessments_${uid}`) || [];
  const s = getFirebaseServices();
  if (!s || !s.db) return cached;

  try {
    const q = query(collection(s.db, "athletes", uid, "assessments"), orderBy("date", "desc"));
    const snapshot = await withTimeout(getDocs(q), 2500, null);
    if (snapshot && snapshot.forEach) {
      const list = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      if (list.length > 0) {
        setLocalCache(`assessments_${uid}`, list);
        return list;
      }
    }
  } catch (err) {
    console.warn("getAthleteAssessments fallback to local cache:", err?.message || err);
  }

  return cached;
}

export function subscribeAthleteAssessments(uid, callback) {
  // Immediately provide cached assessments
  const cached = getLocalCache(`assessments_${uid}`) || [];
  callback(cached);

  const s = getFirebaseServices();
  if (!s || !s.db) {
    return () => {};
  }

  try {
    const q = query(collection(s.db, "athletes", uid, "assessments"), orderBy("date", "desc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        if (list.length > 0) {
          setLocalCache(`assessments_${uid}`, list);
          callback(list);
        }
      },
      (err) => {
        console.warn("subscribeAthleteAssessments handled warning:", err?.message || err);
        // Fallback to local cache on error/offline
        callback(getLocalCache(`assessments_${uid}`) || []);
      }
    );
  } catch (e) {
    console.warn("subscribeAthleteAssessments catch:", e);
    return () => {};
  }
}

export async function getAllAthletes() {
  const s = getFirebaseServices();
  if (!s || !s.db) return getLocalCache("athletes_all") || [];

  try {
    const q = query(collection(s.db, "athletes"), orderBy("name", "asc"));
    const snapshot = await withTimeout(getDocs(q), 2500, null);
    if (snapshot && snapshot.forEach) {
      const list = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      if (list.length > 0) {
        setLocalCache("athletes_all", list);
        return list;
      }
    }
  } catch (e) {
    console.warn("getAllAthletes fallback:", e?.message || e);
  }
  return getLocalCache("athletes_all") || [];
}

export function subscribeAllAthletes(callback) {
  const s = getFirebaseServices();
  const cached = getLocalCache("athletes_all") || [];

  callback(cached);

  if (!s || !s.db) return () => {};

  try {
    const q = query(collection(s.db, "athletes"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        if (list.length > 0) {
          setLocalCache("athletes_all", list);
          callback(list);
        }
      },
      (err) => {
        console.warn("subscribeAllAthletes handled warning:", err?.message || err);
        callback(cached);
      }
    );
  } catch (e) {
    return () => {};
  }
}

export async function getAllAssessments() {
  const s = getFirebaseServices();
  if (!s || !s.db) return getLocalCache("assessments_all") || [];

  try {
    const q = query(collection(s.db, "assessments"), orderBy("date", "desc"));
    const snapshot = await withTimeout(getDocs(q), 2500, null);
    if (snapshot && snapshot.forEach) {
      const list = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      if (list.length > 0) {
        setLocalCache("assessments_all", list);
        return list;
      }
    }
  } catch (e) {
    console.warn("getAllAssessments fallback:", e?.message || e);
  }
  return getLocalCache("assessments_all") || [];
}

export function subscribeAllAssessments(callback) {
  const s = getFirebaseServices();
  const cached = getLocalCache("assessments_all") || [];
  callback(cached);

  if (!s || !s.db) return () => {};

  try {
    const q = query(collection(s.db, "assessments"), orderBy("date", "desc"));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        if (list.length > 0) {
          setLocalCache("assessments_all", list);
          callback(list);
        }
      },
      (err) => {
        console.warn("subscribeAllAssessments handled warning:", err?.message || err);
        callback(cached);
      }
    );
  } catch (e) {
    return () => {};
  }
}

export async function clearAthleteAssessments(uid) {
  // Clear local cache
  setLocalCache(`assessments_${uid}`, []);

  const s = getFirebaseServices();
  if (!s || !s.db) return;

  try {
    const asmSnap = await withTimeout(getDocs(collection(s.db, "athletes", uid, "assessments")), 2500, null);
    if (asmSnap && asmSnap.forEach) {
      const batchPromises = [];
      asmSnap.forEach((d) => {
        batchPromises.push(deleteDoc(doc(s.db, "athletes", uid, "assessments", d.id)));
        batchPromises.push(deleteDoc(doc(s.db, "assessments", d.id)));
      });
      await withTimeout(Promise.all(batchPromises), 3000);
    }

    await withTimeout(
      setDoc(
        doc(s.db, "athletes", uid),
        {
          lastAssessmentDate: null,
          stressCategory: null,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      2500
    );
  } catch (e) {
    console.warn("clearAthleteAssessments handled error:", e?.message || e);
  }
}

export * from "./aiModelV3.js";
export { default as aiModelV3 } from "./aiModelV3.js";
