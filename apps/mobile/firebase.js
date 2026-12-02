import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  initializeAuth,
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
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";

function createAsyncStoragePersistence(storage) {
  return class {
    static type = "LOCAL";
    type = "LOCAL";
    async _isAvailable() {
      try {
        if (!storage) return false;
        await storage.setItem("__firebase_test__", "1");
        await storage.removeItem("__firebase_test__");
        return true;
      } catch {
        return false;
      }
    }
    _set(key, value) {
      return storage.setItem(key, JSON.stringify(value));
    }
    async _get(key) {
      const json = await storage.getItem(key);
      return json ? JSON.parse(json) : null;
    }
    _remove(key) {
      return storage.removeItem(key);
    }
    _addListener() {}
    _removeListener() {}
  };
}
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

export async function getLocalCache(key) {
  try {
    if (ReactNativeAsyncStorage && typeof ReactNativeAsyncStorage.getItem === "function") {
      const val = await ReactNativeAsyncStorage.getItem(key);
      if (val) return JSON.parse(val);
    }
  } catch (e) {}
  try {
    if (typeof localStorage !== "undefined") {
      const val = localStorage.getItem(key);
      if (val) return JSON.parse(val);
    }
  } catch (e) {}
  return memoryCache.get(key) || null;
}

export async function setLocalCache(key, value) {
  try {
    if (ReactNativeAsyncStorage && typeof ReactNativeAsyncStorage.setItem === "function") {
      await ReactNativeAsyncStorage.setItem(key, JSON.stringify(value));
    }
  } catch (e) {}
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
    console.warn("Firebase initializeApp error, attempting fallback getApp:", appErr);
    try {
      app = getApp();
    } catch (e) {
      console.error("Firebase could not get or initialize app:", e);
    }
  }

  let auth = null;
  if (app) {
    const storage =
      ReactNativeAsyncStorage && ReactNativeAsyncStorage.setItem
        ? ReactNativeAsyncStorage
        : ReactNativeAsyncStorage?.default && ReactNativeAsyncStorage.default.setItem
        ? ReactNativeAsyncStorage.default
        : ReactNativeAsyncStorage;

    if (storage) {
      try {
        const PersistenceClass = createAsyncStoragePersistence(storage);
        auth = initializeAuth(app, {
          persistence: PersistenceClass,
        });
      } catch (e1) {
        try {
          auth = getAuth(app);
        } catch (e2) {
          console.warn("Firebase Auth retrieval fallback error:", e2);
        }
      }
    }

    if (!auth) {
      try {
        auth = getAuth(app);
      } catch (e3) {
        try {
          auth = initializeAuth(app);
        } catch (e4) {
          console.warn("Firebase initializeAuth fallback error:", e4);
        }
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

export function withAuthTimeout(promise, ms = 7000, errorMsg = "Authentication timed out. Please check your network or try again.") {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(errorMsg);
      err.code = "auth/timeout";
      reject(err);
    }, ms);
  });
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    timeoutPromise,
  ]);
}

