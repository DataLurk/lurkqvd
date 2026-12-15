// Gera as telas do README (docs/img/*.png) a partir do modo demonstração (demo.html).
//
//   cd front && npm run telas
//
// Sobe o Vite numa porta livre, abre o Chrome ou o Edge sem janela (headless) e fotografa cada tela
// em 1440 px, como as que já estão no README. O navegador é procurado nos lugares de costume; outro:
// NAVEGADOR=/caminho/do/chrome npm run telas. Só depende do Node 22+ (WebSocket nativo) e do Vite.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";

const RAIZ = path.resolve(import.meta.dirname, "..");
const DESTINO = path.resolve(RAIZ, "..", "docs", "img");

// arquivo, rota do app, tamanho da janela, tema e, se for só um pedaço da tela, o seletor dele
const TELAS = [
  { arquivo: "painel.png", rota: "#/", largura: 1440, altura: 900, tema: "light" },
  { arquivo: "painel-escuro.png", rota: "#/", largura: 1440, altura: 900, tema: "dark" },
  { arquivo: "cargas.png", rota: "#/cargas", largura: 1440, altura: 740, tema: "light" },
  { arquivo: "execucao.png", rota: "#/cargas/2", largura: 1440, altura: 900, tema: "light" },
  { arquivo: "aplicacao.png", rota: "#/aplicacoes/1", largura: 1440, altura: 900, tema: "light" },
  { arquivo: "composicao.png", rota: "#/cargas/1", largura: 1440, altura: 900, tema: "light", recorte: 'section[aria-labelledby="titulo-composicao"]' },
];

function acharNavegador() {
  const candidatos = [
    process.env.NAVEGADOR,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  const achado = candidatos.find((c) => c && existsSync(c));
  if (!achado) throw new Error("Não achei o Chrome nem o Edge. Informe o caminho em NAVEGADOR.");
  return achado;
}

/** Abre o navegador headless e devolve o endereço do DevTools (ws://...). */
function abrirNavegador(executavel, perfil) {
  const proc = spawn(executavel, [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--force-color-profile=srgb",
    "about:blank",
  ]);
  return new Promise((resolve, reject) => {
    let saida = "";
    proc.stderr.on("data", (d) => {
      saida += d;
      const achou = saida.match(/DevTools listening on (ws:\/\/\S+)/);
      if (achou) resolve({ proc, ws: achou[1] });
    });
    proc.on("exit", (c) => reject(new Error(`o navegador fechou (código ${c}):\n${saida}`)));
  });
}

/** Cliente mínimo do protocolo do DevTools: comandos com resposta e espera por eventos. */
function conectar(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pendentes = new Map();
  const ouvintes = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pendentes.has(msg.id)) {
      const { ok, erro } = pendentes.get(msg.id);
      pendentes.delete(msg.id);
      if (msg.error) erro(new Error(msg.error.message));
      else ok(msg.result);
    } else if (msg.method) {
      for (const o of [...ouvintes]) o(msg);
    }
  };
  const enviar = (method, params = {}, sessionId) =>
    new Promise((ok, erro) => {
      pendentes.set(++id, { ok, erro });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const esperar = (method) =>
    new Promise((ok) => {
      const o = (msg) => {
        if (msg.method === method) {
          ouvintes.splice(ouvintes.indexOf(o), 1);
          ok(msg.params);
        }
      };
      ouvintes.push(o);
    });
  return new Promise((ok) => (ws.onopen = () => ok({ enviar, esperar, fechar: () => ws.close() })));
}

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

const servidor = await createServer({ root: RAIZ, server: { port: 0, strictPort: false }, logLevel: "warn" });
await servidor.listen();
const endereco = servidor.resolvedUrls.local[0];
const perfil = mkdtempSync(path.join(tmpdir(), "lurkqvd-telas-"));
const { proc, ws } = await abrirNavegador(acharNavegador(), perfil);

try {
  const cdp = await conectar(ws);
  const { targetId } = await cdp.enviar("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.enviar("Target.attachToTarget", { targetId, flatten: true });
  const pagina = (metodo, params) => cdp.enviar(metodo, params, sessionId);
  await pagina("Page.enable");

  for (const [i, t] of TELAS.entries()) {
    await pagina("Emulation.setDeviceMetricsOverride", { width: t.largura, height: t.altura, deviceScaleFactor: 1, mobile: false });
    await pagina("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: t.tema }] });
    // ?tela=N: cada tela é um documento novo (só trocar o #/... não recarrega a página)
    const carregou = cdp.esperar("Page.loadEventFired");
    await pagina("Page.navigate", { url: `${endereco}demo.html?tela=${i}${t.rota}` });
    await Promise.race([carregou, pausa(20_000).then(() => Promise.reject(new Error(`${t.arquivo}: a página não carregou em 20 s`)))]);
    await pausa(4_000); // dados da API simulada + animações de entrada

    let clip;
    if (t.recorte) {
      const { result } = await pagina("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const el = document.querySelector(${JSON.stringify(t.recorte)});
          el.scrollIntoView({ block: "center" });
          const r = el.getBoundingClientRect();
          return { x: r.left + scrollX - 24, y: r.top + scrollY - 20, width: r.width + 48, height: r.height + 40 };
        })()`,
      });
      await pausa(600);
      clip = { ...result.value, scale: 1 };
    }
    const { data } = await pagina("Page.captureScreenshot", { format: "png", ...(clip ? { clip, captureBeyondViewport: true } : {}) });
    writeFileSync(path.join(DESTINO, t.arquivo), Buffer.from(data, "base64"));
    console.log(`docs/img/${t.arquivo}`);
  }
  cdp.fechar();
} finally {
  const fechou = new Promise((ok) => proc.once("exit", ok));
  proc.kill();
  await Promise.race([fechou, pausa(5_000)]);
  await servidor.close();
  try {
    // no Windows o navegador ainda segura alguns arquivos por um instante
    rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    console.warn(`não consegui apagar o perfil temporário ${perfil}`);
  }
}
