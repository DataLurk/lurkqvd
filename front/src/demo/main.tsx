// Modo demonstração: o app inteiro com dados fictícios e uma API simulada no navegador.
// Abre com `npm run dev` em http://localhost:5173/demo.html (não entra no build de produção).
// Serve para conhecer a ferramenta sem instalar nada e para tirar as telas do README (docs/img).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/sora/latin-400.css";
import "@fontsource/sora/latin-600.css";
import "@fontsource/sora/latin-700.css";
import "../index.css";
import App from "../App.tsx";
import { salvarToken } from "../sessao";
import { instalarApiDemo } from "./api";

instalarApiDemo();
// a sessão da Ana: o token é fictício, quem responde é a API simulada
salvarToken("lqs_demonstracao", new Date(Date.now() + 7 * 86_400_000).toISOString());
// no quadro, o Fluxo de caixa já vem com o gráfico aberto (os outros na fita), para mostrar os dois jeitos
try {
  if (localStorage.getItem("lurkqvd.quadro.graficos") === null) localStorage.setItem("lurkqvd.quadro.graficos", "[2]");
} catch {
  /* sem localStorage: tudo recolhido */
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
