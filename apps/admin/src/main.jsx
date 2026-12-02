import React from "react";
import { createRoot } from "react-dom/client";
import { initializeFirebase } from "@athlete-monitor/firebase";
import { App } from "./App";
import "../../client/src/styles.css";

initializeFirebase();
createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
