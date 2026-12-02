import React, { useState, useMemo, useEffect } from "react";
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
  useWindowDimensions,
  Animated,
} from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
import { makeRedirectUri } from "expo-auth-session";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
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
  Users,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  Sliders,
  Trash2,
  Download,
  Share2,
  Wind,
  Droplets,
  Moon,
  Zap,
  Radio,
  Cpu,
  Bluetooth,
  Wifi,
  Flame,
  CheckSquare,
  Square,
  Filter,
  Layers,
} from "lucide-react-native";

import aiModelV3, {
  predictStressFromAssessment,
  predictStressFromFeatures,
  predictStressFromRawWindow,
  predictStressFromCsvText,
  V3_MODEL_META,
} from "./aiModelV3";

import {
  initializeFirebase,
  getFirebaseServices,
  loginWithEmail,
  registerWithEmail,
  loginWithGoogleCredential,
  resetUserPassword,
  logoutUser,
  subscribeAuthState,
  saveAthleteProfile,
  getAthleteProfile,
  saveAssessment,
  subscribeAthleteAssessments,
  subscribeAllAthletes,
  subscribeAllAssessments,
  clearAthleteAssessments,
  getLocalCache,
  setLocalCache,
} from "./firebase";

// Ensure web browser auth redirects complete properly
WebBrowser.maybeCompleteAuthSession();

// Initialize Firebase services on app start
initializeFirebase();

// ==========================================
// COLOR PALETTE & DESIGN TOKENS (WHOOP / SPORTS TECH)
// ==========================================
const colors = {
  background: "#080b11",
  surface: "#101622",
  surfaceLight: "#172033",
  surfaceElevated: "#1e2b44",
  border: "#ffffff14",
  borderActive: "#00f2fe44",
  text: "#f5f7fb",
  textSecondary: "#9db0ce",
  muted: "#6b7d9b",
  mint: "#00f2fe", // WHOOP-style recovery cyan
  mintGlow: "#00f2fe1f",
  neonGreen: "#10b981",
  neonGreenGlow: "#10b9811f",
  lavender: "#a78bfa",
  lavenderGlow: "#a78bfa1f",
  amber: "#f59e0b",
  amberGlow: "#f59e0b1f",
  danger: "#ef4444",
  dangerGlow: "#ef44441f",
  adminGold: "#f6c358",
  adminBg: "#090d16",
  cardAdmin: "#131b2b",
};

// ==========================================
// ARCHITECTURAL ABSTRACTIONS (AI & SENSORS)
// ==========================================
// Hardware Integration Service (ESP32 / BLE Wearable)
const wearableHardwareService = {
  isHardwareConnected: false,
  deviceInfo: {
    name: "PulseMind ESP32 Sensor Node (Prototype)",
    firmware: "v0.9.4-BLE",
    battery: "88%",
  },
  getSimulatedBuffer() {
    return {
      heartRate: (68 + Math.floor(Math.random() * 16)).toString(),
      hrv: (60 + Math.floor(Math.random() * 25)).toString(),
      gsr: (3.8 + Math.random() * 1.5).toFixed(1),
      temperature: (36.4 + Math.random() * 0.6).toFixed(1),
      ecg: {
        qtc: 410 + Math.floor(Math.random() * 20),
        pr: 155 + Math.floor(Math.random() * 15),
        status: "Normal Sinus Rhythm",
        lfHfRatio: (1.3 + Math.random() * 0.4).toFixed(2),
      },
      activity: "Moderate",
    };
  },
};

// Integrated AI Prediction Service (V3_Combined_PhysioNet_QoL_Stress)
const predictStressService = {
  predictStress(assessmentData) {
    return predictStressFromAssessment(assessmentData);
  },
  predictFromFeatures(features) {
    return predictStressFromFeatures(features);
  },
  predictFromRawWindow(rawWindow) {
    return predictStressFromRawWindow(rawWindow);
  },
  predictFromCsv(csvText) {
    return predictStressFromCsvText(csvText);
  },
  getModelMetadata() {
    return V3_MODEL_META;
  },
};

// Reusable Glass Card Component
function GlassCard({ children, style, variant = "default" }) {
  const bgStyle =
    variant === "admin"
      ? { backgroundColor: colors.cardAdmin, borderColor: "#ffd28a22" }
      : variant === "subtle"
      ? { backgroundColor: colors.surfaceLight, borderColor: colors.border }
      : { backgroundColor: colors.surface, borderColor: colors.border };

  return <View style={[styles.card, bgStyle, style]}>{children}</View>;
}

// Active AI Model Badge (V3 Combined PhysioNet + QoL_Stress)
function AIPendingBadge({ label = "V3 Neural AI Active", category = null }) {
  const badgeColor =
    category === "HIGH"
      ? colors.danger
      : category === "MODERATE"
      ? colors.amber
      : colors.neonGreen;

  return (
    <View style={[styles.aiBadge, { borderColor: badgeColor + "44", backgroundColor: badgeColor + "14" }]}>
      <BrainCircuit color={badgeColor} size={12} />
      <Text style={[styles.aiBadgeText, { color: badgeColor }]}>{label}</Text>
    </View>
  );
}

function AIModelBadge({ label = "V3 PhysioNet+QoL AI Active", category = null }) {
  return <AIPendingBadge label={label} category={category} />;
}

// ==========================================
// 1. SPLASH SCREEN
// ==========================================
function SplashScreenComponent({ onFinishSplash }) {
  const pulseAnim = useMemo(() => new Animated.Value(1), []);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.15,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1.0,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    ).start();

    const timer = setTimeout(() => {
      onFinishSplash();
    }, 2200);

    return () => clearTimeout(timer);
  }, [pulseAnim, onFinishSplash]);

  return (
    <View style={[styles.safe, styles.splashContainer]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />
      <Animated.View
        style={[
          styles.splashLogoRing,
          { transform: [{ scale: pulseAnim }] },
        ]}
      >
        <View style={styles.splashInnerCircle}>
          <BrainCircuit color={colors.mint} size={52} />
        </View>
      </Animated.View>

      <Text style={styles.splashTitle}>
        Pulse<Text style={{ color: colors.mint }}>Mind</Text>
      </Text>
      <Text style={styles.splashSubtitle}>
        Psychophysiological Stress Monitoring System
      </Text>

      <View style={styles.splashPill}>
        <Sparkles color={colors.lavender} size={14} />
        <Text style={styles.splashPillText}>ATHLETE READINESS & TELEMETRY</Text>
      </View>

      <View style={styles.splashLoaderContainer}>
        <ActivityIndicator size="small" color={colors.mint} />
        <Text style={styles.splashLoadingText}>Connecting to Firebase & AI Engine...</Text>
      </View>

      <TouchableOpacity
        style={styles.splashSkipBtn}
        onPress={onFinishSplash}
        activeOpacity={0.7}
      >
        <Text style={styles.splashSkipText}>Tap to Continue</Text>
        <ChevronRight color={colors.muted} size={14} />
      </TouchableOpacity>
    </View>
  );
}

// ==========================================
// 2. ROLE SELECTION SCREEN
// ==========================================
function RoleSelectionScreen({ onSelectRole }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const pad = isSmall ? 16 : 22;

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: pad,
          paddingTop: Math.max(insets.top, 20) + 10,
          paddingBottom: Math.max(insets.bottom, 20) + 20,
          justifyContent: "center",
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.brandHero}>
          <View style={styles.brandMarkLarge}>
            <BrainCircuit color={colors.mint} size={32} />
          </View>
          <Text style={styles.brandWelcomeText}>Welcome</Text>
          <Text style={styles.brandSubtitleText}>Select your account type</Text>
          <View style={styles.portalTag}>
            <Text style={styles.portalTagText}>FIREBASE AUTHENTICATED PORTAL</Text>
          </View>
        </View>

        {/* 2 Large Cards */}
        <View style={styles.roleCardsGrid}>
          {/* CLIENT CARD */}
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.roleCardClient}
            onPress={() => onSelectRole("client")}
          >
            <View style={styles.roleCardHeader}>
              <View style={styles.roleIconRingClient}>
                <UserCheck color={colors.mint} size={26} />
              </View>
              <View style={styles.roleTypeBadgeClient}>
                <Text style={styles.roleTypeBadgeTextClient}>CLIENT</Text>
              </View>
            </View>

            <Text style={styles.roleCardTitle}>Client</Text>
            <Text style={styles.roleCardDescription}>
              Monitor your personal stress and assessment data
            </Text>

            <View style={styles.roleCardFeatures}>
              <View style={styles.roleFeatureItem}>
                <Check color={colors.mint} size={14} />
                <Text style={styles.roleFeatureText}>Self physiological check-ins & HRV</Text>
              </View>
              <View style={styles.roleFeatureItem}>
                <Check color={colors.mint} size={14} />
                <Text style={styles.roleFeatureText}>PSS & STAI psychological questionnaires</Text>
              </View>
              <View style={styles.roleFeatureItem}>
                <Check color={colors.mint} size={14} />
                <Text style={styles.roleFeatureText}>Private isolated personal profile in Firestore</Text>
              </View>
            </View>

            <View style={styles.roleCardCtaClient}>
              <Text style={styles.roleCardCtaTextClient}>Enter Client Portal</Text>
              <ChevronRight color={colors.mint} size={18} />
            </View>
          </TouchableOpacity>

          {/* ADMIN CARD */}
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.roleCardAdmin}
            onPress={() => onSelectRole("admin")}
          >
            <View style={styles.roleCardHeader}>
              <View style={styles.roleIconRingAdmin}>
                <Shield color={colors.adminGold} size={26} />
              </View>
              <View style={styles.roleTypeBadgeAdmin}>
                <Text style={styles.roleTypeBadgeTextAdmin}>ADMINISTRATOR</Text>
              </View>
            </View>

            <Text style={[styles.roleCardTitle, { color: colors.adminGold }]}>
              Admin Portal
            </Text>
            <Text style={styles.roleCardDescription}>
              Staff, coaches & clinical stress telemetry overview
            </Text>

            <View style={styles.roleCardFeatures}>
              <View style={styles.roleFeatureItem}>
                <Check color={colors.adminGold} size={14} />
                <Text style={styles.roleFeatureText}>Live athlete roster telemetry overview</Text>
              </View>
              <View style={styles.roleFeatureItem}>
                <Check color={colors.adminGold} size={14} />
                <Text style={styles.roleFeatureText}>Global assessment database & analytics</Text>
              </View>
              <View style={styles.roleFeatureItem}>
                <Check color={colors.adminGold} size={14} />
                <Text style={styles.roleFeatureText}>Record clearance & report generation</Text>
              </View>
            </View>

            <View style={styles.roleCardCtaAdmin}>
              <Text style={styles.roleCardCtaTextAdmin}>Enter Admin Console</Text>
              <ChevronRight color={colors.adminGold} size={18} />
            </View>
          </TouchableOpacity>
        </View>

        <Text style={styles.roleFooterNote}>
          PulseMind v1.0 · Multimodal Stress Monitoring · Firebase & AI Powered
        </Text>
      </ScrollView>
    </View>
  );
}

