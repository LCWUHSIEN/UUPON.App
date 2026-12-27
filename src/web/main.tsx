import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { AppTheme } from "./ui";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppTheme>
      {/* 篩選放在網址：換網址要立刻反映，勾選框才不會先彈回再勾起 */}
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>
    </AppTheme>
  </StrictMode>,
);
