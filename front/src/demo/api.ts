// API simulada do modo demonstração: troca o fetch do navegador para as chamadas à API do LurkQVD
// e responde com o mundo fictício de dados.ts. Nada sai da máquina; ações que executariam algo
// (executar, salvar, excluir) respondem com um aviso. Só mover cargas entre aplicações funciona.

import { API_URL, type ExecucaoRecente, type ExecucoesDia, type StatusSistema } from "../api";
import { ANA, ESPACOS, FONTES, aplicacaoVisao, criarMundo, progressoAgora, rodadaVisao, type Mundo } from "./dados";

type Resposta = { status: number; corpo?: unknown };
type Rota = [metodo: string, padrao: RegExp, (m: Mundo, p: string[], q: URLSearchParams, corpo: unknown) => Resposta];

const ok = (corpo: unknown): Resposta => ({ status: 200, corpo });
const nao = (detalhe: string, status = 404): Resposta => ({ status, corpo: { detail: detalhe } });
const SO_LEITURA = nao("Na demonstração nada é executado nem salvo de verdade.", 409);

function diaLocal(t: string | number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function segTotal(i: string | null, f: string | null): string {
  if (!i) return "0";
  return (((f ? new Date(f).getTime() : Date.now()) - new Date(i).getTime()) / 1000).toFixed(2);
}

const ROTAS: Rota[] = [
  ["GET", /^\/auth\/me$/, () => ok({ ...ANA, ultimo_login: new Date(Date.now() - 2 * 3600_000).toISOString() })],
  ["GET", /^\/health$/, () => ok({ status: "ok", versao: "demonstração" })],
  ["GET", /^\/avisos$/, () => ok({ avisos: [], nao_lidos: 0 })],

  // painel
  ["GET", /^\/resumo$/, (m) => {
    const dia = Date.now() - 24 * 3600_000;
    return ok({
      total_cargas: m.cargas.length,
      cargas_ativas: m.cargas.filter((c) => c.ativo).length,
      com_erro: m.cargas.filter((c) => c.ultimo_status === "erro").length,
      em_andamento: m.execucoes.filter((e) => e.status === "rodando" || e.status === "pendente").length,
      bytes_publicados: m.cargas.reduce((s, c) => s + (c.ultimo_tamanho_bytes ?? 0), 0),
      execucoes_24h: m.execucoes.filter((e) => new Date(e.solicitado_em).getTime() > dia).length,
    });
  }],
  ["GET", /^\/resumo\/diario$/, (m, _p, q) => {
    const dias = Number(q.get("dias") ?? 14);
    const lista: ExecucoesDia[] = [];
    for (let i = dias - 1; i >= 0; i--) {
      const dia = diaLocal(Date.now() - i * 86_400_000);
      const doDia = m.execucoes.filter((e) => diaLocal(e.solicitado_em) === dia);
      lista.push({
        dia,
        sucesso: doDia.filter((e) => e.status === "sucesso").length,
        erro: doDia.filter((e) => e.status === "erro").length,
        em_andamento: doDia.filter((e) => e.status === "rodando").length,
        cargas_com_erro: [...new Set(doDia.filter((e) => e.status === "erro").map((e) => m.cargas.find((c) => c.id === e.carga_id)!.nome))],
      });
    }
    return ok(lista);
  }],
  ["GET", /^\/execucoes$/, (m, _p, q) => {
    const limite = Number(q.get("limite") ?? 12);
    const lista: ExecucaoRecente[] = m.execucoes.slice(0, limite).map((e) => ({
      id: e.id,
      carga_id: e.carga_id,
      carga_nome: m.cargas.find((c) => c.id === e.carga_id)!.nome,
      status: e.status,
      origem: e.origem,
      solicitado_em: e.solicitado_em,
      iniciado_em: e.iniciado_em,
      finalizado_em: e.finalizado_em,
      linhas: e.linhas,
      tamanho_bytes: e.tamanho_bytes,
      seg_total: segTotal(e.iniciado_em, e.finalizado_em),
      erro: e.erro,
      usuario_nome: e.usuario_nome ?? null,
      usuario_email: e.usuario_email ?? null,
    }));
    return ok(lista);
  }],
  ["GET", /^\/sistema\/status$/, (m) => {
    const agora = Date.now();
    const desde = new Date(agora - 9 * 86_400_000).toISOString();
    const status: StatusSistema = {
      workers: [
        { id: "worker-01:4127", host: "worker-01", pid: 4127, iniciado_em: desde, ultimo_sinal: new Date(agora - 4_000).toISOString(), encerrado_em: null, execucao_id: m.rodando.execucaoId, carga_nome: "Itens de pedido", estado: "ativo" },
        { id: "worker-02:3982", host: "worker-02", pid: 3982, iniciado_em: desde, ultimo_sinal: new Date(agora - 7_000).toISOString(), encerrado_em: null, execucao_id: null, carga_nome: null, estado: "ativo" },
      ],
      workers_ativos: 2,
      ultimo_sinal: new Date(agora - 4_000).toISOString(),
      fila: { pendentes: 0, rodando: 1, pendente_desde: null, agendadas: m.cargas.filter((c) => c.agendamento).length },
      agenda: { pausada: false, motivo: null, desde: null, por_nome: null },
      limite_travada_min: 60,
      fuso_padrao: "America/Sao_Paulo",
      qlik: { ok: true, expira_em: new Date(agora + 210 * 86_400_000).toISOString(), verificado_em: new Date(agora - 3 * 60_000).toISOString() },
    };
    return ok(status);
  }],

  // cargas
  ["GET", /^\/cargas$/, (m) => ok(m.cargas.map(({ detalhe: _d, ...c }) => {
    const ultima = m.execucoes.find((e) => e.carga_id === c.id)!;
    return { ...c, ultimo_status: ultima.status, ultima_execucao_id: ultima.id, ultima_finalizacao: ultima.finalizado_em };
  }))],
  ["GET", /^\/cargas\/(\d+)$/, (m, [id]) => {
    const c = m.cargas.find((x) => x.id === Number(id));
    return c ? ok(c.detalhe) : nao("Carga não encontrada.");
  }],
  ["GET", /^\/cargas\/(\d+)\/execucoes$/, (m, [id], q) =>
    ok(m.execucoes.filter((e) => e.carga_id === Number(id)).slice(0, Number(q.get("limite") ?? 20)).map((e) => progressoAgora(m, e)))],
  ["GET", /^\/cargas\/(\d+)\/composicao$/, (m, [id]) => {
    const e = m.execucoes.find((x) => x.carga_id === Number(id) && x.status === "sucesso" && m.composicoes.has(x.id));
    if (!e) return nao("Ainda sem composição: aparece depois da próxima execução.");
    return ok({ execucao_id: e.id, finalizado_em: e.finalizado_em, tamanho_bytes: e.tamanho_bytes, linhas: e.linhas, composicao: m.composicoes.get(e.id) });
  }],
  ["GET", /^\/execucoes\/(\d+)$/, (m, [id]) => {
    const e = m.execucoes.find((x) => x.id === Number(id));
    return e ? ok({ ...progressoAgora(m, e), carga_nome: m.cargas.find((c) => c.id === e.carga_id)?.nome }) : nao("Execução não encontrada.");
  }],

  // espaços e fontes
  ["GET", /^\/espacos$/, () => ok(ESPACOS.map((e) => ({ ...e, atualizado_em: new Date().toISOString() })))],
  ["GET", /^\/espacos\/resumo$/, (m) => ok(ESPACOS.map((e) => {
    const cs = m.cargas.filter((c) => c.connection_id === e.connection_id);
    return {
      ...e,
      qtd_cargas: cs.length,
      com_erro: cs.filter((c) => c.ultimo_status === "erro").length,
      em_andamento: cs.filter((c) => m.execucoes.some((x) => x.carga_id === c.id && x.status === "rodando")).length,
      bytes_publicados: cs.reduce((s, c) => s + (c.ultimo_tamanho_bytes ?? 0), 0),
      ultima_execucao: cs.map((c) => c.ultima_finalizacao ?? "").sort().pop() || null,
    };
  }))],
  ["GET", /^\/fontes$/, (m) => ok(FONTES.map((f) => ({
    ...f,
    criado_em: new Date(m.agora - 90 * 86_400_000).toISOString(),
    atualizado_em: new Date(m.agora - 90 * 86_400_000).toISOString(),
    qtd_cargas: m.cargas.filter((c) => c.fonte_id === f.id).length,
  })))],

  // aplicações
  ["GET", /^\/aplicacoes$/, (m) => ok(m.aplicacoes.map((a) => aplicacaoVisao(m, a.id)))],
  ["GET", /^\/aplicacoes\/(\d+)$/, (m, [id]) => {
    const a = aplicacaoVisao(m, Number(id));
    return a ? ok(a) : nao("Aplicação não encontrada.");
  }],
  ["GET", /^\/aplicacoes\/(\d+)\/execucoes$/, (m, [id]) => ok(m.rodadas.filter((r) => r.aplicacao_id === Number(id)).slice(0, 20))],
  ["GET", /^\/execucoes-aplicacao\/(\d+)$/, (m, [id]) => {
    const r = m.rodadas.find((x) => x.id === Number(id));
    return r ? ok(rodadaVisao(m, r)) : nao("Execução não encontrada.");
  }],
  ["POST", /^\/aplicacoes\/mover-carga$/, (m, _p, _q, corpo) => {
    const { carga_id, origem_id, destino_id, copiar, posicao } = corpo as { carga_id: number; origem_id: number | null; destino_id: number | null; copiar?: boolean; posicao?: number | null };
    if (origem_id != null && !copiar) m.vinculos.set(origem_id, (m.vinculos.get(origem_id) ?? []).filter((id) => id !== carga_id));
    if (destino_id != null) {
      const lista = (m.vinculos.get(destino_id) ?? []).filter((id) => id !== carga_id);
      lista.splice(posicao ?? lista.length, 0, carga_id);
      m.vinculos.set(destino_id, lista);
    }
    return ok(m.aplicacoes.map((a) => aplicacaoVisao(m, a.id)));
  }],
];

/** Troca o fetch: o que for para a API do LurkQVD é respondido aqui; o resto segue normal. */
export function instalarApiDemo(): Mundo {
  const mundo = criarMundo();
  const fetchOriginal = window.fetch.bind(window);
  const base = new URL(API_URL, window.location.href);

  window.fetch = async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url, window.location.href);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname.replace(/\/$/, ""))) return fetchOriginal(entrada, init);

    const caminho = url.pathname.slice(base.pathname.replace(/\/$/, "").length) || "/";
    const metodo = (init?.method ?? "GET").toUpperCase();
    const corpo = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    let r: Resposta | null = null;
    for (const [m, padrao, tratar] of ROTAS) {
      const achou = m === metodo && padrao.exec(caminho);
      if (achou) {
        r = tratar(mundo, achou.slice(1), url.searchParams, corpo);
        break;
      }
    }
    if (!r) {
      if (metodo !== "GET") r = SO_LEITURA;
      else {
        console.warn(`[demo] rota sem dados fictícios: ${metodo} ${caminho}`);
        r = nao("Indisponível na demonstração.");
      }
    }
    await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 120)); // um pouco de latência, como na API
    return new Response(r.corpo === undefined ? null : JSON.stringify(r.corpo), {
      status: r.status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return mundo;
}