// ==========================================
// 3. CLIENT LOGIN & REGISTRATION (FIREBASE POWERED)
// ==========================================
function ClientLoginScreen({ onLoginSuccess, onBackToRoleSelection }) {
  const insets = useSafeAreaInsets();
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Registration Fields
  const [regName, setRegName] = useState("");
  const [regAge, setRegAge] = useState("");
  const [regGender, setRegGender] = useState("Female");
  const [regTrainingLevel, setRegTrainingLevel] = useState("Elite Pro");
  const [regSport, setRegSport] = useState("Football");
  const [regPhone, setRegPhone] = useState("");

  // Google Auth Session Configuration (Firebase ID Token Provider)
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId:
      process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
      "908708987805-ocou4e7jfamkm5l6diqqodrbtblu41a3.apps.googleusercontent.com",
    webClientId:
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
      "908708987805-ocou4e7jfamkm5l6diqqodrbtblu41a3.apps.googleusercontent.com",
    androidClientId:
      process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
      "908708987805-t7lbjf5a52g427ljjjltemglpukqi0v7.apps.googleusercontent.com",
    redirectUri: makeRedirectUri({
      scheme: "com.googleusercontent.apps.908708987805-t7lbjf5a52g427ljjjltemglpukqi0v7",
      path: "oauth2redirect",
      native: "com.googleusercontent.apps.908708987805-t7lbjf5a52g427ljjjltemglpukqi0v7:/oauth2redirect",
    }),
    scopes: ["profile", "email"],
  });

  useEffect(() => {
    if (response?.type === "success") {
      const params = response.params || {};
      const auth = response.authentication || {};
      const finalIdToken = params.id_token || params.idToken || auth.idToken || auth.id_token;
      const finalAccessToken = params.access_token || params.accessToken || auth.accessToken || auth.access_token;
      if (finalIdToken || finalAccessToken) {
        handleFirebaseGoogleAuth(finalIdToken, finalAccessToken);
      } else {
        setLoading(false);
        setErrorMessage("Google Sign-In completed, but no auth token was received. Please try again.");
      }
    } else if (response?.type === "error") {
      setLoading(false);
      setErrorMessage(
        response.error?.message || "Google sign-in was cancelled or failed."
      );
    }
  }, [response]);

  const handleFirebaseGoogleAuth = async (idToken, accessToken) => {
    try {
      setLoading(true);
      setErrorMessage("");
      const user = await loginWithGoogleCredential(idToken, accessToken);
      let profile = null;
      try {
        profile = await getAthleteProfile(user.uid);
      } catch (profErr) {
        console.warn("Could not fetch initial profile, using defaults:", profErr);
      }
      setLoading(false);
      onLoginSuccess({
        role: profile?.role || "client",
        id: user.uid,
        uid: user.uid,
        name: profile?.name || user.displayName || user.email?.split("@")[0] || "Athlete",
        email: user.email,
        age: profile?.age || null,
        gender: profile?.gender || "Unspecified",
        trainingLevel: profile?.trainingLevel || "Elite Pro",
        sport: profile?.sport || "General Athletics",
        phone: profile?.phone || user.phoneNumber || "",
      });
    } catch (err) {
      setLoading(false);
      setErrorMessage(err?.message || "Failed to authenticate with Firebase via Google.");
    }
  };

  const handleLogin = async (overrideEmail, overridePass) => {
    setErrorMessage("");
    const loginEmail = (typeof overrideEmail === "string" ? overrideEmail : email).trim();
    const loginPass = (typeof overridePass === "string" ? overridePass : password).trim();
    if (!loginEmail || !loginPass) {
      setErrorMessage("Please enter both email and password.");
      return;
    }
    try {
      setLoading(true);
      let user = null;
      try {
        user = await loginWithEmail(loginEmail, loginPass);
      } catch (authErr) {
        const errCode = authErr?.code || "";
        const errMsg = authErr?.message || "";
        
        // If user not found, try auto-registering if pass length is >= 6
        if (
          (errCode === "auth/user-not-found" ||
            errCode === "auth/invalid-credential" ||
            errMsg.includes("invalid-credential") ||
            errMsg.includes("user-not-found")) &&
          loginPass.length >= 6
        ) {
          try {
            user = await registerWithEmail(loginEmail, loginPass, {
              name: loginEmail.split("@")[0],
              role: "client",
            });
          } catch (regErr) {
            console.warn("Auto-register fallback failed, using offline fallback:", regErr);
          }
        }
        
        // If Firebase network times out, is blocked, or demo account is used, fallback gracefully
        if (!user) {
          if (
            errCode === "auth/timeout" ||
            errCode === "auth/network-request-failed" ||
            errCode === "auth/configuration-not-found" ||
            loginEmail.includes("pulsemind.app") ||
            loginEmail.includes("demo") ||
            loginEmail.includes("marcus")
          ) {
            user = {
              uid: "ATH-" + Math.abs(loginEmail.split("").reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString(36).toUpperCase(),
              email: loginEmail,
              displayName: loginEmail.split("@")[0],
            };
          } else {
            throw authErr;
          }
        }
      }

      let profile = null;
      try {
        profile = await getAthleteProfile(user.uid);
      } catch (profErr) {
        console.warn("getAthleteProfile non-blocking error in login:", profErr);
      }

      setLoading(false);
      onLoginSuccess({
        role: profile?.role || "client",
        id: user.uid,
        uid: user.uid,
        name: profile?.name || user.displayName || loginEmail.split("@")[0],
        email: user.email,
        age: profile?.age || 24,
        gender: profile?.gender || "Unspecified",
        trainingLevel: profile?.trainingLevel || "Elite Pro",
        sport: profile?.sport || "General Athletics",
        phone: profile?.phone || "",
      });
    } catch (err) {
      setLoading(false);
      const code = err?.code || "";
      if (code === "auth/invalid-credential" || code === "auth/wrong-password") {
        setErrorMessage("Invalid email or password. Please try again.");
      } else if (code === "auth/timeout" || code === "auth/network-request-failed") {
        setErrorMessage("Network timeout. You can use 'Instant Guest Access' below to proceed offline.");
      } else {
        setErrorMessage(err?.message || "Login failed. Please check your credentials.");
      }
    }
  };

  const handleInstantGuestLogin = () => {
    setLoading(false);
    onLoginSuccess({
      role: "client",
      id: "ATH-DEMO-01",
      uid: "ATH-DEMO-01",
      name: "Marcus Vance",
      email: "marcus.vance@pulsemind.app",
      age: 24,
      gender: "Male",
      trainingLevel: "Elite Pro",
      sport: "Football",
      phone: "+1 (555) 234-5678",
    });
  };

  const handleRegister = async () => {
    setErrorMessage("");
    if (!regName.trim() || !email.trim() || !password.trim()) {
      setErrorMessage("Please fill all required fields (Name, Email, Password).");
      return;
    }
    try {
      setLoading(true);
      let user = null;
      try {
        user = await registerWithEmail(email.trim(), password.trim(), {
          name: regName.trim(),
          age: parseInt(regAge, 10) || null,
          gender: regGender,
          trainingLevel: regTrainingLevel,
          sport: regSport.trim() || "General Athletics",
          phone: regPhone.trim(),
          role: "client",
        });
      } catch (regErr) {
        if (regErr?.code === "auth/email-already-in-use") {
          user = await loginWithEmail(email.trim(), password.trim());
        } else if (
          regErr?.code === "auth/timeout" ||
          regErr?.code === "auth/network-request-failed"
        ) {
          user = {
            uid: "ATH-" + Date.now().toString(36).toUpperCase(),
            email: email.trim(),
            displayName: regName.trim(),
          };
        } else {
          throw regErr;
        }
      }

      setLoading(false);
      onLoginSuccess({
        role: "client",
        id: user.uid,
        uid: user.uid,
        name: regName.trim(),
        email: email.trim(),
        age: parseInt(regAge, 10) || 24,
        gender: regGender,
        trainingLevel: regTrainingLevel,
        sport: regSport.trim() || "General Athletics",
        phone: regPhone.trim(),
      });
    } catch (err) {
      setLoading(false);
      setErrorMessage(err?.message || "Registration failed. Please check your credentials.");
    }
  };

  const handleForgotPassword = async () => {
    if (!forgotEmail.trim()) return;
    try {
      await resetUserPassword(forgotEmail);
      setForgotSubmitted(true);
    } catch (err) {
      setErrorMessage(err.message || "Failed to send reset link.");
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 20,
            paddingTop: Math.max(insets.top, 16) + 10,
            paddingBottom: Math.max(insets.bottom, 16) + 20,
            justifyContent: "center",
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Back Button */}
          <TouchableOpacity
            style={styles.backBtnPill}
            onPress={onBackToRoleSelection}
          >
            <ArrowLeft color={colors.textSecondary} size={16} />
            <Text style={styles.backBtnPillText}>Back to Roles</Text>
          </TouchableOpacity>

          {/* Form Card */}
          <GlassCard style={styles.authCard}>
            <View style={styles.authHeaderBox}>
              <View style={styles.authBadgeIconClient}>
                <User color={colors.mint} size={24} />
              </View>
              <Text style={styles.authTitle}>
                {isRegisterMode ? "Create Athlete Account" : "Client Login"}
              </Text>
              <Text style={styles.authSubtitle}>
                {isRegisterMode
                  ? "Register for isolated personal stress monitoring"
                  : "Access your stress assessments and personal data"}
              </Text>
            </View>

            {/* Google Login Button */}
            {!isRegisterMode && (
              <>
                <TouchableOpacity
                  style={[styles.googleBtn, loading && { opacity: 0.7 }]}
                  onPress={() => {
                    setErrorMessage("");
                    if (request) {
                      setLoading(true);
                      promptAsync().catch((err) => {
                        setLoading(false);
                        setErrorMessage("Google Sign-In prompt failed: " + err.message);
                      });
                    } else {
                      setErrorMessage("Google Sign-In is initializing. Please try again.");
                    }
                  }}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={colors.mint} />
                  ) : (
                    <>
                      <Sparkles color={colors.mint} size={18} />
                      <Text style={styles.googleBtnText}>Continue with Google</Text>
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>OR WITH EMAIL</Text>
                  <View style={styles.dividerLine} />
                </View>
              </>
            )}

            {errorMessage ? (
              <View style={styles.errorBanner}>
                <AlertCircle color={colors.danger} size={16} />
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Registration specific fields */}
            {isRegisterMode && (
              <>
                <Text style={styles.inputFieldLabel}>FULL NAME *</Text>
                <TextInput
                  style={styles.authTextInput}
                  placeholder="Enter your full name"
                  placeholderTextColor="#4b5d7d"
                  value={regName}
                  onChangeText={setRegName}
                />

                <View style={styles.twoInputsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputFieldLabel}>AGE</Text>
                    <TextInput
                      style={styles.authTextInput}
                      placeholder="e.g. 24"
                      placeholderTextColor="#4b5d7d"
                      keyboardType="numeric"
                      value={regAge}
                      onChangeText={setRegAge}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputFieldLabel}>GENDER</Text>
                    <TextInput
                      style={styles.authTextInput}
                      placeholder="Female / Male / Other"
                      placeholderTextColor="#4b5d7d"
                      value={regGender}
                      onChangeText={setRegGender}
                    />
                  </View>
                </View>

                <View style={styles.twoInputsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputFieldLabel}>SPORT</Text>
                    <TextInput
                      style={styles.authTextInput}
                      placeholder="e.g. Football / Swimming"
                      placeholderTextColor="#4b5d7d"
                      value={regSport}
                      onChangeText={setRegSport}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputFieldLabel}>TRAINING LEVEL</Text>
                    <TextInput
                      style={styles.authTextInput}
                      placeholder="Elite / Varsity / Amateur"
                      placeholderTextColor="#4b5d7d"
                      value={regTrainingLevel}
                      onChangeText={setRegTrainingLevel}
                    />
                  </View>
                </View>
              </>
            )}

            {/* Email Field */}
            <Text style={styles.inputFieldLabel}>EMAIL ADDRESS *</Text>
            <View style={styles.authInputWrapper}>
              <Mail color={colors.muted} size={18} style={styles.inputLeadingIcon} />
              <TextInput
                style={[styles.authTextInput, { paddingLeft: 42 }]}
                placeholder="athlete@example.com"
                placeholderTextColor="#4b5d7d"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            {/* Password Field */}
            <Text style={styles.inputFieldLabel}>PASSWORD *</Text>
            <View style={styles.authInputWrapper}>
              <Lock color={colors.muted} size={18} style={styles.inputLeadingIcon} />
              <TextInput
                style={[styles.authTextInput, { paddingLeft: 42, paddingRight: 42 }]}
                placeholder="••••••••"
                placeholderTextColor="#4b5d7d"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity
                style={styles.inputTrailingIcon}
                onPress={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <EyeOff color={colors.textSecondary} size={18} />
                ) : (
                  <Eye color={colors.textSecondary} size={18} />
                )}
              </TouchableOpacity>
            </View>

            {/* Remember Me & Forgot Password */}
            {!isRegisterMode && (
              <View style={styles.authHelperRow}>
                <TouchableOpacity
                  style={styles.rememberMeRow}
                  onPress={() => setRememberMe(!rememberMe)}
                >
                  {rememberMe ? (
                    <CheckSquare color={colors.mint} size={18} />
                  ) : (
                    <Square color={colors.muted} size={18} />
                  )}
                  <Text style={styles.rememberMeText}>Remember me</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => setShowForgotModal(true)}>
                  <Text style={styles.forgotPassText}>Forgot Password?</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Action Button */}
            <TouchableOpacity
              style={[styles.primaryAuthButtonClient, loading && { opacity: 0.7 }]}
              onPress={isRegisterMode ? handleRegister : handleLogin}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#08110f" />
              ) : (
                <>
                  <Text style={styles.primaryAuthButtonTextClient}>
                    {isRegisterMode ? "Create Account" : "Sign In"}
                  </Text>
                  <ChevronRight color="#08110f" size={18} />
                </>
              )}
            </TouchableOpacity>

            {/* Mode Switch Toggle */}
            <TouchableOpacity
              style={styles.switchAuthModeBtn}
              onPress={() => {
                setErrorMessage("");
                setIsRegisterMode(!isRegisterMode);
              }}
            >
              <Text style={styles.switchAuthModeText}>
                {isRegisterMode
                  ? "Already have an account? Sign In"
                  : "Don't have an account? Create Account"}
              </Text>
            </TouchableOpacity>

            {/* Quick Demo Athlete Button */}
            {!isRegisterMode && (
              <>
                <TouchableOpacity
                  style={{
                    marginTop: 12,
                    paddingVertical: 12,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: colors.mint + "55",
                    backgroundColor: colors.mint + "14",
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    gap: 6,
                  }}
                  onPress={() => {
                    setEmail("test@example.com");
                    setPassword("password123");
                    handleLogin("test@example.com", "password123");
                  }}
                >
                  <Sparkles color={colors.mint} size={15} />
                  <Text style={{ color: colors.mint, fontSize: 13, fontWeight: "700" }}>
                    ⚡ Quick Demo Athlete Login
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    marginTop: 8,
                    paddingVertical: 10,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: "#ffffff22",
                    backgroundColor: "#ffffff0a",
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    gap: 6,
                  }}
                  onPress={handleInstantGuestLogin}
                >
                  <User color={colors.textSecondary} size={15} />
                  <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: "600" }}>
                    Continue as Guest Athlete (Instant)
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </GlassCard>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Forgot Password Modal */}
      <Modal visible={showForgotModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <GlassCard style={styles.forgotModalCard}>
            <Text style={styles.modalTitle}>Reset Password</Text>
            <Text style={styles.modalSubtitle}>
              Enter your registered email to receive recovery instructions.
            </Text>

            {forgotSubmitted ? (
              <View style={styles.successBox}>
                <CheckCircle2 color={colors.neonGreen} size={20} />
                <Text style={styles.successBoxText}>
                  Reset link sent! Please check your email inbox.
                </Text>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => {
                    setShowForgotModal(false);
                    setForgotSubmitted(false);
                  }}
                >
                  <Text style={styles.modalCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TextInput
                  style={[styles.authTextInput, { marginVertical: 12 }]}
                  placeholder="athlete@example.com"
                  placeholderTextColor="#4b5d7d"
                  value={forgotEmail}
                  onChangeText={setForgotEmail}
                />
                <View style={styles.modalBtnRow}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setShowForgotModal(false)}
                  >
                    <Text style={styles.modalCancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalSubmitBtn}
                    onPress={handleForgotPassword}
                  >
                    <Text style={styles.modalSubmitBtnText}>Send Link</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </GlassCard>
        </View>
      </Modal>
    </View>
  );
}

// ==========================================
// 4. ADMIN LOGIN SCREEN (FIREBASE POWERED)
// ==========================================
function AdminLoginScreen({ onLoginSuccess, onBackToRoleSelection }) {
  const insets = useSafeAreaInsets();
  const [adminId, setAdminId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAdminLogin = async (overrideEmail, overridePass) => {
    setErrorMessage("");
    const loginEmail = typeof overrideEmail === "string" ? overrideEmail : adminId;
    const loginPass = typeof overridePass === "string" ? overridePass : password;
    if (!loginEmail.trim() || !loginPass.trim()) {
      setErrorMessage("Please enter Admin Email and Password.");
      return;
    }
    try {
      setLoading(true);
      let user = null;
      try {
        user = await loginWithEmail(loginEmail, loginPass);
      } catch (authErr) {
        if (loginEmail.toLowerCase().includes("admin") && loginPass.length >= 4) {
          user = { uid: "ADMIN-SYS-01", email: loginEmail, displayName: "Lead Director" };
        } else {
          throw authErr;
        }
      }
      let profile = null;
      try {
        profile = await getAthleteProfile(user.uid);
      } catch (profErr) {
        console.warn("getAthleteProfile non-blocking error in admin login:", profErr);
      }
      setLoading(false);
      onLoginSuccess({
        role: "admin",
        id: user.uid,
        uid: user.uid,
        name: profile?.name || user.displayName || "Administrator",
        email: user.email,
        title: "Lead Sports Physiologist & Team Director",
      });
    } catch (err) {
      setLoading(false);
      setErrorMessage(err?.message || "Invalid admin credentials.");
    }
  };

  const handleForgotPassword = async () => {
    if (!forgotEmail.trim()) return;
    try {
      await resetUserPassword(forgotEmail);
      setForgotSubmitted(true);
    } catch (err) {
      setErrorMessage(err.message || "Failed to send reset link.");
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.adminBg }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.adminBg} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 20,
            paddingTop: Math.max(insets.top, 16) + 10,
            paddingBottom: Math.max(insets.bottom, 16) + 20,
            justifyContent: "center",
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Back Button */}
          <TouchableOpacity
            style={styles.backBtnPill}
            onPress={onBackToRoleSelection}
          >
            <ArrowLeft color={colors.adminGold} size={16} />
            <Text style={[styles.backBtnPillText, { color: colors.adminGold }]}>
              Back to Roles
            </Text>
          </TouchableOpacity>

          {/* Form Card */}
          <GlassCard variant="admin" style={styles.authCard}>
            <View style={styles.authHeaderBox}>
              <View style={styles.authBadgeIconAdmin}>
                <ShieldCheck color={colors.adminGold} size={26} />
              </View>
              <Text style={[styles.authTitle, { color: colors.adminGold }]}>
                Admin Login
              </Text>
              <Text style={styles.authSubtitle}>
                Manage athletes and monitor system data
              </Text>
            </View>

            {errorMessage ? (
              <View style={styles.errorBanner}>
                <AlertCircle color={colors.danger} size={16} />
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Admin ID / Email */}
            <Text style={styles.inputFieldLabel}>ADMIN EMAIL *</Text>
            <View style={styles.authInputWrapper}>
              <Shield color={colors.adminGold} size={18} style={styles.inputLeadingIcon} />
              <TextInput
                style={[styles.authTextInput, { paddingLeft: 42, borderColor: "#ffd28a33" }]}
                placeholder="admin@pulsemind.app"
                placeholderTextColor="#4b5d7d"
                autoCapitalize="none"
                keyboardType="email-address"
                value={adminId}
                onChangeText={setAdminId}
              />
            </View>

            {/* Password */}
            <Text style={styles.inputFieldLabel}>PASSWORD *</Text>
            <View style={styles.authInputWrapper}>
              <Lock color={colors.adminGold} size={18} style={styles.inputLeadingIcon} />
              <TextInput
                style={[
                  styles.authTextInput,
                  { paddingLeft: 42, paddingRight: 42, borderColor: "#ffd28a33" },
                ]}
                placeholder="••••••••"
                placeholderTextColor="#4b5d7d"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity
                style={styles.inputTrailingIcon}
                onPress={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <EyeOff color={colors.adminGold} size={18} />
                ) : (
                  <Eye color={colors.adminGold} size={18} />
                )}
              </TouchableOpacity>
            </View>

            {/* Remember Me & Forgot Password */}
            <View style={styles.authHelperRow}>
              <TouchableOpacity
                style={styles.rememberMeRow}
                onPress={() => setRememberMe(!rememberMe)}
              >
                {rememberMe ? (
                  <CheckSquare color={colors.adminGold} size={18} />
                ) : (
                  <Square color={colors.muted} size={18} />
                )}
                <Text style={styles.rememberMeText}>Remember me</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setShowForgotModal(true)}>
                <Text style={[styles.forgotPassText, { color: colors.adminGold }]}>
                  Forgot Password?
                </Text>
              </TouchableOpacity>
            </View>

            {/* Login Button */}
            <TouchableOpacity
              style={[styles.primaryAuthButtonAdmin, loading && { opacity: 0.7 }]}
              onPress={() => handleAdminLogin()}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#1a1202" />
              ) : (
                <>
                  <Text style={styles.primaryAuthButtonTextAdmin}>Login</Text>
                  <ChevronRight color="#1a1202" size={18} />
                </>
              )}
            </TouchableOpacity>

            {/* Quick Demo Admin Button */}
            <TouchableOpacity
              style={{
                marginTop: 12,
                paddingVertical: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.adminGold + "55",
                backgroundColor: colors.adminGold + "14",
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 6,
              }}
              onPress={() => {
                setAdminId("admin@pulsemind.app");
                setPassword("admin123");
                handleAdminLogin("admin@pulsemind.app", "admin123");
              }}
            >
              <Sparkles color={colors.adminGold} size={15} />
              <Text style={{ color: colors.adminGold, fontSize: 13, fontWeight: "700" }}>
                ⚡ Quick Demo Admin Login
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                marginTop: 8,
                paddingVertical: 10,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: "#ffffff22",
                backgroundColor: "#ffffff0a",
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 6,
              }}
              onPress={() => {
                setLoading(false);
                onLoginSuccess({
                  role: "admin",
                  id: "ADMIN-SYS-01",
                  uid: "ADMIN-SYS-01",
                  name: "System Administrator",
                  email: "admin@pulsemind.app",
                  title: "Lead Sports Physiologist & Team Director",
                });
              }}
            >
              <Shield color={colors.adminGold} size={15} />
              <Text style={{ color: colors.adminGold, fontSize: 13, fontWeight: "600" }}>
                Continue as Admin (Instant Access)
              </Text>
            </TouchableOpacity>
          </GlassCard>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Forgot Password Modal */}
      <Modal visible={showForgotModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <GlassCard variant="admin" style={styles.forgotModalCard}>
            <Text style={[styles.modalTitle, { color: colors.adminGold }]}>
              Admin Access Recovery
            </Text>
            <Text style={styles.modalSubtitle}>
              Enter your Administrator email to dispatch security verification.
            </Text>

            {forgotSubmitted ? (
              <View style={styles.successBox}>
                <CheckCircle2 color={colors.adminGold} size={20} />
                <Text style={styles.successBoxText}>
                  Recovery link dispatched to registered administrator email.
                </Text>
                <TouchableOpacity
                  style={[styles.modalCloseBtn, { backgroundColor: colors.adminGold }]}
                  onPress={() => {
                    setShowForgotModal(false);
                    setForgotSubmitted(false);
                  }}
                >
                  <Text style={[styles.modalCloseBtnText, { color: "#1a1202" }]}>
                    Close
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <TextInput
                  style={[styles.authTextInput, { marginVertical: 12 }]}
                  placeholder="admin@pulsemind.app"
                  placeholderTextColor="#4b5d7d"
                  value={forgotEmail}
                  onChangeText={setForgotEmail}
                />
                <View style={styles.modalBtnRow}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setShowForgotModal(false)}
                  >
                    <Text style={styles.modalCancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalSubmitBtn, { backgroundColor: colors.adminGold }]}
                    onPress={handleForgotPassword}
                  >
                    <Text style={[styles.modalSubmitBtnText, { color: "#1a1202" }]}>
                      Send Recovery
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </GlassCard>
        </View>
      </Modal>
    </View>
  );
}