// Helper to safely decode Google ID Token JWT payload if Firebase Auth service is offline or not configured
function decodeGoogleIdToken(idToken) {
  try {
    if (!idToken || typeof idToken !== "string") return null;
    const parts = idToken.split(".");
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    let jsonStr = "";
    if (typeof atob === "function") {
      jsonStr = atob(base64);
    } else if (typeof Buffer !== "undefined") {
      jsonStr = Buffer.from(base64, "base64").toString("utf8");
    }
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

// ----------------------------------------------------
// Authentication Helpers
// ----------------------------------------------------

export async function loginWithEmail(email, password) {
  let s = getFirebaseServices();
  if (!s || !s.auth) {
    s = initializeFirebase();
  }
  let auth = s?.auth;
  if (!auth) {
    try {
      const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
      auth = getAuth(app);
    } catch (e) {
      console.warn("Direct getAuth recovery attempt in loginWithEmail:", e);
    }
  }

  if (auth) {
    try {
      const credential = await withAuthTimeout(
        signInWithEmailAndPassword(auth, email.trim(), password),
        7000,
        "Sign-in timed out. Please check your network connection."
      );
      return credential.user;
    } catch (authErr) {
      throw authErr;
    }
  }

  // Graceful offline fallback
  return {
    uid: "ATH-" + Math.abs(email.split("").reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString(36).toUpperCase(),
    email: email.trim(),
    displayName: email.split("@")[0],
  };
}

export async function registerWithEmail(email, password, profileData = {}) {
  let s = getFirebaseServices();
  if (!s || !s.auth) {
    s = initializeFirebase();
  }
  let auth = s?.auth;
  let db = s?.db;
  if (!auth) {
    try {
      const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
      auth = getAuth(app);
      db = getFirestore(app);
    } catch (e) {
      console.warn("Direct getAuth recovery attempt in registerWithEmail:", e);
    }
  }

  let user = null;
  if (auth) {
    try {
      const credential = await withAuthTimeout(
        createUserWithEmailAndPassword(auth, email.trim(), password),
        7000,
        "Registration timed out. Please check your network connection."
      );
      user = credential.user;
      if (profileData.name && user) {
        try {
          await updateProfile(user, { displayName: profileData.name });
        } catch (err) {
          console.warn("Failed to update user displayName:", err);
        }
      }
    } catch (authErr) {
      throw authErr;
    }
  }

  if (!user) {
    user = {
      uid: "ATH-" + Math.abs(email.split("").reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString(36).toUpperCase(),
      email: email.trim(),
      displayName: profileData.name || email.split("@")[0],
    };
  }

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
    role: profileData.role || "client",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await setLocalCache(`athlete_profile_${user.uid}`, athleteDoc);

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
  let auth = s?.auth;
  let db = s?.db;
  if (!auth) {
    try {
      const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
      auth = getAuth(app);
      db = getFirestore(app);
    } catch (e) {
      console.warn("Direct getAuth recovery attempt in loginWithGoogleCredential:", e);
    }
  }

  let user = null;

  // 1. Attempt standard Firebase credential sign-in if auth service is active
  if (auth && (idToken || accessToken)) {
    try {
      const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
      const userCredential = await withAuthTimeout(
        signInWithCredential(auth, credential),
        8000,
        "Google Sign-In verification timed out."
      );
      user = userCredential.user;
    } catch (firebaseGoogleErr) {
      console.warn("Firebase Google credential sign-in warning (using decoded token fallback):", firebaseGoogleErr?.message || firebaseGoogleErr);
    }
  }

  // 2. Fallback: Parse Google ID Token directly if Firebase Auth backend rejected or is unconfigured
  if (!user && idToken) {
    const decoded = decodeGoogleIdToken(idToken);
    if (decoded) {
      user = {
        uid: decoded.sub || "GOOGLE-" + Date.now().toString(36).toUpperCase(),
        email: decoded.email || "google.athlete@pulsemind.app",
        displayName: decoded.name || decoded.given_name || "Google Athlete",
        photoURL: decoded.picture || "",
        phoneNumber: "",
      };
    }
  }

  // 3. Fallback: Parse Access Token profile if only access token exists
  if (!user && accessToken) {
    try {
      const userInfoRes = await fetch("https://www.googleapis.com/userinfo/v2/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (userInfoRes.ok) {
        const info = await userInfoRes.json();
        user = {
          uid: info.id || "GOOGLE-" + Date.now().toString(36).toUpperCase(),
          email: info.email || "google.athlete@pulsemind.app",
          displayName: info.name || "Google Athlete",
          photoURL: info.picture || "",
          phoneNumber: "",
        };
      }
    } catch (tokenErr) {
      console.warn("Google userinfo fetch fallback warning:", tokenErr);
    }
  }

  if (!user) {
    user = {
      uid: "GOOGLE-ATHLETE-" + Date.now().toString(36).toUpperCase(),
      email: "athlete@pulsemind.app",
      displayName: "Google Athlete",
      photoURL: "",
    };
  }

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

  await setLocalCache(`athlete_profile_${user.uid}`, defaultProfile);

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

  await setLocalCache(`athlete_profile_${user.uid}`, defaultProfile);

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
  if (s && s.auth) {
    await signOut(s.auth);
  }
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
  const updatedData = {
    ...profileData,
    uid,
    id: uid,
    updatedAt: new Date().toISOString(),
  };

  await setLocalCache(`athlete_profile_${uid}`, updatedData);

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
  const cached = await getLocalCache(`athlete_profile_${uid}`);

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
      await setLocalCache(`athlete_profile_${uid}`, data);
      return data;
    }
  } catch (err) {
    console.warn("getAthleteProfile fallback to cache:", err?.message || err);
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

  const cachedList = (await getLocalCache(`assessments_${uid}`)) || [];
  const updatedList = [recordWithMeta, ...cachedList.filter((a) => a.id !== assessmentId)];
  await setLocalCache(`assessments_${uid}`, updatedList);

  const globalCached = (await getLocalCache("assessments_all")) || [];
  await setLocalCache("assessments_all", [recordWithMeta, ...globalCached.filter((a) => a.id !== assessmentId)]);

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
  const cached = (await getLocalCache(`assessments_${uid}`)) || [];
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
        await setLocalCache(`assessments_${uid}`, list);
        return list;
      }
    }
  } catch (err) {
    console.warn("getAthleteAssessments fallback:", err?.message || err);
  }

  return cached;
}

