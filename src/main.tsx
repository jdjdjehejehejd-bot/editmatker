import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import LunaStudio from "./LunaStudio";
import "./styles.css";
import "./luna.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LunaStudio />
  </StrictMode>
);