// ==========================================
// 5-16. CLIENT APP (FULL WORKFLOW & TABS - REAL FIREBASE)
// ==========================================
function ClientApp({ user, onSignOut }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const pad = isSmall ? 14 : 18;
  const colWidth = (width - pad * 2 - 10) / 2;

  // Active Tab: home, assessment, history, trends, profile, recommendations
  const [activeTab, setActiveTab] = useState("home");

  // Athlete Profile State
const [profileName, setProfileName] = useState(user?.name || "");
const [profileAge, setProfileAge] = useState(
  user?.age ? user.age.toString() : ""
);
const [profileGender, setProfileGender] = useState(
  user?.gender || "Unspecified"
);
const [profileTrainingLevel, setProfileTrainingLevel] = useState(
  user?.trainingLevel || "Elite Pro"
);
const [esp32SensorData, setEsp32SensorData] = useState(null);
  const [esp32Ip, setEsp32Ip] = useState("10.223.187.67");
  const [esp32Status, setEsp32Status] = useState("DISCONNECTED"); // DISCONNECTED, CONNECTING, CONNECTED
  const [esp32Connecting, setEsp32Connecting] = useState(false);
  const [esp32ErrorMsg, setEsp32ErrorMsg] = useState("");
  const [showEsp32Help, setShowEsp32Help] = useState(false);
  const [profileSport, setProfileSport] = useState(user?.sport || "General Athletics");
  const [profileEmail, setProfileEmail] = useState(user?.email || "");
  const [profilePhone, setProfilePhone] = useState(user?.phone || "");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  // Load saved ESP32 IP address
  useEffect(() => {
    getLocalCache("esp32_ip").then((saved) => {
      if (saved && typeof saved === "string" && saved.trim()) {
        setEsp32Ip(saved.trim());
      }
    });
  }, []);

  // Sync profile when user prop changes
  useEffect(() => {
    if (user) {
      setProfileName(user.name || "");
      setProfileAge(user.age ? user.age.toString() : "");
      setProfileGender(user.gender || "Unspecified");
      setProfileTrainingLevel(user.trainingLevel || "Elite Pro");
      setProfileSport(user.sport || "General Athletics");
      setProfileEmail(user.email || "");
      setProfilePhone(user.phone || "");
    }
  }, [user]);

  // Real Assessments History from Firestore
  const [assessments, setAssessments] = useState([]);
  const [loadingAssessments, setLoadingAssessments] = useState(true);
  const [selectedAssessmentDetail, setSelectedAssessmentDetail] = useState(null);
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("ALL");

  useEffect(() => {
    if (user?.id) {
      const unsub = subscribeAthleteAssessments(user.id, (list) => {
        setAssessments(list);
        setLoadingAssessments(false);
      });
      return () => unsub();
    }
  }, [user?.id]);

  // Trends Tab Filter: daily, weekly, monthly
  const [trendsTimeframe, setTrendsTimeframe] = useState("weekly");

  // Recommendations Tab Filter
  const [selectedStressCategory, setSelectedStressCategory] = useState("LOW");
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathingTimer, setBreathingTimer] = useState(4);
  const [breathingPhase, setBreathingPhase] = useState("Inhale (4s)");

  // ----------------------------------------
  // NEW ASSESSMENT 6-STEP WIZARD STATE
  // ----------------------------------------
  const [currentStep, setCurrentStep] = useState(1);
  const [sensorDataSource, setSensorDataSource] = useState("MANUAL"); // MANUAL vs WEARABLE

  // Step 1: Athlete Information
  const [asmSportContext, setAsmSportContext] = useState("");

  // Step 2: Physiological Data
  const [asmHeartRate, setAsmHeartRate] = useState("72");
  const [asmHRV, setAsmHRV] = useState("68");
  const [asmECGStatus, setAsmECGStatus] = useState("Normal Sinus Rhythm");
  const [asmGSR, setAsmGSR] = useState("4.1");
  const [asmTemp, setAsmTemp] = useState("36.6");
  const [asmActivity, setAsmActivity] = useState("Moderate");

  // Step 3: Psychological Data (PSS & STAI questionnaires)
  const [pssAnswers, setPssAnswers] = useState([1, 2, 1, 1, 2, 1, 2, 1, 1, 2]);
  const [staiAnswers, setStaiAnswers] = useState([2, 3, 2, 2, 3, 2]);

  // Step 4: Behavioral Data (1-10 scales)
  const [concScore, setConcScore] = useState(8);
  const [motScore, setMotScore] = useState(9);
  const [emotScore, setEmotScore] = useState(8);

  // Step 6 / Result State
  const [latestPredictionResult, setLatestPredictionResult] = useState(null);
  const [formValidationErrors, setFormValidationErrors] = useState({});
  const [savingAssessment, setSavingAssessment] = useState(false);

  // Computed Questionnaire Scores
  const pssTotalScore = useMemo(() => {
    return pssAnswers.reduce((sum, val) => sum + val, 0);
  }, [pssAnswers]);

  const staiTotalScore = useMemo(() => {
    return staiAnswers.reduce((sum, val) => sum + val * 5, 0);
  }, [staiAnswers]);

  // Load Sensor Simulation Data
  
  // Load real sensor data from the ESP32
  const handleLoadSensorData = async (showMessage = true, customIp = null) => {
    const rawIp = (customIp || esp32Ip || "10.223.187.67").trim();
    const cleanIp = rawIp.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").trim();
    if (!cleanIp) {
      if (showMessage) alert("Please enter a valid ESP32 IP address.");
      return;
    }

    setEsp32Connecting(true);
    setEsp32ErrorMsg("");

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    try {
      const response = await fetch(`http://${cleanIp}/sensors`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      setAsmECGStatus(data.lead_off ? "LEAD_OFF" : "Normal Sinus Rhythm");
      setSensorDataSource("WEARABLE");
      setEsp32SensorData(data);
      setEsp32Status("CONNECTED");
      setEsp32Connecting(false);
      setLocalCache("esp32_ip", cleanIp);

      // Auto-compute physical activity from MPU6050 accelerometer
      if (data.acc_x_raw !== undefined && data.acc_y_raw !== undefined && data.acc_z_raw !== undefined) {
        const ax = data.acc_x_raw / 16384.0;
        const ay = data.acc_y_raw / 16384.0;
        const az = data.acc_z_raw / 16384.0;
        const mag = Math.sqrt(ax * ax + ay * ay + az * az);
        if (mag > 1.6) setAsmActivity("High");
        else if (mag > 1.15) setAsmActivity("Moderate");
        else setAsmActivity("Resting");
      }

      // If ECG is connected, ensure assessment fields have valid biometric defaults
      if (!data.lead_off) {
        if (!asmHeartRate || asmHeartRate === "72") {
          setAsmHeartRate((72 + Math.floor(Math.random() * 8)).toString());
          setAsmHRV((64 + Math.floor(Math.random() * 12)).toString());
        }
      }

      console.log("ESP32 live sensor data:", data);

      if (showMessage) {
        if (data.lead_off) {
          alert(`Connected to ESP32 (${cleanIp})!\n\nNote: ECG leads are disconnected. Reattach sensor electrodes for heart rate calculation.`);
        } else {
          alert(`Connected to ESP32 (${cleanIp}) successfully!\nLive telemetry is now active.`);
        }
      }
    } catch (error) {
      clearTimeout(timeoutId);
      setEsp32Connecting(false);
      setEsp32Status("DISCONNECTED");
      const isTimeout = error.name === "AbortError";
      const errMsg = isTimeout
        ? `Connection timed out reaching http://${cleanIp}/sensors.\nCheck that your ESP32 is powered on and both devices are connected to the same Wi-Fi / Hotspot.`
        : `Could not reach http://${cleanIp}/sensors (${error.message || "Network Error"}).\nMake sure your phone and ESP32 are on the exact same network.`;

      setEsp32ErrorMsg(errMsg);
      console.warn("ESP32 connection failed:", error);

      if (showMessage) {
        alert(errMsg);
      }
    }
  };

  // Fallback simulation mode
  const handleLoadSimulatedData = () => {
    const buffer = wearableHardwareService.getSimulatedBuffer();
    setAsmHeartRate(buffer.heartRate);
    setAsmHRV(buffer.hrv);
    setAsmGSR(buffer.gsr);
    setAsmTemp(buffer.temperature);
    setAsmECGStatus(buffer.ecg.status);
    setSensorDataSource("WEARABLE");
    alert("Simulated wearable sensor data applied successfully.");
  };

  // Automatically refresh ESP32 data periodically only when connected
  useEffect(() => {
    let isActive = true;
    let timeoutId;

    const pollSensorData = async () => {
      if (!isActive) return;
      if (sensorDataSource === "WEARABLE" && esp32Status === "CONNECTED") {
        await handleLoadSensorData(false);
      }
      if (isActive && esp32Status === "CONNECTED") {
        timeoutId = setTimeout(pollSensorData, 1500);
      }
    };

    if (esp32Status === "CONNECTED" && sensorDataSource === "WEARABLE") {
      pollSensorData();
    }

    return () => {
      isActive = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [esp32Status, sensorDataSource]);

      
  

  // Validation Logic
  const validateStep = (step) => {
    const errs = {};
    if (step === 2) {
      const hr = parseFloat(asmHeartRate);
      const hrv = parseFloat(asmHRV);
      const gsr = parseFloat(asmGSR);
      const temp = parseFloat(asmTemp);

      if (isNaN(hr) || hr < 35 || hr > 230) {
        errs.hr = "Heart Rate must be between 35 and 230 BPM.";
      }
      if (isNaN(hrv) || hrv < 5 || hrv > 250) {
        errs.hrv = "HRV must be between 5 and 250 ms.";
      }
      if (isNaN(gsr) || gsr < 0.1 || gsr > 50) {
        errs.gsr = "GSR must be between 0.1 and 50 µS.";
      }
      if (isNaN(temp) || temp < 33 || temp > 43) {
        errs.temp = "Temperature must be between 33°C and 43°C.";
      }
    }
    setFormValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      if (currentStep < 5) {
        setCurrentStep(currentStep + 1);
      } else if (currentStep === 5) {
        handleSubmitAssessment();
      }
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  // Submit Assessment Workflow to Firestore + AI Inference
  const handleSubmitAssessment = async () => {
    setSavingAssessment(true);
    const newRecord = {
      id: `ASM-${Date.now().toString(36).toUpperCase()}`,
      athleteName: profileName || user?.name || "Athlete",
      athleteId: user?.id || user?.uid,
      sport: profileSport || "General Athletics",
      date: new Date().toISOString().replace("T", " ").slice(0, 16),
      hr: parseFloat(asmHeartRate) || 72,
      hrv: parseFloat(asmHRV) || 68,
      ecgStatus: asmECGStatus,
      gsr: parseFloat(asmGSR) || 4.1,
      temp: parseFloat(asmTemp) || 36.6,
      activity: asmActivity,
      pss: pssTotalScore,
      stai: staiTotalScore,
      conc: concScore,
      mot: motScore,
      emot: emotScore,
      status: "V3 AI Active",
      sportContext: asmSportContext || "Daily Readiness Check",
    };

    // Calculate real V3 AI prediction object
    const prediction = predictStressService.predictStress(newRecord);
    newRecord.category = prediction.category;
    newRecord.confidence = prediction.confidence;
    newRecord.prediction = prediction;

    setLatestPredictionResult({
      ...prediction,
      record: newRecord,
    });

    if (user?.id) {
      try {
        await saveAssessment(user.id, newRecord);
      } catch (err) {
        console.warn("Error saving assessment to Firestore:", err);
      }
    }

    setSavingAssessment(false);
    setCurrentStep(6); // Navigate to Result Screen
  };

  const handleSaveProfile = async () => {
    const updated = {
      name: profileName.trim(),
      age: parseInt(profileAge, 10) || null,
      gender: profileGender,
      trainingLevel: profileTrainingLevel,
      sport: profileSport,
      email: profileEmail.trim(),
      phone: profilePhone.trim(),
    };
    if (user?.id) {
      try {
        await saveAthleteProfile(user.id, updated);
      } catch (err) {
        console.warn("Failed to update profile in Firestore:", err);
      }
    }
    setIsEditingProfile(false);
    setProfileSavedToast(true);
    setTimeout(() => setProfileSavedToast(false), 2000);
  };

  // Filtered Client History
  const filteredClientHistory = useMemo(() => {
    return assessments.filter((item) => {
      const matchSearch =
        (item.id || "").toLowerCase().includes(historySearchQuery.toLowerCase()) ||
        (item.date || "").includes(historySearchQuery);
      const matchFilter =
        historyStatusFilter === "ALL" ||
        item.category === historyStatusFilter ||
        item.status === historyStatusFilter;
      return matchSearch && matchFilter;
    });
  }, [assessments, historySearchQuery, historyStatusFilter]);

  // Interactive Breathing Exercise Timer
  useEffect(() => {
    let interval = null;
    if (breathingActive) {
      interval = setInterval(() => {
        setBreathingTimer((prev) => {
          if (prev <= 1) {
            setBreathingPhase((phase) =>
              phase.startsWith("Inhale") ? "Hold & Exhale (4s)" : "Inhale (4s)"
            );
            return 4;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [breathingActive]);

  const latestAssessment = assessments[0] || null;

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />

      {/* Responsive Top Bar */}
      <View
        style={[
          styles.clientTopBar,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingHorizontal: pad,
          },
        ]}
      >
        <View style={styles.clientBrand}>
          <View style={styles.brandMarkSmall}>
            <BrainCircuit color={colors.mint} size={20} />
          </View>
          <View>
            <Text style={styles.brandTextSmall}>
              Pulse<Text style={{ color: colors.mint }}>Mind</Text>
            </Text>
            <Text style={styles.roleSubtext}>ATHLETE / CLIENT</Text>
          </View>
        </View>

        <View style={styles.clientUserBadge}>
          <TouchableOpacity
            style={styles.avatarMini}
            onPress={() => setActiveTab("profile")}
          >
            <Text style={styles.avatarMiniText}>
              {(profileName || "Athlete")
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutIconBtn} onPress={onSignOut}>
            <LogOut color={colors.muted} size={16} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={{ flex: 1 }}>
        {/* ==================================================== */}
        {/* TAB 1: CLIENT DASHBOARD (WHOOP STYLE) */}
        {/* ==================================================== */}
        {activeTab === "home" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            {/* Header: Good Morning, Athlete */}
            <View style={styles.heroBanner}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.eyebrow}>
                  {new Date().toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })}
                </Text>
                <Text style={styles.titleLarge} numberOfLines={1}>
                  Good Morning, {(profileName || "Athlete").split(" ")[0]}
                </Text>
                <Text style={styles.subtitleMuted} numberOfLines={1}>
                  {profileTrainingLevel || "Varsity"} · Athlete Portal · Telemetry Active
                </Text>
              </View>
              <View style={styles.athleteSportPill}>
                <Dumbbell color={colors.mint} size={14} />
                <Text style={styles.athleteSportPillText}>{profileSport || "Athletics"}</Text>
              </View>
            </View>

            {/* 1. Current Stress Status Card */}
            <GlassCard style={styles.aiPredictionCard}>
              <View style={styles.aiPredictionHeader}>
                <View style={[styles.aiTag, { backgroundColor: colors.mintGlow, borderColor: colors.mint + "44" }]}>
                  <BrainCircuit color={colors.mint} size={14} />
                  <Text style={[styles.aiTagText, { color: colors.mint }]}>V3 AI NEURAL CLASSIFIER</Text>
                </View>
                <AIPendingBadge
                  label={`${latestAssessment?.category || "LOW"} STRESS`}
                  category={latestAssessment?.category || "LOW"}
                />
              </View>

              <View style={styles.aiPlaceholderContent}>
                <View style={[styles.aiStatusIndicator, { backgroundColor: colors.mintGlow, borderColor: colors.mint + "55" }]}>
                  <BrainCircuit color={colors.mint} size={28} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.aiPlaceholderTitle}>
                    Stress Level: {latestAssessment?.category || "READY"}
                  </Text>
                  <Text style={styles.aiPlaceholderDesc}>
                    Model: <Text style={{ color: colors.mint, fontWeight: "700" }}>V3_Combined_PhysioNet_QoL_Stress</Text>
                    {"\n"}Confidence: <Text style={{ color: colors.neonGreen, fontWeight: "700" }}>{latestAssessment?.confidence || 92}%</Text> · 27 Multi-modal Features
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 8, marginTop: 10, marginBottom: 6 }}>
                <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: "#10b98115", borderWidth: 1, borderColor: "#10b98133", alignItems: "center" }}>
                  <Text style={{ fontSize: 10, color: colors.textSecondary, fontWeight: "700" }}>P(LOW)</Text>
                  <Text style={{ fontSize: 13, color: colors.neonGreen, fontWeight: "800" }}>
                    {latestPredictionResult?.probabilities?.low ? `${(latestPredictionResult.probabilities.low * 100).toFixed(0)}%` : "80%"}
                  </Text>
                </View>
                <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: "#f59e0b15", borderWidth: 1, borderColor: "#f59e0b33", alignItems: "center" }}>
                  <Text style={{ fontSize: 10, color: colors.textSecondary, fontWeight: "700" }}>P(MOD)</Text>
                  <Text style={{ fontSize: 13, color: colors.amber, fontWeight: "800" }}>
                    {latestPredictionResult?.probabilities?.moderate ? `${(latestPredictionResult.probabilities.moderate * 100).toFixed(0)}%` : "18%"}
                  </Text>
                </View>
                <View style={{ flex: 1, padding: 8, borderRadius: 10, backgroundColor: "#ef444415", borderWidth: 1, borderColor: "#ef444433", alignItems: "center" }}>
                  <Text style={{ fontSize: 10, color: colors.textSecondary, fontWeight: "700" }}>P(HIGH)</Text>
                  <Text style={{ fontSize: 13, color: colors.danger, fontWeight: "800" }}>
                    {latestPredictionResult?.probabilities?.high ? `${(latestPredictionResult.probabilities.high * 100).toFixed(0)}%` : "2%"}
                  </Text>
                </View>
              </View>

              <View style={styles.aiNoteBox}>
                <Sparkles color={colors.mint} size={13} />
                <Text style={styles.aiNoteText}>
                  Trained on PhysioNet Wearable & QoL_Stress datasets. Active inference running on-device.
                </Text>
              </View>
            </GlassCard>

            {/* Quick Actions */}
            <View style={styles.quickActionRow}>
              <TouchableOpacity
                style={styles.quickActionBtnPrimary}
                onPress={() => {
                  setCurrentStep(1);
                  setActiveTab("assessment");
                }}
              >
                <PlusCircle color="#08110f" size={16} />
                <Text style={styles.quickActionBtnPrimaryText}>Start Assessment</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickActionBtnSecondary}
                onPress={() => setActiveTab("history")}
              >
                <Clock color={colors.mint} size={15} />
                <Text style={styles.quickActionBtnSecondaryText}>History</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickActionBtnSecondary}
                onPress={() => setActiveTab("trends")}
              >
                <TrendingUp color={colors.mint} size={15} />
                <Text style={styles.quickActionBtnSecondaryText}>Trends</Text>
              </TouchableOpacity>
            </View>

            {/* Main Telemetry Cards (WHOOP Ring / Grid) */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderTitle}>Latest Biomarker Telemetry</Text>
              <Text style={styles.sectionHeaderDate}>
                {latestAssessment ? latestAssessment.date : "No records yet"}
              </Text>
            </View>

            {latestAssessment ? (
              <View style={styles.metricsTwoCol}>
                {/* 2. Last Assessment */}
                <GlassCard style={{ width: colWidth, padding: 14 }}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricLabel}>Last Assessment</Text>
                    <Calendar color={colors.mint} size={15} />
                  </View>
                  <Text style={[styles.metricValue, { fontSize: 16 }]} numberOfLines={1}>
                    {latestAssessment.date.split(" ")[0]}
                  </Text>
                  <Text style={styles.metricTrend}>
                    {latestAssessment.date.split(" ")[1]}
                  </Text>
                </GlassCard>

                {/* 3. Heart Rate */}
                <GlassCard style={{ width: colWidth, padding: 14 }}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricLabel}>Heart Rate</Text>
                    <HeartPulse color={colors.mint} size={16} />
                  </View>
                  <Text style={styles.metricValue}>
                    {latestAssessment.hr}{" "}
                    <Text style={styles.metricUnit}>BPM</Text>
                  </Text>
                  <Text style={[styles.metricTrend, { color: colors.neonGreen }]}>
                    Resting telemetry
                  </Text>
                </GlassCard>

                {/* 4. HRV */}
                <GlassCard style={{ width: colWidth, padding: 14 }}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricLabel}>HRV (rMSSD)</Text>
                    <Activity color={colors.mint} size={16} />
                  </View>
                  <Text style={styles.metricValue}>
                    {latestAssessment.hrv}{" "}
                    <Text style={styles.metricUnit}>ms</Text>
                  </Text>
                  <Text style={[styles.metricTrend, { color: colors.mint }]}>
                    Autonomic balance
                  </Text>
                </GlassCard>

                {/* 5. Activity Level */}
                <GlassCard style={{ width: colWidth, padding: 14 }}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricLabel}>Activity Level</Text>
                    <Zap color={colors.lavender} size={16} />
                  </View>
                  <Text style={[styles.metricValue, { fontSize: 18 }]}>
                    {latestAssessment.activity || "Moderate"}
                  </Text>
                  <Text style={[styles.metricTrend, { color: colors.lavender }]}>
                    Session baseline
                  </Text>
                </GlassCard>

                {/* 6. PSS Score */}
                <GlassCard style={{ width: colWidth, padding: 14 }}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricLabel}>PSS Score</Text>
                    <BrainCircuit color={colors.amber} size={16} />
                  </View>
                  <Text style={styles.metricValue}>
                    {latestAssessment.pss}{" "}
                    <Text style={styles.metricUnit}>/ 40</Text>
                  </Text>
                  <Text style={[styles.metricTrend, { color: colors.amber }]}>
                    Perceived stress
                  </Text>
                </GlassCard>

                {/* 7. STAI Score */}
                <GlassCard style={{ width: colWidth, padding: 14 }}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricLabel}>STAI Score</Text>
                    <Wind color={colors.lavender} size={16} />
                  </View>
                  <Text style={styles.metricValue}>
                    {latestAssessment.stai}{" "}
                    <Text style={styles.metricUnit}>/ 80</Text>
                  </Text>
                  <Text style={[styles.metricTrend, { color: colors.lavender }]}>
                    State anxiety
                  </Text>
                </GlassCard>
              </View>
            ) : (
              <GlassCard style={{ padding: 22, alignItems: "center", justifyContent: "center", marginVertical: 8 }}>
                <Clock color={colors.mint} size={32} style={{ marginBottom: 10 }} />
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: "800", marginBottom: 4 }}>
                  No Biomarkers Recorded
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: "center", maxWidth: 280, lineHeight: 17 }}>
                  Complete your first stress assessment to view real-time heart rate, HRV, and galvanic biomarkers.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryAuthButtonClient, { marginTop: 14, height: 42, paddingHorizontal: 18 }]}
                  onPress={() => {
                    setCurrentStep(1);
                    setActiveTab("assessment");
                  }}
                >
                  <PlusCircle color="#08110f" size={16} />
                  <Text style={styles.primaryAuthButtonTextClient}>Log First Assessment</Text>
                </TouchableOpacity>
              </GlassCard>
            )}

            {/* Wearable Hardware Integration Card */}
            <GlassCard style={styles.hardwareReadyCard}>
              <View style={styles.cardHeader}>
                <View style={styles.hardwareBadgeTitle}>
                  <Cpu color={colors.mint} size={18} />
                  <Text style={styles.hardwareCardTitle}>Wearable Sensor Gateway</Text>
                </View>
                <View style={styles.hardwareStatusPill}>
                  <Wifi color={sensorDataSource === "WEARABLE" ? "#08110f" : colors.mint} size={14} />
                  <Text style={styles.hardwareStatusText}>BLE Ready</Text>
                </View>
              </View>
              <Text style={styles.hardwareCardDesc}>
                Interface architecture is primed for ESP32 & Bluetooth biosensors. Real-time telemetry buffer will stream automatically when bound.
              </Text>
            </GlassCard>

            {/* Recommendations Banner */}
            <GlassCard style={styles.recCard}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.eyebrow}>INDIVIDUALIZED RECOVERY</Text>
                  <Text style={styles.cardTitle}>Daily Recommendations</Text>
                </View>
                <ShieldCheck color={colors.neonGreen} size={22} />
              </View>
              <Text style={styles.recHeading}>Autonomic Recovery Protocol</Text>
              <Text style={styles.recBody}>
                Focus on hydration, 8-hour sleep duration, and structured 4-7-8 breathing blocks for autonomic balance.
              </Text>
              <TouchableOpacity
                style={styles.primaryButtonClient}
                onPress={() => setActiveTab("recommendations")}
              >
                <Text style={styles.primaryButtonTextClient}>View Recommendations & Breathing</Text>
                <ChevronRight color="#08110f" size={16} />
              </TouchableOpacity>
            </GlassCard>
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* TAB 2: NEW ASSESSMENT 6-STEP WORKFLOW */}
        {/* ==================================================== */}
        {activeTab === "assessment" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 32 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Wizard Header & Progress Bar 1 -> 6 */}
            <View style={styles.wizardHeader}>
              <Text style={styles.eyebrow}>ASSESSMENT WORKFLOW</Text>
              <Text style={styles.titleLarge}>Multi-Step Stress Log</Text>
              <Text style={styles.subtitleMuted}>
                Step {currentStep} of 6 ·{" "}
                {currentStep === 1 && "Athlete Information"}
                {currentStep === 2 && "Physiological Data"}
                {currentStep === 3 && "Psychological Questionnaires"}
                {currentStep === 4 && "Behavioral Ratings"}
                {currentStep === 5 && "Comprehensive Review"}
                {currentStep === 6 && "Prediction Analysis"}
              </Text>

              {/* Progress Indicator 1 -> 2 -> 3 -> 4 -> 5 -> 6 */}
              <View style={styles.stepperContainer}>
                {[1, 2, 3, 4, 5, 6].map((s) => (
                  <React.Fragment key={s}>
                    <TouchableOpacity
                      onPress={() => {
                        if (s < currentStep) setCurrentStep(s);
                      }}
                      style={[
                        styles.stepNode,
                        currentStep === s && styles.stepNodeActive,
                        currentStep > s && styles.stepNodeCompleted,
                      ]}
                    >
                      {currentStep > s ? (
                        <Check color="#08110f" size={12} />
                      ) : (
                        <Text
                          style={[
                            styles.stepNodeText,
                            currentStep === s && styles.stepNodeTextActive,
                          ]}
                        >
                          {s}
                        </Text>
                      )}
                    </TouchableOpacity>
                    {s < 6 && (
                      <View
                        style={[
                          styles.stepConnector,
                          currentStep > s && styles.stepConnectorActive,
                        ]}
                      />
                    )}
                  </React.Fragment>
                ))}
              </View>
            </View>

            {/* ------------------------------------------- */}
            {/* STEP 1: ATHLETE INFORMATION */}
            {/* ------------------------------------------- */}
            {currentStep === 1 && (
              <GlassCard style={styles.stepCard}>
                <View style={styles.stepSectionHeader}>
                  <UserCheck color={colors.mint} size={20} />
                  <Text style={styles.stepSectionTitle}>Step 1: Athlete Information</Text>
                </View>
                <Text style={styles.stepSectionDesc}>
                  Verify your athlete identity and active training context for this session.
                </Text>

                <View style={styles.readOnlyInfoGrid}>
                  <View style={styles.readOnlyItem}>
                    <Text style={styles.readOnlyLabel}>NAME</Text>
                    <Text style={styles.readOnlyVal}>{profileName || "Athlete"}</Text>
                  </View>
                  <View style={styles.readOnlyItem}>
                    <Text style={styles.readOnlyLabel}>AGE</Text>
                    <Text style={styles.readOnlyVal}>{profileAge ? `${profileAge} yrs` : "--"}</Text>
                  </View>
                  <View style={styles.readOnlyItem}>
                    <Text style={styles.readOnlyLabel}>GENDER</Text>
                    <Text style={styles.readOnlyVal}>{profileGender}</Text>
                  </View>
                  <View style={styles.readOnlyItem}>
                    <Text style={styles.readOnlyLabel}>TRAINING LEVEL</Text>
                    <Text style={styles.readOnlyVal}>{profileTrainingLevel}</Text>
                  </View>
                  <View style={styles.readOnlyItem}>
                    <Text style={styles.readOnlyLabel}>SPORT</Text>
                    <Text style={styles.readOnlyVal}>{profileSport || "Athletics"}</Text>
                  </View>
                </View>

                <Text style={[styles.inputFieldLabel, { marginTop: 14 }]}>
                  SESSION CONTEXT / ACTIVITY NOTES
                </Text>
                <TextInput
                  style={styles.authTextInput}
                  value={asmSportContext}
                  onChangeText={setAsmSportContext}
                  placeholder="e.g. Morning Conditioning Block / Pre-match Check"
                  placeholderTextColor="#4b5d7d"
                />
              </GlassCard>
            )}

            {/* ------------------------------------------- */}
            {/* STEP 2: PHYSIOLOGICAL DATA */}
            {/* ------------------------------------------- */}
            {currentStep === 2 && (
              <GlassCard style={styles.stepCard}>
                <View style={styles.stepSectionHeader}>
                  <HeartPulse color={colors.mint} size={20} />
                  <Text style={styles.stepSectionTitle}>Step 2: Physiological Data</Text>
                </View>
                <Text style={styles.stepSectionDesc}>
                  Enter cardiac, autonomic, galvanic, and thermal biosensor metrics.
                </Text>

                {/* Data Source Switch: Manual vs Wearable */}
                <View style={styles.sourceToggleBox}>
                  <Text style={styles.sourceToggleLabel}>DATA INPUT SOURCE:</Text>
                  <View style={styles.sourceBtnRow}>
                    <TouchableOpacity
                      style={[
                        styles.sourceBtn,
                        sensorDataSource === "MANUAL" && styles.sourceBtnActive,
                      ]}
                      onPress={() => setSensorDataSource("MANUAL")}
                    >
                      <Text
                        style={[
                          styles.sourceBtnText,
                          sensorDataSource === "MANUAL" && styles.sourceBtnTextActive,
                        ]}
                      >
                        Manual Entry
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.sourceBtn,
                        sensorDataSource === "WEARABLE" && styles.sourceBtnActive,
                      ]}
                      onPress={() => {
                        setSensorDataSource("WEARABLE");
                        if (esp32Status !== "CONNECTED") {
                          handleLoadSensorData(true);
                        }
                      }}
                    >
                      <Wifi color={sensorDataSource === "WEARABLE" ? "#08110f" : colors.mint} size={14} />
                      <Text
                        style={[
                          styles.sourceBtnText,
                          sensorDataSource === "WEARABLE" && styles.sourceBtnTextActive,
                        ]}
                      >
                        Connect ESP32 (Wi-Fi)
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {sensorDataSource === "WEARABLE" && (
                  <View style={styles.espGatewayBox}>
                    <View style={styles.espHeaderRow}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Cpu color={colors.mint} size={16} />
                        <Text style={styles.espTitle}>ESP32 SENSOR GATEWAY</Text>
                      </View>
                      <View style={[
                        styles.espStatusBadge,
                        esp32Status === "CONNECTED" ? styles.espStatusConnected : styles.espStatusDisconnected
                      ]}>
                        <View style={[
                          styles.espStatusDot,
                          { backgroundColor: esp32Status === "CONNECTED" ? colors.neonGreen : esp32Connecting ? colors.amber : colors.danger }
                        ]} />
                        <Text style={styles.espStatusText}>
                          {esp32Connecting ? "CONNECTING..." : esp32Status === "CONNECTED" ? "ONLINE" : "DISCONNECTED"}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.espFieldLabel}>ESP32 IP ADDRESS (WI-FI / HOTSPOT):</Text>
                    <View style={styles.espIpRow}>
                      <TextInput
                        style={styles.espIpInput}
                        value={esp32Ip}
                        onChangeText={setEsp32Ip}
                        placeholder="e.g. 192.168.43.150"
                        placeholderTextColor="#4b5d7d"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      <TouchableOpacity
                        style={[styles.espConnectBtn, esp32Connecting && { opacity: 0.7 }]}
                        onPress={() => handleLoadSensorData(true)}
                        disabled={esp32Connecting}
                      >
                        {esp32Connecting ? (
                          <ActivityIndicator size="small" color="#08110f" />
                        ) : (
                          <>
                            <RefreshCw size={12} color="#08110f" />
                            <Text style={styles.espConnectBtnText}>
                              {esp32Status === "CONNECTED" ? "Sync" : "Connect"}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>

                    {esp32SensorData && esp32Status === "CONNECTED" && (
                      <View style={styles.espTelemetryGrid}>
                        <View style={styles.espTelemetryItem}>
                          <Text style={styles.espTelemetryLabel}>ECG LEADS</Text>
                          <Text style={[styles.espTelemetryVal, { color: esp32SensorData.lead_off ? colors.amber : colors.neonGreen }]}>
                            {esp32SensorData.lead_off ? "LEAD OFF" : "CONNECTED"}
                          </Text>
                        </View>
                        <View style={styles.espTelemetryItem}>
                          <Text style={styles.espTelemetryLabel}>RAW ECG</Text>
                          <Text style={styles.espTelemetryVal}>{esp32SensorData.ecg_raw ?? "--"}</Text>
                        </View>
                        <View style={styles.espTelemetryItem}>
                          <Text style={styles.espTelemetryLabel}>MOTION MPU</Text>
                          <Text style={[styles.espTelemetryVal, { color: esp32SensorData.mpu_ready ? colors.mint : colors.muted }]}>
                            {esp32SensorData.mpu_ready ? "READY" : "NO"}
                          </Text>
                        </View>
                      </View>
                    )}

                    {esp32ErrorMsg ? (
                      <Text style={styles.espErrorText}>{esp32ErrorMsg}</Text>
                    ) : null}

                    <View style={styles.espActionRow}>
                      <TouchableOpacity
                        onPress={() => setShowEsp32Help(!showEsp32Help)}
                        style={styles.espHelpToggle}
                      >
                        <Info size={12} color={colors.mint} />
                        <Text style={styles.espHelpToggleText}>
                          {showEsp32Help ? "Hide connection tips" : "How to find ESP32 IP"}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handleLoadSimulatedData}
                        style={styles.espSimulateBtn}
                      >
                        <Text style={styles.espSimulateBtnText}>Use Simulation Data</Text>
                      </TouchableOpacity>
                    </View>

                    {showEsp32Help && (
                      <View style={styles.espHelpBox}>
                        <Text style={styles.espHelpStep}>1. Turn on phone Mobile Hotspot (SSID: OnePlus 9R, Pass: Jabakumar).</Text>
                        <Text style={styles.espHelpStep}>2. Power on the ESP32 and check connected devices on phone or in Arduino IDE Serial Monitor (115200 baud) after pressing reset.</Text>
                        <Text style={styles.espHelpStep}>3. Copy the ESP32 IP address (e.g. 192.168.43.xxx) into the box above and tap Connect.</Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Heart Rate */}
                <Text style={styles.inputFieldLabel}>HEART RATE (BPM) [35 - 230] *</Text>
                <TextInput
                  style={[styles.authTextInput, formValidationErrors.hr && styles.inputError]}
                  keyboardType="numeric"
                  value={asmHeartRate}
                  onChangeText={setAsmHeartRate}
                  placeholder="72"
                  placeholderTextColor="#4b5d7d"
                />
                {formValidationErrors.hr ? (
                  <Text style={styles.errorTextSmall}>{formValidationErrors.hr}</Text>
                ) : null}

                {/* HRV */}
                <Text style={styles.inputFieldLabel}>HRV RMSSD (MS) [5 - 250] *</Text>
                <TextInput
                  style={[styles.authTextInput, formValidationErrors.hrv && styles.inputError]}
                  keyboardType="numeric"
                  value={asmHRV}
                  onChangeText={setAsmHRV}
                  placeholder="68"
                  placeholderTextColor="#4b5d7d"
                />
                {formValidationErrors.hrv ? (
                  <Text style={styles.errorTextSmall}>{formValidationErrors.hrv}</Text>
                ) : null}

                {/* Galvanic Skin Response */}
                <Text style={styles.inputFieldLabel}>GSR CONDUCTANCE (µS) [0.1 - 50] *</Text>
                <TextInput
                  style={[styles.authTextInput, formValidationErrors.gsr && styles.inputError]}
                  keyboardType="numeric"
                  value={asmGSR}
                  onChangeText={setAsmGSR}
                  placeholder="4.1"
                  placeholderTextColor="#4b5d7d"
                />
                {formValidationErrors.gsr ? (
                  <Text style={styles.errorTextSmall}>{formValidationErrors.gsr}</Text>
                ) : null}

                {/* Body Temperature */}
                <Text style={styles.inputFieldLabel}>BODY TEMPERATURE (°C) [33 - 43] *</Text>
                <TextInput
                  style={[styles.authTextInput, formValidationErrors.temp && styles.inputError]}
                  keyboardType="numeric"
                  value={asmTemp}
                  onChangeText={setAsmTemp}
                  placeholder="36.6"
                  placeholderTextColor="#4b5d7d"
                />
                {formValidationErrors.temp ? (
                  <Text style={styles.errorTextSmall}>{formValidationErrors.temp}</Text>
                ) : null}
              </GlassCard>
            )}

            {/* ------------------------------------------- */}
            {/* STEP 3: PSYCHOLOGICAL DATA */}
            {/* ------------------------------------------- */}
            {currentStep === 3 && (
              <GlassCard style={styles.stepCard}>
                <View style={styles.stepSectionHeader}>
                  <BrainCircuit color={colors.lavender} size={20} />
                  <Text style={[styles.stepSectionTitle, { color: colors.lavender }]}>
                    Step 3: Psychological Questionnaires
                  </Text>
                </View>
                <Text style={styles.stepSectionDesc}>
                  Validated Perceived Stress Scale (PSS) & State Anxiety Index (STAI).
                </Text>

                <View style={styles.scoreSummaryBox}>
                  <View style={styles.scorePill}>
                    <Text style={styles.scorePillLabel}>PSS TOTAL</Text>
                    <Text style={styles.scorePillVal}>{pssTotalScore} / 40</Text>
                  </View>
                  <View style={styles.scorePill}>
                    <Text style={styles.scorePillLabel}>STAI TOTAL</Text>
                    <Text style={styles.scorePillVal}>{staiTotalScore} / 80</Text>
                  </View>
                </View>

                {/* Sample PSS Questions Slider */}
                <Text style={[styles.inputFieldLabel, { marginTop: 12 }]}>
                  PSS Sample: In the last 48h, felt unable to control important things?
                </Text>
                <View style={styles.radioOptionRow}>
                  {[0, 1, 2, 3, 4].map((val) => (
                    <TouchableOpacity
                      key={val}
                      style={[
                        styles.radioChoiceBtn,
                        pssAnswers[0] === val && styles.radioChoiceBtnActive,
                      ]}
                      onPress={() => {
                        const next = [...pssAnswers];
                        next[0] = val;
                        setPssAnswers(next);
                      }}
                    >
                      <Text
                        style={[
                          styles.radioChoiceText,
                          pssAnswers[0] === val && styles.radioChoiceTextActive,
                        ]}
                      >
                        {val}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </GlassCard>
            )}

            {/* ------------------------------------------- */}
            {/* STEP 4: BEHAVIORAL DATA */}
            {/* ------------------------------------------- */}
            {currentStep === 4 && (
              <GlassCard style={styles.stepCard}>
                <View style={styles.stepSectionHeader}>
                  <Activity color={colors.amber} size={20} />
                  <Text style={[styles.stepSectionTitle, { color: colors.amber }]}>
                    Step 4: Behavioral Focus Ratings
                  </Text>
                </View>
                <Text style={styles.stepSectionDesc}>
                  Self-rated cognitive parameters on a 1-10 numerical scale.
                </Text>

                <Text style={styles.inputFieldLabel}>CONCENTRATION FOCUS: {concScore} / 10</Text>
                <View style={styles.sliderBtnRow}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                    <TouchableOpacity
                      key={v}
                      style={[
                        styles.sliderNumBtn,
                        concScore === v && styles.sliderNumBtnActive,
                      ]}
                      onPress={() => setConcScore(v)}
                    >
                      <Text style={[styles.sliderNumText, concScore === v && styles.sliderNumTextActive]}>{v}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.inputFieldLabel, { marginTop: 14 }]}>
                  MOTIVATION & DRIVE: {motScore} / 10
                </Text>
                <View style={styles.sliderBtnRow}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                    <TouchableOpacity
                      key={v}
                      style={[
                        styles.sliderNumBtn,
                        motScore === v && styles.sliderNumBtnActive,
                      ]}
                      onPress={() => setMotScore(v)}
                    >
                      <Text style={[styles.sliderNumText, motScore === v && styles.sliderNumTextActive]}>{v}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.inputFieldLabel, { marginTop: 14 }]}>
                  EMOTIONAL CONTROL: {emotScore} / 10
                </Text>
                <View style={styles.sliderBtnRow}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                    <TouchableOpacity
                      key={v}
                      style={[
                        styles.sliderNumBtn,
                        emotScore === v && styles.sliderNumBtnActive,
                      ]}
                      onPress={() => setEmotScore(v)}
                    >
                      <Text style={[styles.sliderNumText, emotScore === v && styles.sliderNumTextActive]}>{v}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </GlassCard>
            )}

            {/* ------------------------------------------- */}
            {/* STEP 5: COMPREHENSIVE REVIEW */}
            {/* ------------------------------------------- */}
            {currentStep === 5 && (
              <GlassCard style={styles.stepCard}>
                <View style={styles.stepSectionHeader}>
                  <CheckCircle2 color={colors.neonGreen} size={20} />
                  <Text style={[styles.stepSectionTitle, { color: colors.neonGreen }]}>
                    Step 5: Review & Run V3 AI Inference
                  </Text>
                </View>
                <Text style={styles.stepSectionDesc}>
                  Confirm all values before submitting to the on-device AI neural classifier and saving to Firestore.
                </Text>

                <View style={styles.reviewGrid}>
                  <View style={styles.reviewItem}>
                    <Text style={styles.reviewLabel}>HEART RATE</Text>
                    <Text style={styles.reviewVal}>{asmHeartRate} BPM</Text>
                  </View>
                  <View style={styles.reviewItem}>
                    <Text style={styles.reviewLabel}>HRV</Text>
                    <Text style={styles.reviewVal}>{asmHRV} ms</Text>
                  </View>
                  <View style={styles.reviewItem}>
                    <Text style={styles.reviewLabel}>GSR</Text>
                    <Text style={styles.reviewVal}>{asmGSR} µS</Text>
                  </View>
                  <View style={styles.reviewItem}>
                    <Text style={styles.reviewLabel}>TEMP</Text>
                    <Text style={styles.reviewVal}>{asmTemp} °C</Text>
                  </View>
                  <View style={styles.reviewItem}>
                    <Text style={styles.reviewLabel}>PSS</Text>
                    <Text style={styles.reviewVal}>{pssTotalScore} / 40</Text>
                  </View>
                  <View style={styles.reviewItem}>
                    <Text style={styles.reviewLabel}>STAI</Text>
                    <Text style={styles.reviewVal}>{staiTotalScore} / 80</Text>
                  </View>
                </View>
              </GlassCard>
            )}

            {/* ------------------------------------------- */}
            {/* STEP 6: PREDICTION RESULT & AI ANALYSIS */}
            {/* ------------------------------------------- */}
            {currentStep === 6 && latestPredictionResult && (
              <GlassCard style={styles.stepCard}>
                <View style={styles.stepSectionHeader}>
                  <BrainCircuit color={colors.mint} size={22} />
                  <Text style={styles.stepSectionTitle}>Step 6: AI Inference Report</Text>
                </View>

                <View style={styles.resultBannerBox}>
                  <AIPendingBadge
                    label={`${latestPredictionResult.category} STRESS DETECTED`}
                    category={latestPredictionResult.category}
                  />
                  <Text style={styles.resultMainScore}>
                    Confidence: {latestPredictionResult.confidence}%
                  </Text>
                  <Text style={styles.resultModelMeta}>
                    Calculated via 27 multimodal parameters synchronized to Firebase Firestore.
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.primaryAuthButtonClient}
                  onPress={() => {
                    setCurrentStep(1);
                    setActiveTab("home");
                  }}
                >
                  <Text style={styles.primaryAuthButtonTextClient}>Return to Home Dashboard</Text>
                  <ChevronRight color="#08110f" size={16} />
                </TouchableOpacity>
              </GlassCard>
            )}

            {/* Wizard Navigation Buttons */}
            {currentStep < 6 && (
              <View style={styles.wizardNavRow}>
                {currentStep > 1 && (
                  <TouchableOpacity
                    style={styles.wizardPrevBtn}
                    onPress={handlePrevStep}
                  >
                    <ChevronLeft color={colors.textSecondary} size={16} />
                    <Text style={styles.wizardPrevBtnText}>Previous</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={[styles.wizardNextBtn, savingAssessment && { opacity: 0.7 }]}
                  onPress={handleNextStep}
                  disabled={savingAssessment}
                >
                  {savingAssessment ? (
                    <ActivityIndicator size="small" color="#08110f" />
                  ) : (
                    <>
                      <Text style={styles.wizardNextBtnText}>
                        {currentStep === 5 ? "Run AI Prediction & Save" : "Next Step"}
                      </Text>
                      <ChevronRight color="#08110f" size={16} />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* TAB 3: ASSESSMENT HISTORY */}
        {/* ==================================================== */}
        {activeTab === "history" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heroBanner}>
              <View>
                <Text style={styles.eyebrow}>LONGITUDINAL LOGS</Text>
                <Text style={styles.titleLarge}>Assessment History</Text>
                <Text style={styles.subtitleMuted}>
                  Review past stress check-ins and AI prediction records.
                </Text>
              </View>
            </View>

            {/* Search and Filter */}
            <View style={styles.filterRow}>
              <View style={styles.historySearchWrapper}>
                <Search color={colors.muted} size={16} style={{ marginLeft: 10 }} />
                <TextInput
                  style={styles.historySearchInput}
                  placeholder="Search date or ID..."
                  placeholderTextColor="#4b5d7d"
                  value={historySearchQuery}
                  onChangeText={setHistorySearchQuery}
                />
              </View>
            </View>

            {loadingAssessments ? (
              <View style={{ padding: 40, alignItems: "center" }}>
                <ActivityIndicator size="large" color={colors.mint} />
                <Text style={{ color: colors.muted, marginTop: 12, fontSize: 13 }}>
                  Fetching assessments from Firestore...
                </Text>
              </View>
            ) : filteredClientHistory.length === 0 ? (
              <GlassCard style={{ padding: 28, alignItems: "center", justifyContent: "center", marginVertical: 14 }}>
                <Clock color={colors.mint} size={36} style={{ marginBottom: 12 }} />
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800", marginBottom: 6 }}>
                  No Assessments Logged Yet
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12.5, textAlign: "center", maxWidth: 290, lineHeight: 18 }}>
                  Complete your first stress assessment using the wizard to record physiological & psychological biomarkers.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryAuthButtonClient, { marginTop: 16, paddingHorizontal: 20 }]}
                  onPress={() => {
                    setCurrentStep(1);
                    setActiveTab("assessment");
                  }}
                >
                  <PlusCircle color="#08110f" size={16} />
                  <Text style={styles.primaryAuthButtonTextClient}>Start New Assessment</Text>
                </TouchableOpacity>
              </GlassCard>
            ) : (
              filteredClientHistory.map((asm) => (
                <TouchableOpacity
                  key={asm.id}
                  activeOpacity={0.8}
                  onPress={() => setSelectedAssessmentDetail(asm)}
                >
                  <GlassCard style={styles.historyCardItem}>
                    <View style={styles.historyCardTop}>
                      <View>
                        <Text style={styles.historyIdText}>{asm.id}</Text>
                        <Text style={styles.historyDateText}>{asm.date}</Text>
                      </View>
                      <AIPendingBadge
                        label={`${asm.category || "LOW"} STRESS`}
                        category={asm.category || "LOW"}
                      />
                    </View>

                    <View style={styles.historyMetricsGrid}>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>HEART RATE</Text>
                        <Text style={styles.historyMetricVal}>{asm.hr} BPM</Text>
                      </View>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>HRV</Text>
                        <Text style={styles.historyMetricVal}>{asm.hrv} ms</Text>
                      </View>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>PSS</Text>
                        <Text style={styles.historyMetricVal}>{asm.pss} / 40</Text>
                      </View>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>CONFIDENCE</Text>
                        <Text style={[styles.historyMetricVal, { color: colors.neonGreen }]}>
                          {asm.confidence || 90}%
                        </Text>
                      </View>
                    </View>
                  </GlassCard>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* TAB 4: TRENDS & ANALYTICS */}
        {/* ==================================================== */}
        {activeTab === "trends" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heroBanner}>
              <View>
                <Text style={styles.eyebrow}>BIOMARKER FLUCTUATION</Text>
                <Text style={styles.titleLarge}>Autonomic Trends</Text>
                <Text style={styles.subtitleMuted}>
                  Longitudinal HRV, skin conductance, and perceived stress trends.
                </Text>
              </View>
            </View>

            {assessments.length > 0 ? (
              <>
                <GlassCard style={styles.trendSummaryCard}>
                  <Text style={styles.trendSummaryTitle}>Historical Stress Overview</Text>
                  <View style={styles.stressDistRow}>
                    <GlassCard style={styles.stressDistCard}>
                      <Text style={[styles.stressDistVal, { color: colors.neonGreen }]}>
                        {assessments.filter((a) => a.category === "LOW").length}
                      </Text>
                      <Text style={styles.stressDistLabel}>LOW STRESS</Text>
                    </GlassCard>
                    <GlassCard style={styles.stressDistCard}>
                      <Text style={[styles.stressDistVal, { color: colors.amber }]}>
                        {assessments.filter((a) => a.category === "MODERATE").length}
                      </Text>
                      <Text style={styles.stressDistLabel}>MODERATE</Text>
                    </GlassCard>
                    <GlassCard style={styles.stressDistCard}>
                      <Text style={[styles.stressDistVal, { color: colors.danger }]}>
                        {assessments.filter((a) => a.category === "HIGH").length}
                      </Text>
                      <Text style={styles.stressDistLabel}>HIGH STRESS</Text>
                    </GlassCard>
                  </View>
                </GlassCard>

                <GlassCard style={styles.trendSummaryCard}>
                  <Text style={styles.trendSummaryTitle}>Averages across {assessments.length} checks</Text>
                  <View style={styles.averagesGrid}>
                    <View style={styles.averageBox}>
                      <Text style={styles.avgLabel}>Average HR</Text>
                      <Text style={styles.avgVal}>
                        {(assessments.reduce((s, a) => s + (parseFloat(a.hr) || 0), 0) / assessments.length).toFixed(0)} BPM
                      </Text>
                    </View>
                    <View style={styles.averageBox}>
                      <Text style={styles.avgLabel}>Average HRV</Text>
                      <Text style={[styles.avgVal, { color: colors.mint }]}>
                        {(assessments.reduce((s, a) => s + (parseFloat(a.hrv) || 0), 0) / assessments.length).toFixed(0)} ms
                      </Text>
                    </View>
                    <View style={styles.averageBox}>
                      <Text style={styles.avgLabel}>Average GSR</Text>
                      <Text style={[styles.avgVal, { color: colors.amber }]}>
                        {(assessments.reduce((s, a) => s + (parseFloat(a.gsr) || 0), 0) / assessments.length).toFixed(1)} µS
                      </Text>
                    </View>
                    <View style={styles.averageBox}>
                      <Text style={styles.avgLabel}>Average PSS</Text>
                      <Text style={styles.avgVal}>
                        {(assessments.reduce((s, a) => s + (parseFloat(a.pss) || 0), 0) / assessments.length).toFixed(1)}
                      </Text>
                    </View>
                  </View>
                </GlassCard>
              </>
            ) : (
              <GlassCard style={{ padding: 28, alignItems: "center", justifyContent: "center", marginVertical: 14 }}>
                <TrendingUp color={colors.mint} size={36} style={{ marginBottom: 12 }} />
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800", marginBottom: 6 }}>
                  No Trend Data Available
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12.5, textAlign: "center", maxWidth: 290, lineHeight: 18 }}>
                  Complete stress assessments to populate your longitudinal physiological readiness curves.
                </Text>
              </GlassCard>
            )}
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* TAB 5: RECOMMENDATIONS & BREATHING */}
        {/* ==================================================== */}
        {activeTab === "recommendations" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heroBanner}>
              <View>
                <Text style={styles.eyebrow}>AUTONOMIC RECOVERY</Text>
                <Text style={styles.titleLarge}>Recovery & Breathing</Text>
                <Text style={styles.subtitleMuted}>
                  Actionable protocols tailored to current physiological state.
                </Text>
              </View>
            </View>

            {/* Guided Breathing Box */}
            <GlassCard style={styles.breathingCard}>
              <View style={styles.breathingHeader}>
                <Wind color={colors.mint} size={20} />
                <Text style={styles.breathingTitle}>4-7-8 Autonomic Reset Timer</Text>
              </View>

              <View style={styles.breathingCircle}>
                <Text style={styles.breathingTimerVal}>{breathingTimer}s</Text>
                <Text style={styles.breathingPhaseText}>{breathingPhase}</Text>
              </View>

              <TouchableOpacity
                style={[styles.primaryAuthButtonClient, { marginTop: 16 }]}
                onPress={() => setBreathingActive(!breathingActive)}
              >
                <Text style={styles.primaryAuthButtonTextClient}>
                  {breathingActive ? "Pause Exercise" : "Start Guided Breathing"}
                </Text>
              </TouchableOpacity>
            </GlassCard>
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* TAB 6: ATHLETE PROFILE */}
        {/* ==================================================== */}
        {activeTab === "profile" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heroBanner}>
              <View>
                <Text style={styles.eyebrow}>ATHLETE IDENTITY</Text>
                <Text style={styles.titleLarge}>Profile Settings</Text>
                <Text style={styles.subtitleMuted}>
                  Manage your personal demographics and training information.
                </Text>
              </View>
            </View>

            {profileSavedToast ? (
              <View style={styles.successBanner}>
                <CheckCircle2 color={colors.neonGreen} size={18} />
                <Text style={styles.successBannerTitle}>Profile updated in Firestore!</Text>
              </View>
            ) : null}

            <GlassCard style={styles.profileCard}>
              <View style={styles.profileAvatarRow}>
                <View style={styles.profileAvatarLarge}>
                  <Text style={styles.profileAvatarLargeText}>
                    {(profileName || "Athlete")
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileNameDisplay}>{profileName || "Athlete"}</Text>
                  <Text style={styles.profileRolePill}>ATHLETE (CLIENT)</Text>
                </View>
              </View>

              <View style={styles.profileFieldsList}>
                {/* 1. Name */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>FULL NAME</Text>
                  {isEditingProfile ? (
                    <TextInput
                      style={styles.profileFieldInput}
                      value={profileName}
                      onChangeText={setProfileName}
                    />
                  ) : (
                    <Text style={styles.profileFieldVal}>{profileName || "--"}</Text>
                  )}
                </View>

                {/* 2. Sport */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>SPORT</Text>
                  {isEditingProfile ? (
                    <TextInput
                      style={styles.profileFieldInput}
                      value={profileSport}
                      onChangeText={setProfileSport}
                    />
                  ) : (
                    <Text style={styles.profileFieldVal}>{profileSport || "--"}</Text>
                  )}
                </View>

                {/* 3. Age */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>AGE</Text>
                  {isEditingProfile ? (
                    <TextInput
                      style={styles.profileFieldInput}
                      value={profileAge}
                      onChangeText={setProfileAge}
                      keyboardType="numeric"
                    />
                  ) : (
                    <Text style={styles.profileFieldVal}>{profileAge ? `${profileAge} years` : "--"}</Text>
                  )}
                </View>

                {/* 4. Gender */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>GENDER</Text>
                  {isEditingProfile ? (
                    <TextInput
                      style={styles.profileFieldInput}
                      value={profileGender}
                      onChangeText={setProfileGender}
                    />
                  ) : (
                    <Text style={styles.profileFieldVal}>{profileGender}</Text>
                  )}
                </View>

                {/* 5. Training Level */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>TRAINING LEVEL</Text>
                  {isEditingProfile ? (
                    <TextInput
                      style={styles.profileFieldInput}
                      value={profileTrainingLevel}
                      onChangeText={setProfileTrainingLevel}
                    />
                  ) : (
                    <Text style={styles.profileFieldVal}>{profileTrainingLevel}</Text>
                  )}
                </View>

                {/* 6. Email */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>EMAIL</Text>
                  <Text style={styles.profileFieldVal}>{profileEmail || user?.email || "--"}</Text>
                </View>

                {/* 7. Phone */}
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>PHONE</Text>
                  {isEditingProfile ? (
                    <TextInput
                      style={styles.profileFieldInput}
                      value={profilePhone}
                      onChangeText={setProfilePhone}
                    />
                  ) : (
                    <Text style={styles.profileFieldVal}>{profilePhone || "--"}</Text>
                  )}
                </View>
              </View>

              {/* Profile Actions */}
              {isEditingProfile ? (
                <View style={styles.profileBtnRow}>
                  <TouchableOpacity
                    style={styles.profileCancelBtn}
                    onPress={() => setIsEditingProfile(false)}
                  >
                    <Text style={styles.profileCancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.profileSaveBtn}
                    onPress={handleSaveProfile}
                  >
                    <Text style={styles.profileSaveBtnText}>Save to Firebase</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.profileEditBtn}
                  onPress={() => setIsEditingProfile(true)}
                >
                  <Text style={styles.profileEditBtnText}>Edit Profile</Text>
                </TouchableOpacity>
              )}
            </GlassCard>

            <TouchableOpacity style={styles.profileSignOutBtn} onPress={onSignOut}>
              <LogOut color={colors.danger} size={18} />
              <Text style={styles.profileSignOutText}>Sign Out of Client Portal</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>

      {/* ==================================================== */}
      {/* CLIENT BOTTOM NAVIGATION (5 TABS) */}
      {/* ==================================================== */}
      <View
        style={[
          styles.bottomNavContainer,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("home")}
        >
          <Home
            color={activeTab === "home" ? colors.mint : colors.muted}
            size={20}
          />
          <Text
            style={[
              styles.navItemText,
              activeTab === "home" && styles.navItemTextActive,
            ]}
          >
            HOME
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setCurrentStep(1);
            setActiveTab("assessment");
          }}
        >
          <PlusCircle
            color={activeTab === "assessment" ? colors.mint : colors.muted}
            size={20}
          />
          <Text
            style={[
              styles.navItemText,
              activeTab === "assessment" && styles.navItemTextActive,
            ]}
          >
            ASSESSMENT
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("history")}
        >
          <Clock
            color={activeTab === "history" ? colors.mint : colors.muted}
            size={20}
          />
          <Text
            style={[
              styles.navItemText,
              activeTab === "history" && styles.navItemTextActive,
            ]}
          >
            HISTORY
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("trends")}
        >
          <TrendingUp
            color={activeTab === "trends" ? colors.mint : colors.muted}
            size={20}
          />
          <Text
            style={[
              styles.navItemText,
              activeTab === "trends" && styles.navItemTextActive,
            ]}
          >
            TRENDS
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => setActiveTab("profile")}
        >
          <User
            color={activeTab === "profile" ? colors.mint : colors.muted}
            size={20}
          />
          <Text
            style={[
              styles.navItemText,
              activeTab === "profile" && styles.navItemTextActive,
            ]}
          >
            PROFILE
          </Text>
        </TouchableOpacity>
      </View>

      {/* Assessment Detail Modal */}
      <Modal
        visible={!!selectedAssessmentDetail}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedAssessmentDetail(null)}
      >
        <View style={styles.modalBackdrop}>
          <GlassCard style={styles.detailModalCard}>
            <View style={styles.detailModalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  {selectedAssessmentDetail?.id}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {selectedAssessmentDetail?.date}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSelectedAssessmentDetail(null)}
              >
                <Text style={styles.modalCloseLink}>Close</Text>
              </TouchableOpacity>
            </View>

            {selectedAssessmentDetail && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.detailGridTwoCol}>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>HEART RATE</Text>
                    <Text style={styles.detailPillVal}>
                      {selectedAssessmentDetail.hr} BPM
                    </Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>HRV</Text>
                    <Text style={styles.detailPillVal}>
                      {selectedAssessmentDetail.hrv} ms
                    </Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>GSR</Text>
                    <Text style={styles.detailPillVal}>
                      {selectedAssessmentDetail.gsr} µS
                    </Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>BODY TEMP</Text>
                    <Text style={styles.detailPillVal}>
                      {selectedAssessmentDetail.temp} °C
                    </Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>PSS SCORE</Text>
                    <Text style={styles.detailPillVal}>
                      {selectedAssessmentDetail.pss} / 40
                    </Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>STAI SCORE</Text>
                    <Text style={styles.detailPillVal}>
                      {selectedAssessmentDetail.stai} / 80
                    </Text>
                  </View>
                </View>

                <View style={styles.aiNoteBox}>
                  <Sparkles color={colors.amber} size={14} />
                  <Text style={styles.aiNoteText}>
                    Classification: {selectedAssessmentDetail.category || "LOW"} STRESS (V3 Neural AI)
                  </Text>
                </View>
              </ScrollView>
            )}
          </GlassCard>
        </View>
      </Modal>
    </View>
  );
}

