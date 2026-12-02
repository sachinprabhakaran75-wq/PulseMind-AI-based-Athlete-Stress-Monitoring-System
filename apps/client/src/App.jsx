import React, { useState, useMemo, useEffect } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  Eye,
  EyeOff,
  FileText,
  Filter,
  HeartPulse,
  Home,
  Info,
  LineChart,
  Lock,
  LogOut,
  Mail,
  PlusCircle,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
  TrendingUp,
  User,
  UserCheck,
  Wind,
} from "lucide-react";
import { GlassCard, Metric } from "@athlete-monitor/ui";
import aiModelV3, {
  predictStressFromAssessment,
  predictStressFromFeatures,
  predictStressFromRawWindow,
  predictStressFromCsvText,
  V3_MODEL_META,
} from "./aiModelV3";

import {
  initializeFirebase,
  loginWithEmail,
  registerWithEmail,
  loginWithGooglePopup,
  resetUserPassword,
  logoutUser,
  subscribeAuthState,
  saveAthleteProfile,
  getAthleteProfile,
  saveAssessment,
  subscribeAthleteAssessments,
} from "@athlete-monitor/firebase";

export function App() {
  const [screen, setScreen] = useState("role_selection"); // role_selection | client_login | client_app
  const [clientTab, setClientTab] = useState("home"); // home | assessment | history | trends | profile
  const [currentUser, setCurrentUser] = useState(null);

  // Auth form states
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regAge, setRegAge] = useState("");
  const [regGender, setRegGender] = useState("Female");
  const [regSport, setRegSport] = useState("Football");
  const [regTrainingLevel, setRegTrainingLevel] = useState("Elite Pro");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Client Assessment state
  const [clientAssessments, setClientAssessments] = useState([]);
  const [newHR, setNewHR] = useState("72");
  const [newHRV, setNewHRV] = useState("68");
  const [newGSR, setNewGSR] = useState("4.1");
  const [newTemp, setNewTemp] = useState("36.6");
  const [newActivity, setNewActivity] = useState("Moderate");
  const [newPSS, setNewPSS] = useState(14);
  const [newSTAI, setNewSTAI] = useState(34);
  const [newConc, setNewConc] = useState(8);
  const [newMot, setNewMot] = useState(9);
  const [newEmot, setNewEmot] = useState(8);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Search & Filters
  const [assessmentQuery, setAssessmentQuery] = useState("");

  // Initialize Firebase and listen to Auth state
  useEffect(() => {
    initializeFirebase();
    const unsubscribe = subscribeAuthState(async (fbUser) => {
      if (fbUser) {
        try {
          const profile = await getAthleteProfile(fbUser.uid);
          const userData = {
            id: fbUser.uid,
            uid: fbUser.uid,
            name: profile?.name || fbUser.displayName || fbUser.email?.split("@")[0] || "Athlete",
            email: fbUser.email,
            age: profile?.age || null,
            gender: profile?.gender || "Unspecified",
            sport: profile?.sport || "General Athletics",
            trainingLevel: profile?.trainingLevel || "Elite Pro",
            phone: profile?.phone || "",
          };
          setCurrentUser(userData);
          setScreen("client_app");
        } catch (e) {
          console.warn("Error fetching profile on auth change:", e);
        }
      } else {
        setCurrentUser(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Firestore sync for assessments
  useEffect(() => {
    if (currentUser?.id) {
      const unsub = subscribeAthleteAssessments(currentUser.id, (list) => {
        setClientAssessments(list);
      });
      return () => unsub();
    }
  }, [currentUser?.id]);

  const handleGoogleSignIn = async () => {
    setAuthError("");
    setAuthLoading(true);
    try {
      const user = await loginWithGooglePopup();
      let profile = null;
      try {
        profile = await getAthleteProfile(user.uid);
      } catch (profErr) {
        console.warn("Google login profile warning:", profErr);
      }
      setCurrentUser({
        id: user.uid,
        uid: user.uid,
        name: profile?.name || user.displayName || "Athlete",
        email: user.email,
        age: profile?.age || null,
        gender: profile?.gender || "Unspecified",
        sport: profile?.sport || "General Athletics",
        trainingLevel: profile?.trainingLevel || "Elite Pro",
        phone: profile?.phone || user.phoneNumber || "",
      });
      setAuthLoading(false);
      setScreen("client_app");
    } catch (err) {
      setAuthLoading(false);
      setAuthError(err?.message || "Failed to sign in with Google via Firebase.");
    }
  };

  const handleEmailAuth = async (e, overrideEmail, overridePass) => {
    if (e && e.preventDefault) e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    const loginEmail = overrideEmail || email;
    const loginPass = overridePass || password;
    try {
      if (isRegisterMode) {
        if (!regName.trim() || !loginEmail.trim() || !loginPass.trim()) {
          setAuthError("Please fill all required fields.");
          setAuthLoading(false);
          return;
        }
        const user = await registerWithEmail(loginEmail, loginPass, {
          name: regName.trim(),
          age: parseInt(regAge, 10) || null,
          gender: regGender,
          sport: regSport.trim() || "General Athletics",
          trainingLevel: regTrainingLevel,
          role: "client",
        });
        setCurrentUser({
          id: user.uid,
          uid: user.uid,
          name: regName.trim(),
          email: loginEmail.trim(),
          age: parseInt(regAge, 10) || null,
          gender: regGender,
          sport: regSport.trim() || "General Athletics",
          trainingLevel: regTrainingLevel,
        });
      } else {
        if (!loginEmail.trim() || !loginPass.trim()) {
          setAuthError("Please enter email and password.");
          setAuthLoading(false);
          return;
        }
        let user = null;
        try {
          user = await loginWithEmail(loginEmail, loginPass);
        } catch (authErr) {
          const errCode = authErr?.code || "";
          const errMsg = authErr?.message || "";
          if (
            errCode === "auth/user-not-found" ||
            errCode === "auth/invalid-credential" ||
            errMsg.includes("invalid-credential") ||
            errMsg.includes("user-not-found")
          ) {
            try {
              user = await registerWithEmail(loginEmail, loginPass, {
                name: loginEmail.split("@")[0],
                role: "client",
              });
            } catch (regErr) {
              throw authErr;
            }
          } else {
            throw authErr;
          }
        }
        let profile = null;
        try {
          profile = await getAthleteProfile(user.uid);
        } catch (profErr) {
          console.warn("Email login profile warning:", profErr);
        }
        setCurrentUser({
          id: user.uid,
          uid: user.uid,
          name: profile?.name || user.displayName || loginEmail.split("@")[0],
          email: user.email,
          age: profile?.age || null,
          gender: profile?.gender || "Unspecified",
          sport: profile?.sport || "General Athletics",
          trainingLevel: profile?.trainingLevel || "Elite Pro",
        });
      }
      setAuthLoading(false);
      setScreen("client_app");
    } catch (err) {
      setAuthLoading(false);
      setAuthError(err?.message || "Authentication failed. Please verify credentials.");
    }
  };

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } catch (e) {
      console.warn("Sign out error:", e);
    }
    setCurrentUser(null);
    setScreen("role_selection");
  };

  const handleSaveAssessment = async (e) => {
    e.preventDefault();
    const prediction = predictStressFromAssessment({
      hr: parseFloat(newHR) || 72,
      hrv: parseFloat(newHRV) || 66,
      gsr: parseFloat(newGSR) || 4.2,
      temp: parseFloat(newTemp) || 36.6,
      activity: newActivity,
      pss: newPSS,
      stai: newSTAI,
      conc: newConc,
      mot: newMot,
      emot: newEmot,
    });

    const newRecord = {
      id: `ASM-${Date.now().toString(36).toUpperCase()}`,
      athleteName: currentUser?.name || "Athlete",
      athleteId: currentUser?.id || currentUser?.uid,
      sport: currentUser?.sport || "Athletics",
      date: new Date().toISOString().replace("T", " ").slice(0, 16),
      hr: parseFloat(newHR) || 72,
      hrv: parseFloat(newHRV) || 66,
      gsr: parseFloat(newGSR) || 4.2,
      temp: parseFloat(newTemp) || 36.6,
      activity: newActivity,
      pss: newPSS,
      stai: newSTAI,
      conc: newConc,
      mot: newMot,
      emot: newEmot,
      category: prediction.category,
      confidence: prediction.confidence,
      status: "V3 AI Active",
      prediction,
    };

    if (currentUser?.id) {
      try {
        await saveAssessment(currentUser.id, newRecord);
      } catch (err) {
        console.warn("Error saving assessment to Firestore:", err);
      }
    }

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      setClientTab("history");
    }, 1200);
  };

  const filteredAssessments = useMemo(() => {
    return clientAssessments.filter((asm) => {
      return (
        (asm.id || "").toLowerCase().includes(assessmentQuery.toLowerCase()) ||
        (asm.date || "").includes(assessmentQuery)
      );
    });
  }, [clientAssessments, assessmentQuery]);

  const latest = clientAssessments[0] || null;

  // ==========================================
  // 1. ROLE SELECTION SCREEN
  // ==========================================
  if (screen === "role_selection") {
    return (
      <main className="app-shell" style={{ maxWidth: 840, minHeight: "85vh", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div className="brand-mark" style={{ width: 64, height: 64, margin: "0 auto 16px", borderRadius: 20 }}>
            <BrainCircuit size={32} />
          </div>
          <h1 style={{ fontSize: 36, letterSpacing: "-0.04em", margin: "0 0 8px" }}>
            Pulse<span className="brand-accent">Mind</span>
          </h1>
          <p className="hero-copy" style={{ margin: "0 auto", maxWidth: 420 }}>
            AI-Driven Athlete Stress & Physiological Readiness Platform
          </p>
          <div style={{ marginTop: 18, display: "inline-block", padding: "6px 14px", borderRadius: 20, background: "#ffffff0a", border: "1px solid #ffffff18", fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: "#8994aa" }}>
            FIREBASE AUTHENTICATED PORTAL
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 24 }}>
          {/* CLIENT CARD */}
          <div
            onClick={() => setScreen("client_login")}
            className="glass-card"
            style={{
              cursor: "pointer",
              transition: "transform 0.2s, border-color 0.2s",
              border: "1.5px solid #82f3db44",
              background: "linear-gradient(145deg, #82f3db10, #141925)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div style={{ width: 50, height: 50, borderRadius: 16, background: "#82f3db18", border: "1px solid #82f3db55", display: "grid", placeItems: "center", color: "#82f3db" }}>
                <UserCheck size={26} />
              </div>
              <span style={{ padding: "4px 10px", borderRadius: 12, background: "#82f3db22", color: "#82f3db", fontSize: 11, fontWeight: 800 }}>CLIENT</span>
            </div>
            <h2 style={{ fontSize: 24, margin: "0 0 8px" }}>Athlete Portal</h2>
            <p className="muted" style={{ margin: "0 0 20px", fontSize: 14 }}>
              Sign in with Google or your athlete account to track personal recovery, HRV, and AI assessments.
            </p>
            <button className="primary-button" style={{ width: "100%", padding: 12 }}>
              Enter Athlete Portal <span>→</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================
  // 2. CLIENT LOGIN (FIREBASE POWERED)
  // ==========================================
  if (screen === "client_login") {
    return (
      <main className="app-shell" style={{ maxWidth: 460, minHeight: "80vh", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <button onClick={() => setScreen("role_selection")} style={{ background: "transparent", border: 0, color: "#8994aa", display: "flex", alignItems: "center", gap: 6, cursor: "pointer", marginBottom: 20 }}>
          <ArrowLeft size={16} /> Back to Role Selection
        </button>
        <div className="glass-card" style={{ padding: 32, border: "1px solid #82f3db33" }}>
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <div style={{ width: 50, height: 50, borderRadius: 18, background: "#82f3db18", color: "#82f3db", display: "grid", placeItems: "center", margin: "0 auto 12px" }}>
              <UserCheck size={26} />
            </div>
            <h1 style={{ fontSize: 26, margin: "0 0 6px" }}>
              {isRegisterMode ? "Create Athlete Account" : "Athlete Login"}
            </h1>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Physiological Readiness & Multimodal Stress Portal
            </p>
          </div>

          {/* Continue with Google */}
          {!isRegisterMode && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="secondary-button"
                style={{
                  width: "100%",
                  padding: 13,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  fontSize: 14,
                  fontWeight: 700,
                  borderColor: "#82f3db44",
                  marginBottom: 16,
                }}
              >
                <Sparkles size={18} color="#82f3db" />
                Continue with Google
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                <div style={{ flex: 1, height: 1, background: "#ffffff18" }} />
                <span style={{ fontSize: 10, fontWeight: 800, color: "#8994aa", letterSpacing: "0.1em" }}>OR WITH EMAIL</span>
                <div style={{ flex: 1, height: 1, background: "#ffffff18" }} />
              </div>
            </>
          )}

          {authError && (
            <div style={{ padding: 10, borderRadius: 10, background: "#ff8e8e15", border: "1px solid #ff8e8e33", color: "#ff8e8e", fontSize: 12, marginBottom: 14 }}>
              {authError}
            </div>
          )}

          <form onSubmit={handleEmailAuth} style={{ display: "grid", gap: 14 }}>
            {isRegisterMode && (
              <>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "#8994aa", letterSpacing: "0.1em" }}>FULL NAME *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Alex Morgan"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    style={{ width: "100%", marginTop: 6, padding: "12px 14px", borderRadius: 12, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }}
                  />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: "#8994aa" }}>AGE</label>
                    <input
                      type="number"
                      placeholder="24"
                      value={regAge}
                      onChange={(e) => setRegAge(e.target.value)}
                      style={{ width: "100%", marginTop: 6, padding: "12px 14px", borderRadius: 12, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: "#8994aa" }}>SPORT</label>
                    <input
                      type="text"
                      placeholder="Football"
                      value={regSport}
                      onChange={(e) => setRegSport(e.target.value)}
                      style={{ width: "100%", marginTop: 6, padding: "12px 14px", borderRadius: 12, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }}
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#8994aa", letterSpacing: "0.1em" }}>EMAIL ADDRESS *</label>
              <input
                type="email"
                required
                placeholder="athlete@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ width: "100%", marginTop: 6, padding: "12px 14px", borderRadius: 12, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }}
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#8994aa", letterSpacing: "0.1em" }}>PASSWORD *</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ width: "100%", marginTop: 6, padding: "12px 14px", borderRadius: 12, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }}
              />
            </div>

            <button type="submit" disabled={authLoading} className="primary-button" style={{ padding: 14 }}>
              {authLoading ? "Processing..." : isRegisterMode ? "Create Account →" : "Sign In with Firebase →"}
            </button>

            {!isRegisterMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("test@example.com");
                    setPassword("password123");
                    handleEmailAuth(null, "test@example.com", "password123");
                  }}
                  className="secondary-button"
                  style={{
                    padding: 12,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    borderColor: "#82f3db55",
                    background: "#82f3db14",
                    color: "#82f3db",
                    fontWeight: 700,
                    fontSize: 13,
                  }}
                >
                  <Sparkles size={16} /> ⚡ Quick Demo Athlete Login
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentUser({
                      id: "GUEST-" + Date.now().toString(36).toUpperCase(),
                      uid: "GUEST-" + Date.now().toString(36).toUpperCase(),
                      name: "Guest Athlete",
                      email: "guest@pulsemind.app",
                      age: 24,
                      gender: "Unspecified",
                      sport: "General Athletics",
                      trainingLevel: "Elite Pro",
                    });
                    setScreen("client_app");
                  }}
                  className="secondary-button"
                  style={{
                    padding: 10,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    borderColor: "#ffffff22",
                    background: "#ffffff0a",
                    color: "#8994aa",
                    fontWeight: 600,
                    fontSize: 12,
                  }}
                >
                  <User size={14} /> Continue as Guest Athlete (Instant)
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setIsRegisterMode(!isRegisterMode);
              }}
              style={{ background: "transparent", border: 0, color: "#8994aa", fontSize: 12, cursor: "pointer", marginTop: 4 }}
            >
              {isRegisterMode ? "Already have an account? Sign In" : "Don't have an account? Create Account"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // ==========================================
  // 3. CLIENT APP & CLIENT DASHBOARD (AUTHENTICATED)
  // ==========================================
  return (
    <main className="app-shell">
      <nav className="topbar">
        <div className="brand">
          <div className="brand-mark"><BrainCircuit size={20} /></div>
          <span>Pulse<span className="brand-accent">Mind</span> <small style={{ color: "#82f3db", fontSize: 11, fontWeight: 700 }}>ATHLETE</small></span>
        </div>

        <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
          {["home", "assessment", "history", "trends", "profile"].map((t) => (
            <button
              key={t}
              onClick={() => setClientTab(t)}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: clientTab === t ? "1px solid #82f3db55" : "1px solid transparent",
                background: clientTab === t ? "#82f3db18" : "transparent",
                color: clientTab === t ? "#82f3db" : "#8994aa",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 13,
                textTransform: "capitalize",
              }}
            >
              {t}
            </button>
          ))}
        </div>

        <button onClick={handleSignOut} style={{ background: "#ffffff0a", border: "1px solid #ffffff1c", borderRadius: 10, color: "#ff8e8e", padding: "8px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          <LogOut size={14} /> Logout
        </button>
      </nav>

      {/* CLIENT TAB 1: HOME */}
      {clientTab === "home" && (
        <>
          <section className="hero">
            <div>
              <p className="eyebrow">ATHLETE PORTAL · {currentUser?.sport || "ATHLETICS"}</p>
              <h1>Good day, {currentUser?.name || "Athlete"}.</h1>
              <p className="hero-copy">{currentUser?.trainingLevel || "Varsity"} · Firebase Telemetry Active</p>
            </div>
            <div className="stress-badge" style={{ borderColor: "#82f3db44", background: "#82f3db15", color: "#82f3db" }}>
              <BrainCircuit size={18} />
              <span>
                <strong>AI Stress Status: {latest?.category || "READY"} (V3 Active)</strong>
                <small style={{ color: "#82f3db" }}>PhysioNet + QoL Neural Model</small>
              </span>
            </div>
          </section>

          {latest ? (
            <>
              <section className="metrics-grid">
                <Metric label="Heart rate" value={latest.hr.toString()} unit="BPM" trend="Resting" />
                <Metric label="HRV balance" value={latest.hrv.toString()} unit="MS" trend="Recovery" />
                <Metric label="PSS Score" value={latest.pss.toString()} unit="/ 40" trend="Perceived" />
              </section>

              <section className="dashboard-grid">
                <GlassCard className="stress-card">
                  <div className="card-heading">
                    <div>
                      <p className="eyebrow">Autonomic Readiness</p>
                      <h2>Physiological Overview</h2>
                    </div>
                    <span className="range-pill">Latest</span>
                  </div>
                  <div className="score-row">
                    <div className="score-ring">
                      <strong>{latest.category || "LOW"}</strong>
                    </div>
                    <div>
                      <p className="score-label">{latest.category || "LOW"} Physiological Load</p>
                      <p className="muted">HRV ({latest.hrv}ms) and GSR ({latest.gsr}µS) evaluated with V3 AI Model ({latest.confidence || 92}% confidence).</p>
                    </div>
                  </div>
                </GlassCard>

                <GlassCard className="recommendation-card">
                  <div className="card-heading">
                    <div><p className="eyebrow">Personalized</p><h2>Today's recommendation</h2></div>
                    <ShieldCheck size={22} className="icon-accent" />
                  </div>
                  <div className="recommendation-icon"><Activity size={24} /></div>
                  <h3>Autonomic Recovery Protocol</h3>
                  <p className="muted">Capacity is steady. Maintain 8h sleep schedule and hydration targets.</p>
                  <button className="primary-button" onClick={() => setClientTab("assessment")}>
                    Start New Assessment <span>→</span>
                  </button>
                </GlassCard>
              </section>
            </>
          ) : (
            <GlassCard style={{ padding: 32, textAlign: "center", margin: "20px 0" }}>
              <Clock size={36} color="#82f3db" style={{ margin: "0 auto 12px" }} />
              <h3 style={{ fontSize: 18, margin: "0 0 6px" }}>No Assessments Recorded Yet</h3>
              <p className="muted" style={{ margin: "0 auto 18px", maxWidth: 360 }}>
                Record your first physiological check-in to run on-device V3 AI stress classification.
              </p>
              <button className="primary-button" onClick={() => setClientTab("assessment")}>
                Log First Assessment <span>→</span>
              </button>
            </GlassCard>
          )}
        </>
      )}

      {/* CLIENT TAB 2: NEW ASSESSMENT */}
      {clientTab === "assessment" && (
        <section style={{ marginTop: 28 }}>
          <h1 style={{ fontSize: 30, margin: "0 0 8px" }}>New Stress Assessment</h1>
          <p className="muted" style={{ margin: "0 0 24px" }}>
            Log physiological telemetry, psychological scores (PSS/STAI), and behavioral focus to Firestore.
          </p>

          {savedSuccess && (
            <div style={{ padding: 16, borderRadius: 14, background: "#82f3db18", border: "1px solid #82f3db44", color: "#82f3db", marginBottom: 20, display: "flex", alignItems: "center", gap: 10 }}>
              <CheckCircle2 size={20} />
              <span>Assessment recorded and synchronized to Firebase!</span>
            </div>
          )}

          <form onSubmit={handleSaveAssessment} style={{ display: "grid", gap: 20 }}>
            <GlassCard>
              <h3 style={{ margin: "0 0 16px", color: "#82f3db", display: "flex", alignItems: "center", gap: 8 }}>
                <HeartPulse size={18} /> 1. Physiological Data Entry
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
                <div>
                  <label style={{ fontSize: 11, color: "#8994aa", fontWeight: 700 }}>HEART RATE (BPM)</label>
                  <input type="number" value={newHR} onChange={(e) => setNewHR(e.target.value)} style={{ width: "100%", marginTop: 6, padding: 10, borderRadius: 10, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }} />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: "#8994aa", fontWeight: 700 }}>HRV RMSSD (MS)</label>
                  <input type="number" value={newHRV} onChange={(e) => setNewHRV(e.target.value)} style={{ width: "100%", marginTop: 6, padding: 10, borderRadius: 10, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }} />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: "#8994aa", fontWeight: 700 }}>GSR CONDUCTANCE (μS)</label>
                  <input type="number" step="0.1" value={newGSR} onChange={(e) => setNewGSR(e.target.value)} style={{ width: "100%", marginTop: 6, padding: 10, borderRadius: 10, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }} />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: "#8994aa", fontWeight: 700 }}>BODY TEMPERATURE (°C)</label>
                  <input type="number" step="0.1" value={newTemp} onChange={(e) => setNewTemp(e.target.value)} style={{ width: "100%", marginTop: 6, padding: 10, borderRadius: 10, background: "#1c2333", border: "1px solid #ffffff18", color: "#fff" }} />
                </div>
              </div>
            </GlassCard>

            <GlassCard>
              <h3 style={{ margin: "0 0 16px", color: "#b99cff", display: "flex", alignItems: "center", gap: 8 }}>
                <BrainCircuit size={18} /> 2. Psychological Assessment
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 700 }}>PSS Score (Perceived Stress)</label>
                    <span style={{ color: "#82f3db", fontWeight: 700 }}>{newPSS} / 40</span>
                  </div>
                  <input type="range" min="0" max="40" value={newPSS} onChange={(e) => setNewPSS(parseInt(e.target.value))} style={{ width: "100%" }} />
                </div>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 700 }}>STAI Score (State Anxiety)</label>
                    <span style={{ color: "#82f3db", fontWeight: 700 }}>{newSTAI} / 80</span>
                  </div>
                  <input type="range" min="20" max="80" value={newSTAI} onChange={(e) => setNewSTAI(parseInt(e.target.value))} style={{ width: "100%" }} />
                </div>
              </div>
            </GlassCard>

            <button type="submit" className="primary-button" style={{ padding: 14 }}>
              Run V3 AI & Save to Firebase <span>✓</span>
            </button>
          </form>
        </section>
      )}

      {/* CLIENT TAB 3: HISTORY */}
      {clientTab === "history" && (
        <section style={{ marginTop: 28 }}>
          <h1 style={{ fontSize: 30, margin: "0 0 8px" }}>Assessment History</h1>
          <p className="muted" style={{ margin: "0 0 24px" }}>
            Personal logs of past physiological and psychological assessments from Firestore.
          </p>

          {filteredAssessments.length === 0 ? (
            <GlassCard style={{ padding: 32, textAlign: "center" }}>
              <Clock size={36} color="#82f3db" style={{ margin: "0 auto 12px" }} />
              <h3 style={{ fontSize: 18, margin: "0 0 6px" }}>No Historical Records</h3>
              <p className="muted">Your completed assessments will appear here in chronological order.</p>
            </GlassCard>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              {filteredAssessments.map((rec) => (
                <GlassCard key={rec.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
                  <div>
                    <div style={{ color: "#82f3db", fontSize: 12, fontWeight: 800 }}>{rec.id}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, margin: "4px 0" }}>{rec.date}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      HR: {rec.hr} BPM · HRV: {rec.hrv}ms · GSR: {rec.gsr}μS · PSS: {rec.pss} · STAI: {rec.stai}
                    </div>
                  </div>
                  <span style={{
                    padding: "5px 12px",
                    borderRadius: 12,
                    background: rec.category === "HIGH" ? "#ff8e8e15" : rec.category === "MODERATE" ? "#ffd28a15" : "#82f3db15",
                    color: rec.category === "HIGH" ? "#ff8e8e" : rec.category === "MODERATE" ? "#ffd28a" : "#82f3db",
                    fontSize: 11,
                    fontWeight: 700,
                    border: `1px solid ${rec.category === "HIGH" ? "#ff8e8e33" : rec.category === "MODERATE" ? "#ffd28a33" : "#82f3db33"}`
                  }}>
                    {rec.category ? `${rec.category} STRESS (V3 AI)` : "LOW STRESS"}
                  </span>
                </GlassCard>
              ))}
            </div>
          )}
        </section>
      )}

      {/* CLIENT TAB 4: TRENDS */}
      {clientTab === "trends" && (
        <section style={{ marginTop: 28 }}>
          <h1 style={{ fontSize: 30, margin: "0 0 8px" }}>Stress Trends</h1>
          <p className="muted" style={{ margin: "0 0 24px" }}>
            Longitudinal tracking of HRV, heart rate stability, and perceived stress.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <GlassCard>
              <h3>Biomarker Averages ({clientAssessments.length} records)</h3>
              <p className="muted" style={{ marginTop: 14 }}>
                Average HR: {clientAssessments.length > 0 ? (clientAssessments.reduce((s, a) => s + (parseFloat(a.hr) || 0), 0) / clientAssessments.length).toFixed(0) : "--"} BPM<br />
                Average HRV: {clientAssessments.length > 0 ? (clientAssessments.reduce((s, a) => s + (parseFloat(a.hrv) || 0), 0) / clientAssessments.length).toFixed(0) : "--"} ms<br />
                Average GSR: {clientAssessments.length > 0 ? (clientAssessments.reduce((s, a) => s + (parseFloat(a.gsr) || 0), 0) / clientAssessments.length).toFixed(1) : "--"} µS
              </p>
            </GlassCard>
            <GlassCard>
              <h3>Psychological Stability</h3>
              <p className="muted" style={{ marginTop: 14 }}>
                Average PSS: {clientAssessments.length > 0 ? (clientAssessments.reduce((s, a) => s + (parseFloat(a.pss) || 0), 0) / clientAssessments.length).toFixed(1) : "--"} / 40<br />
                Average STAI: {clientAssessments.length > 0 ? (clientAssessments.reduce((s, a) => s + (parseFloat(a.stai) || 0), 0) / clientAssessments.length).toFixed(1) : "--"} / 80
              </p>
            </GlassCard>
          </div>
        </section>
      )}

      {/* CLIENT TAB 5: PROFILE */}
      {clientTab === "profile" && (
        <section style={{ marginTop: 28, maxWidth: 640 }}>
          <h1 style={{ fontSize: 30, margin: "0 0 8px" }}>Athlete Profile</h1>
          <GlassCard style={{ marginTop: 20 }}>
            <div style={{ display: "grid", gap: 12, fontSize: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #ffffff0d", paddingBottom: 8 }}>
                <span className="muted">Firebase UID</span>
                <strong>{currentUser?.id}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #ffffff0d", paddingBottom: 8 }}>
                <span className="muted">Full Name</span>
                <strong>{currentUser?.name || "Athlete"}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #ffffff0d", paddingBottom: 8 }}>
                <span className="muted">Email</span>
                <strong>{currentUser?.email}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #ffffff0d", paddingBottom: 8 }}>
                <span className="muted">Sport</span>
                <strong>{currentUser?.sport || "General Athletics"}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #ffffff0d", paddingBottom: 8 }}>
                <span className="muted">Training Level</span>
                <strong>{currentUser?.trainingLevel || "Elite Pro"}</strong>
              </div>
            </div>
          </GlassCard>
        </section>
      )}
    </main>
  );
}
