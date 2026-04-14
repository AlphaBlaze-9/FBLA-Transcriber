import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import FBLATranscriber from "../fbla-transcriber.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <FBLATranscriber />
  </StrictMode>
);