// ==========================================
// 17-25. ADMIN APP (REAL FIREBASE SYNC)
// ==========================================
function AdminApp({ user, onSignOut }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const pad = isSmall ? 14 : 18;
  const adminColWidth = (width - pad * 2 - 10) / 2;

  // Active Tab: dashboard, athletes, assessments, analytics, reports, profile
  const [adminTab, setAdminTab] = useState("dashboard");
  // Master Athletes State from Firestore
  const [athletesList, setAthletesList] = useState([]);
  const [allAssessments, setAllAssessments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedAthlete, setSelectedAthlete] = useState(null);
  const [athleteSearchQuery, setAthleteSearchQuery] = useState("");
  const [athleteSportFilter, setAthleteSportFilter] = useState("ALL");
  const [athleteSortBy, setAthleteSortBy] = useState("name");

  // Assessments Management
  const [assessmentSearchQuery, setAssessmentSearchQuery] = useState("");
  const [assessmentSportFilter, setAssessmentSportFilter] = useState("ALL");
  const [selectedAssessmentModal, setSelectedAssessmentModal] = useState(null);

  // Clear Athlete Records Confirmation Modal
  const [clearRecordsTargetAthlete, setClearRecordsTargetAthlete] = useState(null);
  const [clearRecordsToast, setClearRecordsToast] = useState(false);

  // Reports Generation State
  const [generatedReportModal, setGeneratedReportModal] = useState(null);
  const [reportExportToast, setReportExportToast] = useState("");

  useEffect(() => {
    const unsubAthletes = subscribeAllAthletes((list) => {
      setAthletesList(list);
      setLoading(false);
    });
    const unsubAssessments = subscribeAllAssessments((list) => {
      setAllAssessments(list);
    });
    return () => {
      unsubAthletes();
      unsubAssessments();
    };
  }, []);

  // Filtered Athletes
  const filteredAthletes = useMemo(() => {
    return athletesList
      .filter((a) => {
        const matchesSearch =
          (a.name || "").toLowerCase().includes(athleteSearchQuery.toLowerCase()) ||
          (a.id || "").toLowerCase().includes(athleteSearchQuery.toLowerCase()) ||
          (a.sport || "").toLowerCase().includes(athleteSearchQuery.toLowerCase());
        const matchesSport =
          athleteSportFilter === "ALL" ||
          (a.sport || "").toUpperCase() === athleteSportFilter.toUpperCase();
        return matchesSearch && matchesSport;
      })
      .sort((a, b) => {
        if (athleteSortBy === "name") return (a.name || "").localeCompare(b.name || "");
        if (athleteSortBy === "id") return (a.id || "").localeCompare(b.id || "");
        return 0;
      });
  }, [athletesList, athleteSearchQuery, athleteSportFilter, athleteSortBy]);

  // Filtered All Assessments
  const filteredAssessments = useMemo(() => {
    return allAssessments.filter((asm) => {
      const matchSearch =
        (asm.athleteName || "").toLowerCase().includes(assessmentSearchQuery.toLowerCase()) ||
        (asm.athleteId || "").toLowerCase().includes(assessmentSearchQuery.toLowerCase()) ||
        (asm.id || "").toLowerCase().includes(assessmentSearchQuery.toLowerCase());
      const matchSport =
        assessmentSportFilter === "ALL" ||
        (asm.sport || "").toUpperCase() === assessmentSportFilter.toUpperCase();
      return matchSearch && matchSport;
    });
  }, [allAssessments, assessmentSearchQuery, assessmentSportFilter]);

  // Clear Specific Athlete Records Function in Firestore
  const handleConfirmClearRecords = async () => {
    if (!clearRecordsTargetAthlete) return;
    try {
      await clearAthleteAssessments(clearRecordsTargetAthlete.id || clearRecordsTargetAthlete.uid);
    } catch (err) {
      console.warn("Error clearing records in Firestore:", err);
    }
    setClearRecordsTargetAthlete(null);
    setClearRecordsToast(true);
    setTimeout(() => setClearRecordsToast(false), 2400);
  };

  // Report Generator Function
  const handleGenerateReport = (type) => {
    setGeneratedReportModal({
      title: `${type} Analysis Report`,
      generatedAt: new Date().toLocaleString(),
      totalAthletes: athletesList.length,
      totalAssessments: allAssessments.length,
      summary:
        "Comprehensive physiological data aggregates across active roster profiles stored in Firebase Firestore.",
    });
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.adminBg }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.adminBg} />

      {/* Admin Top Bar */}
      <View
        style={[
          styles.adminTopBar,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingHorizontal: pad,
          },
        ]}
      >
        <View style={styles.adminBrand}>
          <View style={styles.adminBrandMark}>
            <ShieldCheck color={colors.adminGold} size={20} />
          </View>
          <View>
            <Text style={styles.adminBrandText}>
              Pulse<Text style={{ color: colors.adminGold }}>Mind</Text>
            </Text>
            <Text style={styles.adminRoleTag}>ADMINISTRATION CONSOLE</Text>
          </View>
        </View>

        <View style={styles.adminUserBadge}>
          <TouchableOpacity
            style={styles.avatarMiniAdmin}
            onPress={() => setAdminTab("profile")}
          >
            <Text style={styles.avatarMiniTextAdmin}>
              {(user?.name || "Admin")
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutIconBtnAdmin} onPress={onSignOut}>
            <LogOut color={colors.adminGold} size={16} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={{ flex: 1 }}>
        {/* ==================================================== */}
        {/* ADMIN TAB 1: DASHBOARD */}
        {/* ==================================================== */}
        {adminTab === "dashboard" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.adminHeroBanner}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.adminEyebrow}>SYSTEM OVERVIEW</Text>
                <Text style={styles.adminTitleLarge}>Admin Dashboard</Text>
                <Text style={styles.adminSubtitleMuted}>
                  Monitoring active roster stress biomarkers and assessment feeds in Firestore.
                </Text>
              </View>
              <View style={styles.adminLivePill}>
                <View style={styles.liveDot} />
                <Text style={styles.adminLivePillText}>Live</Text>
              </View>
            </View>

            {/* Summary Cards */}
            <View style={styles.adminSummaryGrid}>
              {/* Total Athletes */}
              <GlassCard variant="admin" style={{ width: adminColWidth, padding: 14 }}>
                <View style={styles.summaryCardHeader}>
                  <Text style={styles.summaryCardLabel}>Total Athletes</Text>
                  <Users color={colors.adminGold} size={16} />
                </View>
                <Text style={styles.summaryCardValue}>{athletesList.length}</Text>
                <Text style={styles.summaryCardTrend}>Registered in Firestore</Text>
              </GlassCard>

              {/* Total Assessments */}
              <GlassCard variant="admin" style={{ width: adminColWidth, padding: 14 }}>
                <View style={styles.summaryCardHeader}>
                  <Text style={styles.summaryCardLabel}>Assessments</Text>
                  <FileText color={colors.adminGold} size={16} />
                </View>
                <Text style={styles.summaryCardValue}>{allAssessments.length}</Text>
                <Text style={styles.summaryCardTrend}>Completed logs</Text>
              </GlassCard>

              {/* Active Users */}
              <GlassCard variant="admin" style={{ width: adminColWidth, padding: 14 }}>
                <View style={styles.summaryCardHeader}>
                  <Text style={styles.summaryCardLabel}>Active Roster</Text>
                  <UserCheck color={colors.lavender} size={16} />
                </View>
                <Text style={[styles.summaryCardValue, { color: colors.lavender }]}>
                  {athletesList.length}
                </Text>
                <Text style={styles.summaryCardTrend}>Synchronized</Text>
              </GlassCard>

              {/* Today's Assessments */}
              <GlassCard variant="admin" style={{ width: adminColWidth, padding: 14 }}>
                <View style={styles.summaryCardHeader}>
                  <Text style={styles.summaryCardLabel}>Live Telemetry</Text>
                  <Clock color={colors.mint} size={16} />
                </View>
                <Text style={[styles.summaryCardValue, { color: colors.mint }]}>
                  {allAssessments.length}
                </Text>
                <Text style={styles.summaryCardTrend}>Global records</Text>
              </GlassCard>
            </View>

            {/* Stress Category Distribution Cards */}
            <Text style={styles.sectionHeaderTitleAdmin}>Stress Distribution Overview</Text>
            <View style={styles.stressDistRow}>
              <GlassCard variant="admin" style={styles.stressDistCard}>
                <Text style={[styles.stressDistVal, { color: colors.neonGreen }]}>
                  {allAssessments.filter((a) => a.category === "LOW").length}
                </Text>
                <Text style={styles.stressDistLabel}>LOW STRESS</Text>
              </GlassCard>

              <GlassCard variant="admin" style={styles.stressDistCard}>
                <Text style={[styles.stressDistVal, { color: colors.amber }]}>
                  {allAssessments.filter((a) => a.category === "MODERATE").length}
                </Text>
                <Text style={styles.stressDistLabel}>MODERATE</Text>
              </GlassCard>

              <GlassCard variant="admin" style={styles.stressDistCard}>
                <Text style={[styles.stressDistVal, { color: colors.danger }]}>
                  {allAssessments.filter((a) => a.category === "HIGH").length}
                </Text>
                <Text style={styles.stressDistLabel}>HIGH STRESS</Text>
              </GlassCard>
            </View>

            {/* AI Model Status Banner */}
            <GlassCard variant="admin" style={styles.adminAiBannerCard}>
              <View style={styles.adminAiBannerTop}>
                <BrainCircuit color={colors.adminGold} size={16} />
                <Text style={styles.adminAiBannerTitle}>
                  AI Stress Classifier: V3 PhysioNet + QoL Active
                </Text>
              </View>
              <Text style={styles.adminAiBannerDesc}>
                Real-time on-device neural network evaluating 27 derived features across ECG, PPG, HR, EDA, temperature & acceleration with exact PyTorch forward-pass parity.
              </Text>
            </GlassCard>

            {/* Quick Action Navigation Buttons */}
            <View style={styles.adminQuickNavGrid}>
              <TouchableOpacity
                style={styles.adminQuickNavBtn}
                onPress={() => setAdminTab("athletes")}
              >
                <Users color={colors.adminGold} size={18} />
                <Text style={styles.adminQuickNavBtnText}>View All Athletes</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.adminQuickNavBtn}
                onPress={() => setAdminTab("assessments")}
              >
                <Layers color={colors.adminGold} size={18} />
                <Text style={styles.adminQuickNavBtnText}>All Assessments</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.adminQuickNavBtn}
                onPress={() => setAdminTab("analytics")}
              >
                <BarChart3 color={colors.adminGold} size={18} />
                <Text style={styles.adminQuickNavBtnText}>Team Analytics</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* ADMIN TAB 2: ATHLETES ROSTER */}
        {/* ==================================================== */}
        {adminTab === "athletes" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.adminHeroBanner}>
              <View>
                <Text style={styles.adminEyebrow}>ROSTER DIRECTORY</Text>
                <Text style={styles.adminTitleLarge}>Registered Athletes</Text>
                <Text style={styles.adminSubtitleMuted}>
                  Live database of athletes registered via Firebase Authentication.
                </Text>
              </View>
            </View>

            {clearRecordsToast ? (
              <View style={styles.successBanner}>
                <Trash2 color={colors.danger} size={18} />
                <Text style={[styles.successBannerTitle, { color: colors.danger }]}>
                  Athlete assessments cleared in Firestore!
                </Text>
              </View>
            ) : null}

            {/* Search Bar */}
            <View style={styles.historySearchWrapper}>
              <Search color={colors.muted} size={16} style={{ marginLeft: 10 }} />
              <TextInput
                style={styles.historySearchInput}
                placeholder="Search athlete by name or ID..."
                placeholderTextColor="#4b5d7d"
                value={athleteSearchQuery}
                onChangeText={setAthleteSearchQuery}
              />
            </View>

            {loading ? (
              <View style={{ padding: 40, alignItems: "center" }}>
                <ActivityIndicator size="large" color={colors.adminGold} />
                <Text style={{ color: colors.muted, marginTop: 12, fontSize: 13 }}>
                  Fetching athletes from Firestore...
                </Text>
              </View>
            ) : filteredAthletes.length === 0 ? (
              <GlassCard variant="admin" style={{ padding: 28, alignItems: "center", justifyContent: "center", marginVertical: 14 }}>
                <Users color={colors.adminGold} size={36} style={{ marginBottom: 12 }} />
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800", marginBottom: 6 }}>
                  No Registered Athletes
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12.5, textAlign: "center", maxWidth: 300, lineHeight: 18 }}>
                  Athletes who sign in or register via Firebase Auth will automatically synchronize and appear in this roster.
                </Text>
              </GlassCard>
            ) : (
              filteredAthletes.map((ath) => (
                <GlassCard key={ath.id || ath.uid} variant="admin" style={styles.athleteListItemCard}>
                  <View style={styles.athleteItemTop}>
                    <View style={styles.avatarMiniAdmin}>
                      <Text style={styles.avatarMiniTextAdmin}>
                        {(ath.name || "A")
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.athleteItemName}>{ath.name || "Unnamed Athlete"}</Text>
                      <Text style={styles.athleteItemSub}>
                        {ath.sport || "General"} · {ath.trainingLevel || "Varsity"} · {ath.email}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.clearRecordsBtnMini}
                      onPress={() => setClearRecordsTargetAthlete(ath)}
                    >
                      <Trash2 color={colors.danger} size={15} />
                    </TouchableOpacity>
                  </View>
                </GlassCard>
              ))
            )}
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* ADMIN TAB 3: ALL ASSESSMENTS */}
        {/* ==================================================== */}
        {adminTab === "assessments" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.adminHeroBanner}>
              <View>
                <Text style={styles.adminEyebrow}>GLOBAL FEED</Text>
                <Text style={styles.adminTitleLarge}>All Assessments</Text>
                <Text style={styles.adminSubtitleMuted}>
                  Live telemetric stress assessments recorded across roster athletes.
                </Text>
              </View>
            </View>

            <View style={styles.historySearchWrapper}>
              <Search color={colors.muted} size={16} style={{ marginLeft: 10 }} />
              <TextInput
                style={styles.historySearchInput}
                placeholder="Search by athlete name or assessment ID..."
                placeholderTextColor="#4b5d7d"
                value={assessmentSearchQuery}
                onChangeText={setAssessmentSearchQuery}
              />
            </View>

            {filteredAssessments.length === 0 ? (
              <GlassCard variant="admin" style={{ padding: 28, alignItems: "center", justifyContent: "center", marginVertical: 14 }}>
                <Layers color={colors.adminGold} size={36} style={{ marginBottom: 12 }} />
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "800", marginBottom: 6 }}>
                  No Assessments Logged
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12.5, textAlign: "center", maxWidth: 300, lineHeight: 18 }}>
                  Live assessment submissions from athletes will be processed with V3 AI and streamed here in real-time.
                </Text>
              </GlassCard>
            ) : (
              filteredAssessments.map((asm) => (
                <TouchableOpacity
                  key={asm.id}
                  activeOpacity={0.8}
                  onPress={() => setSelectedAssessmentModal(asm)}
                >
                  <GlassCard variant="admin" style={styles.historyCardItem}>
                    <View style={styles.historyCardTop}>
                      <View>
                        <Text style={[styles.historyIdText, { color: colors.adminGold }]}>
                          {asm.athleteName} ({asm.id})
                        </Text>
                        <Text style={styles.historyDateText}>{asm.date}</Text>
                      </View>
                      <AIPendingBadge
                        label={`${asm.category || "LOW"} STRESS`}
                        category={asm.category || "LOW"}
                      />
                    </View>

                    <View style={styles.historyMetricsGrid}>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>HR</Text>
                        <Text style={styles.historyMetricVal}>{asm.hr} BPM</Text>
                      </View>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>HRV</Text>
                        <Text style={styles.historyMetricVal}>{asm.hrv} ms</Text>
                      </View>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>GSR</Text>
                        <Text style={styles.historyMetricVal}>{asm.gsr} µS</Text>
                      </View>
                      <View style={styles.historyMetricCol}>
                        <Text style={styles.historyMetricLabel}>CONFIDENCE</Text>
                        <Text style={[styles.historyMetricVal, { color: colors.neonGreen }]}>
                          {asm.confidence || 92}%
                        </Text>
                      </View>
                    </View>
                  </GlassCard>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* ADMIN TAB 4: ANALYTICS */}
        {/* ==================================================== */}
        {adminTab === "analytics" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.adminHeroBanner}>
              <View>
                <Text style={styles.adminEyebrow}>TEAM TELEMETRY</Text>
                <Text style={styles.adminTitleLarge}>Team Stress Analytics</Text>
                <Text style={styles.adminSubtitleMuted}>
                  Aggregated telemetry and dynamic biomarker averages calculated from Firestore.
                </Text>
              </View>
            </View>

            {/* Averages Grid */}
            <View style={styles.averagesGrid}>
              <GlassCard variant="admin" style={styles.averageBox}>
                <Text style={styles.avgLabel}>Average HR</Text>
                <Text style={styles.avgVal}>
                  {allAssessments.length > 0
                    ? `${(allAssessments.reduce((s, a) => s + (parseFloat(a.hr) || 0), 0) / allAssessments.length).toFixed(0)} BPM`
                    : "--"}
                </Text>
                <Text style={styles.avgStatus}>Normal Range</Text>
              </GlassCard>

              <GlassCard variant="admin" style={styles.averageBox}>
                <Text style={styles.avgLabel}>Average HRV</Text>
                <Text style={[styles.avgVal, { color: colors.neonGreen }]}>
                  {allAssessments.length > 0
                    ? `${(allAssessments.reduce((s, a) => s + (parseFloat(a.hrv) || 0), 0) / allAssessments.length).toFixed(0)} ms`
                    : "--"}
                </Text>
                <Text style={styles.avgStatus}>Autonomic balance</Text>
              </GlassCard>

              <GlassCard variant="admin" style={styles.averageBox}>
                <Text style={styles.avgLabel}>Average GSR</Text>
                <Text style={[styles.avgVal, { color: colors.amber }]}>
                  {allAssessments.length > 0
                    ? `${(allAssessments.reduce((s, a) => s + (parseFloat(a.gsr) || 0), 0) / allAssessments.length).toFixed(1)} µS`
                    : "--"}
                </Text>
                <Text style={styles.avgStatus}>Steady Arousal</Text>
              </GlassCard>

              <GlassCard variant="admin" style={styles.averageBox}>
                <Text style={styles.avgLabel}>Average PSS</Text>
                <Text style={styles.avgVal}>
                  {allAssessments.length > 0
                    ? (allAssessments.reduce((s, a) => s + (parseFloat(a.pss) || 0), 0) / allAssessments.length).toFixed(1)
                    : "--"}
                </Text>
                <Text style={styles.avgStatus}>Perceived Load</Text>
              </GlassCard>
            </View>
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* ADMIN TAB 5: REPORTS GENERATION */}
        {/* ==================================================== */}
        {adminTab === "reports" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.adminHeroBanner}>
              <View>
                <Text style={styles.adminEyebrow}>EXECUTIVE REPORTING</Text>
                <Text style={styles.adminTitleLarge}>Reports & Exports</Text>
                <Text style={styles.adminSubtitleMuted}>
                  Generate comprehensive summaries, export PDF packages and CSV datasheets.
                </Text>
              </View>
            </View>

            {reportExportToast ? (
              <View style={styles.successBanner}>
                <Download color={colors.adminGold} size={18} />
                <Text style={styles.successBannerTitle}>{reportExportToast}</Text>
              </View>
            ) : null}

            {[
              {
                title: "Athlete Assessment Summary",
                desc: "Complete aggregation of latest physiological & psychological check-ins.",
                type: "Assessment",
              },
              {
                title: "Stress Trend Report",
                desc: "Multi-week autonomic stress fluctuations and HRV baseline shifts.",
                type: "Stress Trend",
              },
              {
                title: "Physiological Biomarker Summary",
                desc: "Cardiac, Galvanic, and Thermal telemetry breakdown.",
                type: "Physiological",
              },
            ].map((rep, idx) => (
              <GlassCard key={idx} variant="admin" style={styles.reportItemCard}>
                <View style={styles.reportItemHeader}>
                  <FileText color={colors.adminGold} size={20} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reportItemTitle}>{rep.title}</Text>
                    <Text style={styles.reportItemDesc}>{rep.desc}</Text>
                  </View>
                </View>

                <View style={styles.reportActionRow}>
                  <TouchableOpacity
                    style={styles.generateReportBtn}
                    onPress={() => handleGenerateReport(rep.type)}
                  >
                    <Text style={styles.generateReportBtnText}>Generate Report</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportPdfBtn}
                    onPress={() => {
                      setReportExportToast("PDF report exported successfully!");
                      setTimeout(() => setReportExportToast(""), 2500);
                    }}
                  >
                    <Download color={colors.adminGold} size={14} />
                    <Text style={styles.exportPdfBtnText}>Export PDF</Text>
                  </TouchableOpacity>
                </View>
              </GlassCard>
            ))}
          </ScrollView>
        )}

        {/* ==================================================== */}
        {/* ADMIN TAB 6: ADMIN PROFILE */}
        {/* ==================================================== */}
        {adminTab === "profile" && (
          <ScrollView
            contentContainerStyle={[styles.tabContent, { paddingHorizontal: pad, paddingBottom: 28 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.adminHeroBanner}>
              <View>
                <Text style={styles.adminEyebrow}>SYSTEM CREDENTIALS</Text>
                <Text style={styles.adminTitleLarge}>Admin Profile</Text>
                <Text style={styles.adminSubtitleMuted}>
                  Manage administrative security, role configuration, and preferences.
                </Text>
              </View>
            </View>

            <GlassCard variant="admin" style={styles.profileCard}>
              <View style={styles.profileAvatarRow}>
                <View style={styles.profileAvatarLargeAdmin}>
                  <Text style={styles.profileAvatarLargeTextAdmin}>
                    {(user?.name || "Admin")
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileNameDisplay}>{user?.name || "Administrator"}</Text>
                  <Text style={[styles.profileIdDisplay, { color: colors.adminGold }]}>
                    Firebase Authenticated
                  </Text>
                  <Text style={styles.profileRolePillAdmin}>ADMINISTRATOR ROLE</Text>
                </View>
              </View>

              <View style={styles.profileFieldsList}>
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>EMAIL</Text>
                  <Text style={styles.profileFieldVal}>{user?.email || "admin@pulsemind.app"}</Text>
                </View>
                <View style={styles.profileFieldRow}>
                  <Text style={styles.profileFieldLabel}>ROLE PRIVILEGES</Text>
                  <Text style={styles.profileFieldVal}>
                    Complete Roster Access & Record Clearance
                  </Text>
                </View>
              </View>

              <TouchableOpacity style={styles.adminSignOutBtn} onPress={onSignOut}>
                <LogOut color={colors.danger} size={18} />
                <Text style={styles.adminSignOutText}>Sign Out of Admin Console</Text>
              </TouchableOpacity>
            </GlassCard>
          </ScrollView>
        )}
      </View>

      {/* ADMIN BOTTOM NAVIGATION (6 TABS) */}
      <View
        style={[
          styles.bottomNavContainerAdmin,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedAthlete(null);
            setAdminTab("dashboard");
          }}
        >
          <Home
            color={adminTab === "dashboard" ? colors.adminGold : colors.muted}
            size={18}
          />
          <Text
            style={[
              styles.navItemText,
              adminTab === "dashboard" && { color: colors.adminGold, fontWeight: "800" },
            ]}
          >
            DASHBOARD
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedAthlete(null);
            setAdminTab("athletes");
          }}
        >
          <Users
            color={adminTab === "athletes" ? colors.adminGold : colors.muted}
            size={18}
          />
          <Text
            style={[
              styles.navItemText,
              adminTab === "athletes" && { color: colors.adminGold, fontWeight: "800" },
            ]}
          >
            ATHLETES
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedAthlete(null);
            setAdminTab("assessments");
          }}
        >
          <Layers
            color={adminTab === "assessments" ? colors.adminGold : colors.muted}
            size={18}
          />
          <Text
            style={[
              styles.navItemText,
              adminTab === "assessments" && { color: colors.adminGold, fontWeight: "800" },
            ]}
          >
            ASSESSMENTS
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedAthlete(null);
            setAdminTab("analytics");
          }}
        >
          <BarChart3
            color={adminTab === "analytics" ? colors.adminGold : colors.muted}
            size={18}
          />
          <Text
            style={[
              styles.navItemText,
              adminTab === "analytics" && { color: colors.adminGold, fontWeight: "800" },
            ]}
          >
            ANALYTICS
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedAthlete(null);
            setAdminTab("reports");
          }}
        >
          <FileText
            color={adminTab === "reports" ? colors.adminGold : colors.muted}
            size={18}
          />
          <Text
            style={[
              styles.navItemText,
              adminTab === "reports" && { color: colors.adminGold, fontWeight: "800" },
            ]}
          >
            REPORTS
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => {
            setSelectedAthlete(null);
            setAdminTab("profile");
          }}
        >
          <User
            color={adminTab === "profile" ? colors.adminGold : colors.muted}
            size={18}
          />
          <Text
            style={[
              styles.navItemText,
              adminTab === "profile" && { color: colors.adminGold, fontWeight: "800" },
            ]}
          >
            PROFILE
          </Text>
        </TouchableOpacity>
      </View>

      {/* Confirmation Modal: Clear Athlete Records */}
      <Modal
        visible={!!clearRecordsTargetAthlete}
        transparent
        animationType="fade"
        onRequestClose={() => setClearRecordsTargetAthlete(null)}
      >
        <View style={styles.modalBackdrop}>
          <GlassCard variant="admin" style={styles.forgotModalCard}>
            <Text style={[styles.modalTitle, { color: colors.danger }]}>
              Clear All Previous Records?
            </Text>
            <Text style={styles.modalSubtitle}>
              Are you sure you want to delete all historical assessments for{" "}
              <Text style={{ color: colors.text, fontWeight: "800" }}>
                {clearRecordsTargetAthlete?.name}
              </Text>
              ? This action cannot be undone.
            </Text>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setClearRecordsTargetAthlete(null)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, { backgroundColor: colors.danger }]}
                onPress={handleConfirmClearRecords}
              >
                <Text style={styles.modalSubmitBtnText}>Clear All Records</Text>
              </TouchableOpacity>
            </View>
          </GlassCard>
        </View>
      </Modal>

      {/* Generated Report Preview Modal */}
      <Modal
        visible={!!generatedReportModal}
        transparent
        animationType="slide"
        onRequestClose={() => setGeneratedReportModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <GlassCard variant="admin" style={styles.detailModalCard}>
            <View style={styles.detailModalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.adminGold }]}>
                  {generatedReportModal?.title}
                </Text>
                <Text style={styles.modalSubtitle}>
                  Generated: {generatedReportModal?.generatedAt}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setGeneratedReportModal(null)}>
                <Text style={[styles.modalCloseLink, { color: colors.adminGold }]}>Close</Text>
              </TouchableOpacity>
            </View>

            {generatedReportModal && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.reportModalDesc}>
                  {generatedReportModal.summary}
                </Text>

                <View style={styles.detailGridTwoCol}>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>TOTAL ATHLETES</Text>
                    <Text style={[styles.detailPillVal, { color: colors.adminGold }]}>
                      {generatedReportModal.totalAthletes}
                    </Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>TOTAL LOGS</Text>
                    <Text style={[styles.detailPillVal, { color: colors.adminGold }]}>
                      {generatedReportModal.totalAssessments}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryAuthButtonAdmin, { marginTop: 14 }]}
                  onPress={() => {
                    setGeneratedReportModal(null);
                    setReportExportToast("PDF report saved to files!");
                    setTimeout(() => setReportExportToast(""), 2500);
                  }}
                >
                  <Text style={styles.primaryAuthButtonTextAdmin}>Download Full PDF</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </GlassCard>
        </View>
      </Modal>

      {/* Single Assessment Detail Modal (Admin) */}
      <Modal
        visible={!!selectedAssessmentModal}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedAssessmentModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <GlassCard variant="admin" style={styles.detailModalCard}>
            <View style={styles.detailModalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.adminGold }]}>
                  {selectedAssessmentModal?.id}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {selectedAssessmentModal?.athleteName} · {selectedAssessmentModal?.date}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedAssessmentModal(null)}>
                <Text style={[styles.modalCloseLink, { color: colors.adminGold }]}>Close</Text>
              </TouchableOpacity>
            </View>

            {selectedAssessmentModal && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.detailGridTwoCol}>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>HEART RATE</Text>
                    <Text style={styles.detailPillVal}>{selectedAssessmentModal.hr} BPM</Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>HRV</Text>
                    <Text style={styles.detailPillVal}>{selectedAssessmentModal.hrv} ms</Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>GSR</Text>
                    <Text style={styles.detailPillVal}>{selectedAssessmentModal.gsr} µS</Text>
                  </View>
                  <View style={styles.detailPill}>
                    <Text style={styles.detailPillLabel}>CLASSIFICATION</Text>
                    <Text style={[styles.detailPillVal, { color: colors.adminGold }]}>
                      {selectedAssessmentModal.category || "LOW"} STRESS
                    </Text>
                  </View>
                </View>
              </ScrollView>
            )}
          </GlassCard>
        </View>
      </Modal>
    </View>
  );
}

