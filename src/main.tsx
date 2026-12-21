import React from "react";
import ReactDOM from "react-dom/client";
import Entry from "./Entry";
import GlobalErrorBoundary from "./components/GlobalErrorBoundary";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <GlobalErrorBoundary>
      <Entry />
    </GlobalErrorBoundary>
  </React.StrictMode>
);