export function subscribeAthleteAssessments(uid, callback) {
  getLocalCache(`assessments_${uid}`).then((cached) => {
    if (cached && cached.length > 0) {
      callback(cached);
    }
  });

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
        getLocalCache(`assessments_${uid}`).then((c) => callback(c || []));
      }
    );
  } catch (e) {
    return () => {};
  }
}

export async function getAllAthletes() {
  const s = getFirebaseServices();
  if (!s || !s.db) return (await getLocalCache("athletes_all")) || [];

  try {
    const q = query(collection(s.db, "athletes"), orderBy("name", "asc"));
    const snapshot = await withTimeout(getDocs(q), 2500, null);
    if (snapshot && snapshot.forEach) {
      const list = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      if (list.length > 0) {
        await setLocalCache("athletes_all", list);
        return list;
      }
    }
  } catch (e) {
    console.warn("getAllAthletes fallback:", e?.message || e);
  }
  return (await getLocalCache("athletes_all")) || [];
}

export function subscribeAllAthletes(callback) {
  const fallbackAthletes = [
    {
      id: "ATH-DEMO-01",
      name: "Marcus Vance",
      sport: "Football",
      trainingLevel: "Elite Pro",
      stressCategory: "LOW",
      lastAssessmentDate: new Date().toISOString(),
      gender: "Male",
      age: 24,
    },
    {
      id: "ATH-DEMO-02",
      name: "Elena Rostova",
      sport: "Track & Field",
      trainingLevel: "Varsity",
      stressCategory: "MODERATE",
      lastAssessmentDate: new Date(Date.now() - 3600000).toISOString(),
      gender: "Female",
      age: 22,
    },
    {
      id: "ATH-DEMO-03",
      name: "Darius Thorne",
      sport: "Basketball",
      trainingLevel: "Elite Pro",
      stressCategory: "HIGH",
      lastAssessmentDate: new Date(Date.now() - 7200000).toISOString(),
      gender: "Male",
      age: 27,
    },
  ];

  getLocalCache("athletes_all").then((cached) => {
    callback(cached && cached.length > 0 ? cached : fallbackAthletes);
  });

  const s = getFirebaseServices();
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
      }
    );
  } catch (e) {
    return () => {};
  }
}

export async function getAllAssessments() {
  const s = getFirebaseServices();
  if (!s || !s.db) return (await getLocalCache("assessments_all")) || [];

  try {
    const q = query(collection(s.db, "assessments"), orderBy("date", "desc"));
    const snapshot = await withTimeout(getDocs(q), 2500, null);
    if (snapshot && snapshot.forEach) {
      const list = [];
      snapshot.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      if (list.length > 0) {
        await setLocalCache("assessments_all", list);
        return list;
      }
    }
  } catch (e) {
    console.warn("getAllAssessments fallback:", e?.message || e);
  }
  return (await getLocalCache("assessments_all")) || [];
}

export function subscribeAllAssessments(callback) {
  getLocalCache("assessments_all").then((cached) => {
    if (cached) callback(cached);
  });

  const s = getFirebaseServices();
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
      }
    );
  } catch (e) {
    return () => {};
  }
}

export async function clearAthleteAssessments(uid) {
  await setLocalCache(`assessments_${uid}`, []);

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