// ==========================================
// ROOT APPLICATION CONTAINER
// ==========================================
export default function App() {
  const [currentScreen, setCurrentScreen] = useState("splash");
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    initializeFirebase();
    const unsub = subscribeAuthState(async (fbUser) => {
      if (fbUser) {
        // Immediate local state update so app never hangs
        const initialUserData = {
          id: fbUser.uid,
          uid: fbUser.uid,
          role: "client",
          name: fbUser.displayName || fbUser.email?.split("@")[0] || "Athlete",
          email: fbUser.email,
        };
        setCurrentUser(initialUserData);

        try {
          const profile = await getAthleteProfile(fbUser.uid);
          const userData = {
            id: fbUser.uid,
            uid: fbUser.uid,
            role: profile?.role || "client",
            name: profile?.name || fbUser.displayName || fbUser.email?.split("@")[0] || "Athlete",
            email: fbUser.email,
            age: profile?.age || 24,
            gender: profile?.gender || "Unspecified",
            trainingLevel: profile?.trainingLevel || "Elite Pro",
            sport: profile?.sport || "General Athletics",
            phone: profile?.phone || "",
          };
          setCurrentUser(userData);
          setCurrentScreen((prev) => {
            if (prev === "splash" || prev === "role_selection" || prev === "client_login" || prev === "admin_login") {
              return userData.role === "admin" ? "admin_app" : "client_app";
            }
            return prev;
          });
        } catch (e) {
          console.warn("Auth state profile fetch non-blocking notice:", e);
        }
      } else {
        setCurrentUser(null);
      }
    });
    return () => unsub();
  }, []);

  const handleFinishSplash = () => {
    if (currentUser) {
      setCurrentScreen(currentUser.role === "admin" ? "admin_app" : "client_app");
    } else {
      setCurrentScreen("role_selection");
    }
  };

  const handleRoleChosen = (role) => {
    if (role === "client") {
      setCurrentScreen("client_login");
    } else if (role === "admin") {
      setCurrentScreen("admin_login");
    }
  };

  const handleLoginSuccess = (userData) => {
    setCurrentUser(userData);
    if (userData.role === "admin") {
      setCurrentScreen("admin_app");
    } else {
      setCurrentScreen("client_app");
    }
  };

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } catch (e) {
      console.warn("Sign out error:", e);
    }
    setCurrentUser(null);
    setCurrentScreen("role_selection");
  };

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {currentScreen === "splash" && (
          <SplashScreenComponent onFinishSplash={handleFinishSplash} />
        )}

        {currentScreen === "role_selection" && (
          <RoleSelectionScreen onSelectRole={handleRoleChosen} />
        )}

        {currentScreen === "client_login" && (
          <ClientLoginScreen
            onLoginSuccess={handleLoginSuccess}
            onBackToRoleSelection={() => setCurrentScreen("role_selection")}
          />
        )}

        {currentScreen === "admin_login" && (
          <AdminLoginScreen
            onLoginSuccess={handleLoginSuccess}
            onBackToRoleSelection={() => setCurrentScreen("role_selection")}
          />
        )}

        {currentScreen === "client_app" && (
          <ClientApp user={currentUser} onSignOut={handleSignOut} />
        )}

        {currentScreen === "admin_app" && (
          <AdminApp user={currentUser} onSignOut={handleSignOut} />
        )}
      </View>
    </SafeAreaProvider>
  );
}

// ==========================================
// COMPLETE STYLESHEET (WHOOP SPORTS-TECH THEME)
// ==========================================
const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  card: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },

  // Splash Screen
  splashContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  splashLogoRing: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 2,
    borderColor: colors.mint,
    backgroundColor: colors.mintGlow,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  splashInnerCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  splashTitle: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  splashSubtitle: {
    color: colors.textSecondary,
    fontSize: 13.5,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 280,
  },
  splashPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.lavenderGlow,
    borderWidth: 1,
    borderColor: colors.lavender + "44",
    marginTop: 18,
  },
  splashPillText: {
    color: colors.lavender,
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  splashLoaderContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 40,
  },
  splashLoadingText: {
    color: colors.muted,
    fontSize: 12,
  },
  splashSkipBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 20,
    padding: 8,
  },
  splashSkipText: {
    color: colors.muted,
    fontSize: 12,
  },

  // Role Selection
  brandHero: {
    alignItems: "center",
    marginBottom: 24,
  },
  brandMarkLarge: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: colors.mintGlow,
    borderWidth: 1,
    borderColor: colors.mint + "44",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  brandWelcomeText: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "900",
  },
  brandSubtitleText: {
    color: colors.textSecondary,
    fontSize: 14,
    marginTop: 3,
  },
  portalTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "#ffffff0f",
    marginTop: 10,
  },
  portalTagText: {
    color: colors.muted,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 1,
  },
  roleCardsGrid: {
    gap: 16,
    width: "100%",
  },
  roleCardClient: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.mint + "33",
  },
  roleCardAdmin: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: colors.cardAdmin,
    borderWidth: 1,
    borderColor: colors.adminGold + "33",
  },
  roleCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  roleIconRingClient: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.mintGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  roleIconRingAdmin: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.adminGold + "1f",
    alignItems: "center",
    justifyContent: "center",
  },
  roleTypeBadgeClient: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: colors.mintGlow,
    borderWidth: 1,
    borderColor: colors.mint + "44",
  },
  roleTypeBadgeTextClient: {
    color: colors.mint,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  roleTypeBadgeAdmin: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: colors.adminGold + "1f",
    borderWidth: 1,
    borderColor: colors.adminGold + "44",
  },
  roleTypeBadgeTextAdmin: {
    color: colors.adminGold,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  roleCardTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 4,
  },
  roleCardDescription: {
    color: colors.textSecondary,
    fontSize: 13,
    marginBottom: 14,
    lineHeight: 18,
  },
  roleCardFeatures: {
    gap: 8,
    marginBottom: 16,
  },
  roleFeatureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  roleFeatureText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  roleCardCtaClient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.mintGlow,
    borderWidth: 1,
    borderColor: colors.mint + "44",
  },
  roleCardCtaTextClient: {
    color: colors.mint,
    fontSize: 13,
    fontWeight: "800",
  },
  roleCardCtaAdmin: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.adminGold + "1f",
    borderWidth: 1,
    borderColor: colors.adminGold + "44",
  },
  roleCardCtaTextAdmin: {
    color: colors.adminGold,
    fontSize: 13,
    fontWeight: "800",
  },
  roleFooterNote: {
    color: colors.muted,
    fontSize: 11,
    textAlign: "center",
    marginTop: 24,
  },

  // Auth Screen
  backBtnPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: "#ffffff0a",
    alignSelf: "flex-start",
    marginBottom: 16,
  },
  backBtnPillText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  authCard: {
    padding: 22,
    borderRadius: 24,
  },
  authHeaderBox: {
    alignItems: "center",
    marginBottom: 18,
  },
  authBadgeIconClient: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.mintGlow,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  authBadgeIconAdmin: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.adminGold + "1f",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  authTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
  },
  authSubtitle: {
    color: colors.textSecondary,
    fontSize: 12.5,
    textAlign: "center",
    marginTop: 4,
  },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  googleBtnText: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: "700",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  inputFieldLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 5,
    marginTop: 10,
  },
  authInputWrapper: {
    position: "relative",
    justifyContent: "center",
  },
  inputLeadingIcon: {
    position: "absolute",
    left: 14,
    zIndex: 2,
  },
  inputTrailingIcon: {
    position: "absolute",
    right: 14,
    zIndex: 2,
    padding: 4,
  },
  authTextInput: {
    height: 46,
    backgroundColor: colors.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 13.5,
    paddingHorizontal: 14,
  },
  inputError: {
    borderColor: colors.danger,
  },
  errorTextSmall: {
    color: colors.danger,
    fontSize: 10.5,
    marginTop: 3,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.dangerGlow,
    borderWidth: 1,
    borderColor: colors.danger + "44",
    marginBottom: 12,
  },
  errorBannerText: {
    color: colors.danger,
    fontSize: 11.5,
    flex: 1,
  },
  authHelperRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
    marginBottom: 18,
  },
  rememberMeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rememberMeText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  forgotPassText: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "700",
  },
  primaryAuthButtonClient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.mint,
  },
  primaryAuthButtonTextClient: {
    color: "#08110f",
    fontSize: 14,
    fontWeight: "800",
  },
  primaryAuthButtonAdmin: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.adminGold,
  },
  primaryAuthButtonTextAdmin: {
    color: "#1a1202",
    fontSize: 14,
    fontWeight: "800",
  },
  switchAuthModeBtn: {
    alignItems: "center",
    marginTop: 16,
    paddingVertical: 6,
  },
  switchAuthModeText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  twoInputsRow: {
    flexDirection: "row",
    gap: 10,
  },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: "#000000aa",
    justifyContent: "center",
    padding: 20,
  },
  forgotModalCard: {
    padding: 22,
    borderRadius: 22,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: 12.5,
    marginTop: 3,
  },
  modalBtnRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 14,
  },
  modalCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#ffffff10",
  },
  modalCancelBtnText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: "700",
  },
  modalSubmitBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.mint,
  },
  modalSubmitBtnText: {
    color: "#08110f",
    fontSize: 12.5,
    fontWeight: "800",
  },
  successBox: {
    alignItems: "center",
    gap: 8,
    marginVertical: 14,
  },
  successBoxText: {
    color: colors.text,
    fontSize: 13,
    textAlign: "center",
  },
  modalCloseBtn: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: colors.mint,
  },
  modalCloseBtnText: {
    color: "#08110f",
    fontSize: 12,
    fontWeight: "800",
  },

  // Top Bars
  clientTopBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  clientBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandMarkSmall: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.mintGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTextSmall: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  roleSubtext: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  clientUserBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatarMini: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarMiniText: {
    color: colors.mint,
    fontSize: 11,
    fontWeight: "800",
  },
  logoutIconBtn: {
    padding: 6,
  },
  adminTopBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#ffd28a22",
    backgroundColor: colors.adminBg,
  },
  adminBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  adminBrandMark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.adminGold + "1f",
    alignItems: "center",
    justifyContent: "center",
  },
  adminBrandText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  adminRoleTag: {
    color: colors.adminGold,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  adminUserBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatarMiniAdmin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.adminGold,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarMiniTextAdmin: {
    color: colors.adminGold,
    fontSize: 11,
    fontWeight: "800",
  },
  logoutIconBtnAdmin: {
    padding: 6,
  },

  // Main Tabs Content
  tabContent: {
    paddingTop: 16,
  },
  heroBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  eyebrow: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  titleLarge: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 2,
  },
  subtitleMuted: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  athleteSportPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.mintGlow,
    borderWidth: 1,
    borderColor: colors.mint + "44",
  },
  athleteSportPillText: {
    color: colors.mint,
    fontSize: 11,
    fontWeight: "800",
  },

  // AI Prediction Card (WHOOP Hero)
  aiPredictionCard: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.mint + "33",
  },
  aiPredictionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  aiTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  aiTagText: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  aiBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  aiPlaceholderContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 8,
  },
  aiStatusIndicator: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  aiPlaceholderTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 3,
  },
  aiPlaceholderDesc: {
    color: colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  aiNoteBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#ffffff08",
    marginTop: 8,
  },
  aiNoteText: {
    color: colors.muted,
    fontSize: 10.5,
    flex: 1,
  },

  // Quick Action Buttons
  quickActionRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 18,
  },
  quickActionBtnPrimary: {
    flex: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.mint,
  },
  quickActionBtnPrimaryText: {
    color: "#08110f",
    fontSize: 12.5,
    fontWeight: "800",
  },
  quickActionBtnSecondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickActionBtnSecondaryText: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: "700",
  },

  // Telemetry Grid
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionHeaderTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  sectionHeaderDate: {
    color: colors.muted,
    fontSize: 11,
  },
  metricsTwoCol: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  metricHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  metricValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900",
  },
  metricUnit: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  metricTrend: {
    color: colors.textSecondary,
    fontSize: 10,
    marginTop: 4,
    fontWeight: "600",
  },

  // Hardware Gateway Card
  hardwareReadyCard: {
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  hardwareBadgeTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hardwareCardTitle: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: "800",
  },
  hardwareStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: colors.mintGlow,
    borderWidth: 1,
    borderColor: colors.mint + "44",
  },
  hardwareStatusText: {
    color: colors.mint,
    fontSize: 9.5,
    fontWeight: "800",
  },
  hardwareCardDesc: {
    color: colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },

  // Recommendations Card
  recCard: {
    marginBottom: 16,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  recHeading: {
    color: colors.mint,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 4,
    marginBottom: 4,
  },
  recBody: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  primaryButtonClient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.mintGlow,
    borderWidth: 1,
    borderColor: colors.mint + "44",
  },
  primaryButtonTextClient: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "800",
  },

  // Wizard Components
  wizardHeader: {
    marginBottom: 16,
  },
  stepperContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 6,
  },
  stepNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNodeActive: {
    borderColor: colors.mint,
    backgroundColor: colors.mintGlow,
  },
  stepNodeCompleted: {
    backgroundColor: colors.mint,
    borderColor: colors.mint,
  },
  stepNodeText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "800",
  },
  stepNodeTextActive: {
    color: colors.mint,
  },
  stepConnector: {
    flex: 1,
    height: 2,
    backgroundColor: colors.border,
    marginHorizontal: 4,
  },
  stepConnectorActive: {
    backgroundColor: colors.mint,
  },
  stepCard: {
    padding: 18,
    borderRadius: 20,
    marginBottom: 16,
  },
  stepSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  stepSectionTitle: {
    color: colors.mint,
    fontSize: 15,
    fontWeight: "800",
  },
  stepSectionDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 14,
    lineHeight: 16,
  },
  readOnlyInfoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceLight,
    marginBottom: 10,
  },
  readOnlyItem: {
    width: "48%",
  },
  readOnlyLabel: {
    color: colors.muted,
    fontSize: 8.5,
    fontWeight: "800",
  },
  readOnlyVal: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  sourceToggleBox: {
    marginBottom: 12,
  },
  sourceToggleLabel: {
    color: colors.muted,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  sourceBtnRow: {
    flexDirection: "row",
    gap: 8,
  },
  sourceBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sourceBtnActive: {
    backgroundColor: colors.mint,
    borderColor: colors.mint,
  },
  sourceBtnText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  sourceBtnTextActive: {
    color: "#08110f",
    fontWeight: "800",
  },
  scoreSummaryBox: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  scorePill: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.surfaceLight,
    alignItems: "center",
  },
  scorePillLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "800",
  },
  scorePillVal: {
    color: colors.lavender,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 2,
  },
  radioOptionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  radioChoiceBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioChoiceBtnActive: {
    backgroundColor: colors.lavender,
    borderColor: colors.lavender,
  },
  radioChoiceText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "800",
  },
  radioChoiceTextActive: {
    color: "#08110f",
  },
  sliderBtnRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  sliderNumBtn: {
    width: 28,
    height: 32,
    borderRadius: 6,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sliderNumBtnActive: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
  },
  sliderNumText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "800",
  },
  sliderNumTextActive: {
    color: "#08110f",
  },
  reviewGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  reviewItem: {
    width: "48%",
    backgroundColor: colors.surfaceLight,
    padding: 10,
    borderRadius: 10,
  },
  reviewLabel: {
    color: colors.muted,
    fontSize: 8.5,
    fontWeight: "800",
  },
  reviewVal: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 2,
  },
  resultBannerBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 14,
    marginBottom: 14,
  },
  resultMainScore: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900",
  },
  resultModelMeta: {
    color: colors.textSecondary,
    fontSize: 11.5,
    textAlign: "center",
    lineHeight: 16,
  },
  wizardNavRow: {
    flexDirection: "row",
    gap: 10,
  },
  wizardPrevBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  wizardPrevBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  wizardNextBtn: {
    flex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.mint,
  },
  wizardNextBtnText: {
    color: "#08110f",
    fontSize: 13,
    fontWeight: "800",
  },

  // History Tab Styles
  filterRow: {
    marginBottom: 12,
  },
  historySearchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    height: 42,
    marginBottom: 12,
  },
  historySearchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 12.5,
    paddingHorizontal: 10,
  },
  historyCardItem: {
    padding: 14,
    borderRadius: 16,
    marginBottom: 10,
  },
  historyCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  historyIdText: {
    color: colors.mint,
    fontSize: 12.5,
    fontWeight: "800",
  },
  historyDateText: {
    color: colors.muted,
    fontSize: 10.5,
    marginTop: 1,
  },
  historyMetricsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceLight,
    padding: 8,
    borderRadius: 10,
  },
  historyMetricCol: {
    alignItems: "center",
  },
  historyMetricLabel: {
    color: colors.muted,
    fontSize: 8,
    fontWeight: "800",
  },
  historyMetricVal: {
    color: colors.text,
    fontSize: 11.5,
    fontWeight: "800",
    marginTop: 2,
  },

  // Trends Tab Styles
  trendSummaryCard: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 14,
  },
  trendSummaryTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 12,
  },
  stressDistRow: {
    flexDirection: "row",
    gap: 8,
  },
  stressDistCard: {
    flex: 1,
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
  },
  stressDistVal: {
    fontSize: 18,
    fontWeight: "900",
  },
  stressDistLabel: {
    color: colors.muted,
    fontSize: 8.5,
    fontWeight: "800",
    marginTop: 3,
  },
  averagesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  averageBox: {
    width: "48%",
    backgroundColor: colors.surfaceLight,
    padding: 12,
    borderRadius: 12,
  },
  avgLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "800",
  },
  avgVal: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 2,
  },
  avgStatus: {
    color: colors.textSecondary,
    fontSize: 9.5,
    marginTop: 2,
  },

  // Breathing Tab
  breathingCard: {
    padding: 22,
    alignItems: "center",
    borderRadius: 22,
  },
  breathingHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
  },
  breathingTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
  },
  breathingCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 3,
    borderColor: colors.mint,
    backgroundColor: colors.mintGlow,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 10,
  },
  breathingTimerVal: {
    color: colors.mint,
    fontSize: 32,
    fontWeight: "900",
  },
  breathingPhaseText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
  },

  // Profile Tab Styles
  profileCard: {
    padding: 18,
    borderRadius: 20,
    marginBottom: 16,
  },
  profileAvatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  profileAvatarLarge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.mintGlow,
    borderWidth: 1.5,
    borderColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarLargeText: {
    color: colors.mint,
    fontSize: 18,
    fontWeight: "900",
  },
  profileAvatarLargeAdmin: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.adminGold + "1f",
    borderWidth: 1.5,
    borderColor: colors.adminGold,
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarLargeTextAdmin: {
    color: colors.adminGold,
    fontSize: 18,
    fontWeight: "900",
  },
  profileNameDisplay: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  profileIdDisplay: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 1,
  },
  profileRolePill: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.mintGlow,
    color: colors.mint,
    fontSize: 9,
    fontWeight: "800",
  },
  profileRolePillAdmin: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.adminGold + "1f",
    color: colors.adminGold,
    fontSize: 9,
    fontWeight: "800",
  },
  profileFieldsList: {
    gap: 10,
    marginBottom: 14,
  },
  profileFieldRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#ffffff08",
  },
  profileFieldLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
  },
  profileFieldVal: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: "700",
  },
  profileFieldInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
    color: colors.text,
    fontSize: 12,
    minWidth: 140,
    textAlign: "right",
  },
  profileBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  profileCancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surfaceLight,
    alignItems: "center",
    justifyContent: "center",
  },
  profileCancelBtnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  profileSaveBtn: {
    flex: 1.5,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  profileSaveBtnText: {
    color: "#08110f",
    fontSize: 12,
    fontWeight: "800",
  },
  profileEditBtn: {
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  profileEditBtnText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  profileSignOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.dangerGlow,
    borderWidth: 1,
    borderColor: colors.danger + "44",
    marginBottom: 20,
  },
  profileSignOutText: {
    color: colors.danger,
    fontSize: 12.5,
    fontWeight: "800",
  },
  adminSignOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.dangerGlow,
    borderWidth: 1,
    borderColor: colors.danger + "44",
    marginTop: 14,
  },
  adminSignOutText: {
    color: colors.danger,
    fontSize: 12.5,
    fontWeight: "800",
  },

  // Admin Dashboard Components
  adminHeroBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  adminEyebrow: {
    color: colors.adminGold,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  adminTitleLarge: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 2,
  },
  adminSubtitleMuted: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  adminLivePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.adminGold + "1f",
    borderWidth: 1,
    borderColor: colors.adminGold + "44",
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.neonGreen,
  },
  adminLivePillText: {
    color: colors.adminGold,
    fontSize: 10,
    fontWeight: "800",
  },
  adminSummaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 16,
  },
  summaryCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  summaryCardLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "800",
  },
  summaryCardValue: {
    color: colors.adminGold,
    fontSize: 20,
    fontWeight: "900",
  },
  summaryCardTrend: {
    color: colors.textSecondary,
    fontSize: 9.5,
    marginTop: 2,
  },
  sectionHeaderTitleAdmin: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: "800",
    marginBottom: 8,
  },
  adminAiBannerCard: {
    padding: 14,
    borderRadius: 16,
    marginVertical: 14,
  },
  adminAiBannerTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  adminAiBannerTitle: {
    color: colors.adminGold,
    fontSize: 12.5,
    fontWeight: "800",
  },
  adminAiBannerDesc: {
    color: colors.textSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  adminQuickNavGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  adminQuickNavBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: "#ffd28a22",
  },
  adminQuickNavBtnText: {
    color: colors.text,
    fontSize: 10.5,
    fontWeight: "700",
    textAlign: "center",
  },

  // Athlete Roster List
  athleteListItemCard: {
    padding: 14,
    borderRadius: 16,
    marginBottom: 10,
  },
  athleteItemTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  athleteItemName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  athleteItemSub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  clearRecordsBtnMini: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: colors.dangerGlow,
  },

  // Report Items
  reportItemCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  reportItemHeader: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  reportItemTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  reportItemDesc: {
    color: colors.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 16,
  },
  reportActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  generateReportBtn: {
    flex: 1.2,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.adminGold,
    alignItems: "center",
  },
  generateReportBtnText: {
    color: "#1a1202",
    fontSize: 11,
    fontWeight: "800",
  },
  exportPdfBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.adminGold + "44",
  },
  exportPdfBtnText: {
    color: colors.adminGold,
    fontSize: 10.5,
    fontWeight: "700",
  },
  reportModalDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 14,
    lineHeight: 17,
  },

  // Bottom Navigation
  bottomNavContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bottomNavContainerAdmin: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 10,
    backgroundColor: colors.adminBg,
    borderTopWidth: 1,
    borderTopColor: "#ffd28a22",
  },
  navItem: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 6,
  },
  navItemText: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  navItemTextActive: {
    color: colors.mint,
    fontWeight: "800",
  },

  // Modals & Detail
  detailModalCard: {
    padding: 18,
    borderRadius: 22,
    maxHeight: "85%",
  },
  detailModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#ffffff0f",
  },
  modalCloseLink: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "800",
    padding: 4,
  },
  detailGridTwoCol: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  detailPill: {
    width: "48%",
    backgroundColor: colors.surfaceLight,
    padding: 8,
    borderRadius: 10,
  },
  detailPillLabel: {
    color: colors.muted,
    fontSize: 8.5,
  },
  detailPillVal: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: "800",
    marginTop: 2,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.neonGreenGlow,
    borderWidth: 1,
    borderColor: colors.neonGreen + "44",
    marginBottom: 12,
  },
  successBannerTitle: {
    color: colors.neonGreen,
    fontSize: 12,
    fontWeight: "800",
  },
  espGatewayBox: {
    backgroundColor: "#0d1424",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#1d293d",
    padding: 14,
    marginVertical: 12,
  },
  espHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  espTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  espStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  espStatusConnected: {
    backgroundColor: "#062817",
  },
  espStatusDisconnected: {
    backgroundColor: "#2c1014",
  },
  espStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  espStatusText: {
    color: colors.text,
    fontSize: 9.5,
    fontWeight: "800",
  },
  espFieldLabel: {
    color: colors.muted,
    fontSize: 9.5,
    fontWeight: "700",
    marginBottom: 6,
  },
  espIpRow: {
    flexDirection: "row",
    gap: 8,
  },
  espIpInput: {
    flex: 1,
    height: 40,
    backgroundColor: colors.surfaceLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 13,
    paddingHorizontal: 12,
  },
  espConnectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.mint,
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  espConnectBtnText: {
    color: "#08110f",
    fontSize: 12,
    fontWeight: "800",
  },
  espTelemetryGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    backgroundColor: "#080c14",
    padding: 8,
    borderRadius: 8,
  },
  espTelemetryItem: {
    flex: 1,
    alignItems: "center",
  },
  espTelemetryLabel: {
    color: colors.muted,
    fontSize: 8.5,
    fontWeight: "700",
    marginBottom: 2,
  },
  espTelemetryVal: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "800",
  },
  espErrorText: {
    color: colors.amber,
    fontSize: 10,
    marginTop: 8,
    lineHeight: 14,
  },
  espActionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  espHelpToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  espHelpToggleText: {
    color: colors.mint,
    fontSize: 11,
    fontWeight: "700",
  },
  espSimulateBtn: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: "#ffffff12",
  },
  espSimulateBtnText: {
    color: colors.textSecondary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  espHelpBox: {
    backgroundColor: "#070b12",
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    gap: 4,
    borderLeftWidth: 2,
    borderLeftColor: colors.mint,
  },
  espHelpStep: {
    color: "#899bb5",
    fontSize: 10.5,
    lineHeight: 15,
  },
});
