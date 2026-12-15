// Dados fictícios do modo demonstração (demo.html): uma empresa com 5 aplicações e 19 cargas,
// 14 dias de histórico, 2 workers e uma rodada em andamento. Tudo calculado a partir de "agora"
// com um sorteio de semente fixa, para as telas saírem iguais a cada vez (inclusive as do README).

import type {
  Aplicacao,
  CargaDetalhe,
  CargaResumo,
  Espaco,
  Estimativa,
  Execucao,
  ExecucaoAplicacao,
  Fonte,
  StatusAplicacao,
  Usuario,
} from "../api";

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
const MB = 1024 * 1024;

/** Sorteio com semente fixa (mulberry32): os mesmos números em toda carga da página. */
function sorteio(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (t: number) => new Date(t).toISOString();

export const ANA: Usuario = {
  id: 1,
  email: "ana.souza@exemplo.com.br",
  nome: "Ana Souza",
  papel: "admin",
  ultimo_login: null,
  foto_url: null,
};

export const ESPACOS: Espaco[] = [
  { connection_id: "4f1c8a52-0d3e-4b7a-9c61-2a5e7d9b1c01", space_id: "sp-comercial", nome: "Comercial", tipo: "shared", atualizado_em: "" },
  { connection_id: "7b2d9e13-5a4f-4c8b-8d72-3b6f8e0c2d02", space_id: "sp-financeiro", nome: "Financeiro", tipo: "shared", atualizado_em: "" },
  { connection_id: "a3e5f724-6b1c-4d9e-9e83-4c7a9f1d3e03", space_id: "sp-suprimentos", nome: "Suprimentos", tipo: "shared", atualizado_em: "" },
  { connection_id: "c8f6a035-7c2d-4eaf-af94-5d8bae2e4f04", space_id: "sp-logistica", nome: "Logística", tipo: "managed", atualizado_em: "" },
];

export const FONTES: Fonte[] = [
  { id: 1, nome: "ERP", tipo: "mssql", host: "erp-sql.interno", porta: 1433, banco: "ERP_PROD", usuario: "lurkqvd_leitura", opcoes: {}, padrao: true, ultimo_teste: null } as unknown as Fonte,
  { id: 2, nome: "Data warehouse", tipo: "postgres", host: "dw.interno", porta: 5432, banco: "dw", usuario: "lurkqvd", opcoes: {}, padrao: false, ultimo_teste: null } as unknown as Fonte,
];

type Coluna = [nome: string, categoria: "inteiro" | "decimal" | "data" | "texto", distintos: number, temNulo?: boolean];

interface ModeloCarga {
  id: number;
  nome: string;
  espaco: number; // índice em ESPACOS
  caminho: string;
  fonte: number;
  tabela: string;
  /** horários do dia (hora, minuto) em que roda; uteis = só de segunda a sexta */
  horas: [number, number][];
  uteis?: boolean;
  agendamento: string | null; // o cron mostrado (o da carga solta; nas de aplicação, null)
  linhas: number;
  segundos: number;
  colunas: Coluna[];
}

// [nome, categoria, distintos]: o tamanho do QVD sai daqui (símbolos + índice), como no arquivo real
const CARGAS: ModeloCarga[] = [
  {
    id: 1, nome: "Vendas diárias", espaco: 0, caminho: "vendas/fct_vendas.qvd", fonte: 1, tabela: "dbo.vendas",
    horas: [[6, 0]], uteis: true, agendamento: null, linhas: 18_435_045, segundos: 132,
    colunas: [["valor_liquido", "decimal", 11_429_727], ["valor_bruto", "decimal", 10_139_274], ["cliente_id", "inteiro", 1_240_000],
      ["desconto", "decimal", 9_800, true], ["data_venda", "data", 1_095], ["vendedor_id", "inteiro", 420], ["filial_id", "inteiro", 38]],
  },
  {
    id: 2, nome: "Itens de pedido", espaco: 0, caminho: "vendas/fct_itens_pedido.qvd", fonte: 1, tabela: "dbo.itens_pedido",
    horas: [[6, 0]], uteis: true, agendamento: null, linhas: 52_052_908, segundos: 381,
    colunas: [["pedido_id", "inteiro", 17_350_000], ["valor_item", "decimal", 3_420_115], ["produto_id", "inteiro", 48_200],
      ["quantidade", "decimal", 2_410], ["data_pedido", "data", 1_095], ["unidade", "texto", 14], ["filial_id", "inteiro", 38]],
  },
  {
    id: 3, nome: "Clientes", espaco: 0, caminho: "cadastros/dim_clientes.qvd", fonte: 1, tabela: "dbo.clientes",
    horas: [[6, 0]], uteis: true, agendamento: null, linhas: 1_240_000, segundos: 21,
    colunas: [["cliente_id", "inteiro", 1_240_000], ["razao_social", "texto", 1_198_400], ["cidade", "texto", 3_870], ["uf", "texto", 27], ["segmento", "texto", 9]],
  },
  {
    id: 4, nome: "Produtos", espaco: 0, caminho: "cadastros/dim_produtos.qvd", fonte: 1, tabela: "dbo.produtos",
    horas: [[6, 0]], uteis: true, agendamento: null, linhas: 48_200, segundos: 4,
    colunas: [["produto_id", "inteiro", 48_200], ["descricao", "texto", 47_950], ["categoria", "texto", 112], ["marca", "texto", 640], ["preco_lista", "decimal", 9_870]],
  },
  {
    id: 5, nome: "Metas por vendedor", espaco: 0, caminho: "metas/fct_metas.qvd", fonte: 2, tabela: "metas.vendedor_mes",
    horas: [[6, 0]], uteis: true, agendamento: null, linhas: 15_120, segundos: 3,
    colunas: [["vendedor_id", "inteiro", 420], ["mes", "data", 36], ["meta_valor", "decimal", 14_870], ["meta_pedidos", "inteiro", 410]],
  },
  {
    id: 6, nome: "Contas a receber", espaco: 1, caminho: "financeiro/fct_receber.qvd", fonte: 1, tabela: "fin.titulos_receber",
    horas: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => [h, 0] as [number, number]), agendamento: null, linhas: 6_310_400, segundos: 48,
    colunas: [["titulo_id", "inteiro", 6_310_400], ["valor", "decimal", 2_870_120], ["vencimento", "data", 1_460], ["cliente_id", "inteiro", 980_000], ["situacao", "texto", 5]],
  },
  {
    id: 7, nome: "Contas a pagar", espaco: 1, caminho: "financeiro/fct_pagar.qvd", fonte: 1, tabela: "fin.titulos_pagar",
    horas: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => [h, 1] as [number, number]), agendamento: null, linhas: 3_920_700, segundos: 41,
    colunas: [["titulo_id", "inteiro", 3_920_700], ["valor", "decimal", 1_540_330], ["vencimento", "data", 1_460], ["fornecedor_id", "inteiro", 21_400], ["situacao", "texto", 5]],
  },
  {
    id: 8, nome: "Lançamentos contábeis", espaco: 1, caminho: "contabil/fct_lancamentos.qvd", fonte: 2, tabela: "contabil.lancamentos",
    horas: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => [h, 2] as [number, number]), agendamento: null, linhas: 21_480_000, segundos: 186,
    colunas: [["lancamento_id", "inteiro", 21_480_000], ["valor", "decimal", 8_204_500], ["conta", "texto", 1_840], ["centro_custo", "texto", 312], ["data", "data", 1_460]],
  },
  {
    id: 9, nome: "Posição de estoque", espaco: 2, caminho: "estoque/fct_posicao.qvd", fonte: 1, tabela: "est.posicao_diaria",
    horas: [[5, 30]], agendamento: null, linhas: 9_860_000, segundos: 62,
    colunas: [["produto_id", "inteiro", 48_200], ["deposito_id", "inteiro", 64], ["data", "data", 365], ["saldo", "decimal", 418_200], ["custo_medio", "decimal", 96_400]],
  },
  {
    id: 10, nome: "Movimentação de estoque", espaco: 2, caminho: "estoque/fct_movimentos.qvd", fonte: 1, tabela: "est.movimentos",
    horas: [[5, 30]], agendamento: null, linhas: 27_340_000, segundos: 151,
    colunas: [["movimento_id", "inteiro", 27_340_000], ["produto_id", "inteiro", 48_200], ["quantidade", "decimal", 61_300], ["tipo", "texto", 7], ["data", "data", 1_095]],
  },
  {
    id: 11, nome: "Pedidos de compra", espaco: 2, caminho: "compras/fct_pedidos_compra.qvd", fonte: 1, tabela: "cmp.pedidos",
    horas: [[5, 30]], agendamento: null, linhas: 2_710_000, segundos: 30,
    colunas: [["pedido_id", "inteiro", 2_710_000], ["fornecedor_id", "inteiro", 21_400], ["valor", "decimal", 1_204_800], ["emissao", "data", 1_095], ["situacao", "texto", 6]],
  },
  {
    id: 12, nome: "Fretes", espaco: 3, caminho: "logistica/fct_fretes.qvd", fonte: 1, tabela: "log.fretes",
    horas: [[7, 0]], agendamento: null, linhas: 3_105_000, segundos: 25,
    colunas: [["frete_id", "inteiro", 3_105_000], ["transportadora_id", "inteiro", 86], ["valor", "decimal", 712_400], ["peso_kg", "decimal", 98_700], ["data", "data", 1_095]],
  },
  {
    id: 13, nome: "Entregas", espaco: 3, caminho: "logistica/fct_entregas.qvd", fonte: 1, tabela: "log.entregas_rastreio",
    horas: [[7, 0]], agendamento: null, linhas: 11_920_000, segundos: 85,
    colunas: [["entrega_id", "inteiro", 11_920_000], ["pedido_id", "inteiro", 9_870_000], ["status", "texto", 9], ["prevista", "data", 1_095], ["realizada", "data", 1_095, true]],
  },
  {
    id: 14, nome: "Calendário", espaco: 0, caminho: "cadastros/dim_calendario.qvd", fonte: 2, tabela: "dw.calendario",
    horas: [[4, 0]], agendamento: "0 4 * * *", linhas: 7_305, segundos: 1,
    colunas: [["data", "data", 7_305], ["ano", "inteiro", 20], ["mes", "inteiro", 12], ["dia_util", "inteiro", 2]],
  },
  {
    id: 15, nome: "Centros de custo", espaco: 1, caminho: "contabil/dim_centros_custo.qvd", fonte: 2, tabela: "contabil.centros_custo",
    horas: [[4, 10]], agendamento: "10 4 * * *", linhas: 312, segundos: 1,
    colunas: [["centro_custo", "texto", 312], ["descricao", "texto", 309], ["diretoria", "texto", 8]],
  },
  {
    id: 16, nome: "Devoluções", espaco: 0, caminho: "vendas/fct_devolucoes.qvd", fonte: 1, tabela: "dbo.devolucoes",
    horas: [[6, 30]], uteis: true, agendamento: "30 6 * * 1-5", linhas: 1_820_000, segundos: 18,
    colunas: [["devolucao_id", "inteiro", 1_820_000], ["pedido_id", "inteiro", 1_640_000], ["valor", "decimal", 690_400], ["motivo", "texto", 23], ["data", "data", 1_095]],
  },
  {
    id: 17, nome: "Tabela de preços", espaco: 0, caminho: "cadastros/dim_precos.qvd", fonte: 1, tabela: "dbo.tabela_precos",
    horas: [], agendamento: null, linhas: 482_000, segundos: 6,
    colunas: [["produto_id", "inteiro", 48_200], ["tabela", "texto", 10], ["preco", "decimal", 201_300], ["vigencia", "data", 730]],
  },
  {
    id: 18, nome: "Comissões", espaco: 0, caminho: "metas/fct_comissoes.qvd", fonte: 2, tabela: "metas.comissoes",
    horas: [[8, 0]], agendamento: null, linhas: 403_200, segundos: 9,
    colunas: [["vendedor_id", "inteiro", 420], ["mes", "data", 36], ["valor", "decimal", 388_100], ["regra", "texto", 14]],
  },
  {
    id: 19, nome: "Vendedores", espaco: 0, caminho: "cadastros/dim_vendedores.qvd", fonte: 1, tabela: "dbo.vendedores",
    horas: [[8, 0]], agendamento: null, linhas: 420, segundos: 1,
    colunas: [["vendedor_id", "inteiro", 420], ["nome", "texto", 418], ["equipe", "texto", 12], ["gerente_id", "inteiro", 31]],
  },
];

interface ModeloAplicacao {
  id: number;
  nome: string;
  descricao: string;
  app: string | null;
  agendamento: string;
  horas: [number, number][];
  uteis?: boolean;
  semanal?: number; // dia da semana (0 = domingo)
  cargas: number[];
  reload: number; // segundos do reload na Qlik
}

const APLICACOES: ModeloAplicacao[] = [
  { id: 1, nome: "Painel Comercial", descricao: "Vendas, pedidos, clientes e metas; recarrega o app às 6h nos dias úteis.", app: "Painel Comercial", agendamento: "0 6 * * 1-5", horas: [[6, 0]], uteis: true, cargas: [1, 2, 3, 4, 5], reload: 118 },
  { id: 2, nome: "Fluxo de caixa", descricao: "Receber, pagar e contábil a cada 2 horas.", app: "Fluxo de Caixa", agendamento: "0 */2 * * *", horas: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => [h, 0] as [number, number]), cargas: [6, 7, 8], reload: 64 },
  { id: 3, nome: "Estoque e compras", descricao: "Posição, movimentos e pedidos de compra antes do expediente.", app: "Gestão de Estoque", agendamento: "30 5 * * *", horas: [[5, 30]], cargas: [9, 10, 11], reload: 92 },
  { id: 4, nome: "Logística", descricao: "Fretes e rastreio das entregas.", app: "Torre de Controle Logística", agendamento: "0 7 * * *", horas: [[7, 0]], cargas: [12, 13], reload: 47 },
  { id: 5, nome: "Comissões", descricao: "Comissão de cada vendedor, toda segunda.", app: "Comissões de Vendas", agendamento: "0 8 * * 1", horas: [[8, 0]], semanal: 1, cargas: [5, 18, 19], reload: 31 },
];

const TAMANHO_SIMBOLO = { inteiro: 5, decimal: 9, data: 5, texto: 18 } as const;

/** Composição do QVD a partir das colunas: símbolos (valores distintos) + índice (bits por linha). */
function composicao(m: ModeloCarga, linhas: number): Estimativa {
  const colunas = m.colunas.map(([nome, categoria, distintos, temNulo]) => {
    const d = Math.min(distintos, linhas);
    const bits = d <= 1 ? 0 : Math.ceil(Math.log2(d + (temNulo ? 1 : 0)));
    const bytes_simbolos = Math.round(d * TAMANHO_SIMBOLO[categoria]);
    const bytes_indice = Math.round((linhas * bits) / 8);
    return { nome, categoria, distintos: d, tem_nulo: !!temNulo, bits, bytes_simbolos, bytes_indice, bytes_total: bytes_simbolos + bytes_indice, pct: 0, unica_por_linha: d === linhas };
  });
  const simbolos = colunas.reduce((s, c) => s + c.bytes_simbolos, 0);
  const indice = colunas.reduce((s, c) => s + c.bytes_indice, 0);
  const cabecalho = 4_096 + 320 * colunas.length;
  const total = simbolos + indice + cabecalho;
  for (const c of colunas) c.pct = Math.round((c.bytes_total / total) * 1000) / 10;
  colunas.sort((a, b) => b.bytes_total - a.bytes_total);
  return {
    linhas,
    tamanho_bytes: total,
    simbolos_bytes: simbolos,
    indice_bytes: indice,
    cabecalho_bytes: cabecalho,
    bytes_por_linha: Math.ceil(colunas.reduce((s, c) => s + c.bits, 0) / 8),
    pct_cota: Math.round((total / (250 * 1024 * MB)) * 10_000) / 100,
    cota_gb: 250,
    colunas,
    sugestoes: [],
    segundos: 0.4,
    origem_linhas: null,
    amostra: null,
    avisos: [],
  };
}

export interface Mundo {
  agora: number;
  cargas: (CargaResumo & { detalhe: CargaDetalhe })[];
  execucoes: Execucao[]; // mais recentes primeiro
  composicoes: Map<number, Estimativa>; // por execucao_id
  aplicacoes: ModeloAplicacao[];
  vinculos: Map<number, number[]>; // aplicacao_id -> cargas, na ordem
  rodadas: ExecucaoAplicacao[]; // mais recentes primeiro
  rodando: { execucaoId: number; inicio: number; linhasPorSeg: number; previstas: number };
}

const nomeCarga = (id: number) => CARGAS.find((c) => c.id === id)!.nome;

/** Monta o mundo da demonstração a partir de agora. */
export function criarMundo(agora = Date.now()): Mundo {
  const r = sorteio(20_261_215);
  const varia = (base: number, pct = 0.12) => base * (1 - pct + r() * 2 * pct);
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);

  const execucoes: Execucao[] = [];
  const composicoes = new Map<number, Estimativa>();
  const rodadas: ExecucaoAplicacao[] = [];
  let proximoId = 90_000;

  function rodar(m: ModeloCarga, inicio: number, origem: string, dias: number, status: "sucesso" | "erro" = "sucesso", erro: string | null = null) {
    const crescimento = 1 - dias * 0.0015; // as tabelas crescem um pouco a cada dia
    const linhas = Math.round(m.linhas * crescimento);
    const seg = varia(m.segundos);
    const comp = composicao(m, linhas);
    const e: Execucao = {
      id: ++proximoId,
      carga_id: m.id,
      status,
      origem,
      solicitado_em: iso(inicio - 2_000),
      iniciado_em: iso(inicio),
      finalizado_em: iso(inicio + (status === "erro" ? seg * 0.55 : seg) * 1000),
      linhas: status === "sucesso" ? linhas : null,
      colunas: status === "sucesso" ? m.colunas.length : null,
      tamanho_bytes: status === "sucesso" ? comp.tamanho_bytes : null,
      seg_extracao: (seg * 0.72).toFixed(2),
      seg_geracao: status === "sucesso" ? (seg * 0.21).toFixed(2) : null,
      seg_upload: status === "sucesso" ? (seg * 0.07).toFixed(2) : null,
      erro,
      usuario_nome: origem === "manual" ? ANA.nome : null,
      usuario_email: origem === "manual" ? ANA.email : null,
      memoria_pico_bytes: Math.round(comp.tamanho_bytes * 1.5 + 180 * MB),
    };
    if (status === "sucesso") composicoes.set(e.id, comp);
    execucoes.push(e);
    return e;
  }

  // 14 dias de agenda: aplicações disparam as cargas delas; as soltas seguem o cron próprio
  const naAplicacao = new Set(APLICACOES.flatMap((a) => a.cargas));
  const ERRO_ENTREGAS = "Tempo esgotado ao ler do banco: a consulta passou de 600 s em log.entregas_rastreio";
  const ERRO_CONTABIL = "Conexão com o banco caiu durante a leitura (08S01): o servidor encerrou a sessão";
  const diaErroContabil = 5;

  // a Logística de dois dias atrás falhou nas Entregas (a seguinte já passou: o painel fica verde)
  const seteHoje = hoje.getTime() + 7 * HORA;
  const ultimaLogistica = (seteHoje < agora - 6 * MIN ? seteHoje : seteHoje - DIA) - 2 * DIA;

  for (let d = 13; d >= 0; d--) {
    const base = hoje.getTime() - d * DIA;
    const semana = new Date(base).getDay();
    for (const a of APLICACOES) {
      if (a.uteis && (semana === 0 || semana === 6)) continue;
      if (a.semanal != null && semana !== a.semanal) continue;
      for (const [h, min] of a.horas) {
        const inicio = base + h * HORA + min * MIN;
        if (inicio > agora - 6 * MIN) continue;
        if (a.id === 1 && d === 0) continue; // a de hoje do Painel Comercial é a rodada em andamento, abaixo
        let fim = inicio;
        let falha: string | null = null;
        for (const id of a.cargas) {
          const m = CARGAS.find((c) => c.id === id)!;
          let st: "sucesso" | "erro" = "sucesso";
          let err: string | null = null;
          if (id === 13 && inicio === ultimaLogistica) [st, err] = ["erro", ERRO_ENTREGAS];
          if (id === 8 && d === diaErroContabil && h === 14) [st, err] = ["erro", ERRO_CONTABIL];
          const e = rodar(m, inicio + r() * 4_000, "aplicacao", d, st, err);
          fim = Math.max(fim, new Date(e.finalizado_em!).getTime());
          if (st === "erro") falha = `Falha ao ler ${m.nome}: ${err}`;
        }
        const reload = falha ? null : varia(a.reload, 0.1) * 1000;
        rodadas.push({
          id: ++proximoId,
          aplicacao_id: a.id,
          status: falha ? "erro" : "sucesso",
          origem: "agendador",
          solicitado_em: iso(inicio),
          iniciado_em: iso(inicio),
          finalizado_em: iso(fim + (reload ?? 0)),
          reload_status: falha ? null : "SUCCEEDED",
          reload_iniciado_em: falha ? null : iso(fim),
          reload_finalizado_em: falha ? null : iso(fim + reload!),
          erro: falha,
          qtd_cargas: a.cargas.length,
          terminou: true,
        });
      }
    }
    for (const m of CARGAS) {
      if (naAplicacao.has(m.id)) continue;
      if (m.uteis && (semana === 0 || semana === 6)) continue;
      for (const [h, min] of m.horas) {
        const inicio = base + h * HORA + min * MIN;
        if (inicio < agora - 6 * MIN) rodar(m, inicio, "agendador", d);
      }
    }
  }
  // a Tabela de preços (só manual) rodou ontem, pedida pela Ana
  rodar(CARGAS.find((c) => c.id === 17)!, hoje.getTime() - DIA + 15 * HORA + 12 * MIN, "manual", 1);

  // agora: o Painel Comercial foi disparado pela Ana há pouco; os Itens de pedido ainda estão lendo
  const inicioRodada = agora - 3 * MIN - 5_000;
  const rodadaAtual: ExecucaoAplicacao = {
    id: ++proximoId,
    aplicacao_id: 1,
    status: "cargas",
    origem: "manual",
    solicitado_em: iso(inicioRodada),
    iniciado_em: iso(inicioRodada),
    finalizado_em: null,
    reload_status: null,
    reload_iniciado_em: null,
    reload_finalizado_em: null,
    erro: null,
    usuario_nome: ANA.nome,
    usuario_email: ANA.email,
    qtd_cargas: 5,
    terminou: false,
  };
  const cargasDaRodada: number[] = [];
  for (const id of [1, 3, 4, 5]) {
    const m = CARGAS.find((c) => c.id === id)!;
    const e = rodar(m, inicioRodada + (id === 1 ? 2_000 : 140_000 + id * 3_000), "aplicacao", 0);
    e.solicitado_em = iso(inicioRodada);
    cargasDaRodada.push(e.id);
  }
  const itens = CARGAS.find((c) => c.id === 2)!;
  const inicioItens = inicioRodada + 20_000;
  const rodando: Execucao = {
    id: ++proximoId,
    carga_id: 2,
    status: "rodando",
    origem: "aplicacao",
    solicitado_em: iso(inicioRodada),
    iniciado_em: iso(inicioItens),
    finalizado_em: null,
    linhas: null,
    colunas: null,
    tamanho_bytes: null,
    seg_extracao: null,
    seg_geracao: null,
    seg_upload: null,
    erro: null,
    usuario_nome: null,
    usuario_email: null,
    progresso: null,
    memoria_pico_bytes: null,
  };
  execucoes.push(rodando);
  rodadas.push(rodadaAtual);

  execucoes.sort((a, b) => (b.iniciado_em ?? "").localeCompare(a.iniciado_em ?? ""));
  rodadas.sort((a, b) => b.solicitado_em.localeCompare(a.solicitado_em));

  // as cargas, com a última execução de cada uma e a próxima pelo cron
  const proxima = (m: { horas: [number, number][]; uteis?: boolean; semanal?: number }): string | null => {
    for (let d = 0; d < 8; d++) {
      const base = hoje.getTime() + d * DIA;
      const semana = new Date(base).getDay();
      if (m.uteis && (semana === 0 || semana === 6)) continue;
      if (m.semanal != null && semana !== m.semanal) continue;
      const t = m.horas.map(([h, min]) => base + h * HORA + min * MIN).filter((t) => t > agora).sort((a, b) => a - b)[0];
      if (t) return iso(t);
    }
    return null;
  };

  const cargas = CARGAS.map((m) => {
    const ultima = execucoes.find((e) => e.carga_id === m.id)!;
    const ultimaOk = execucoes.find((e) => e.carga_id === m.id && e.status === "sucesso");
    const esp = ESPACOS[m.espaco];
    const fonte = FONTES.find((f) => f.id === m.fonte)!;
    const app = APLICACOES.find((a) => a.cargas.includes(m.id));
    const criado = iso(hoje.getTime() - (40 + m.id * 3) * DIA + 10 * HORA);
    const resumo: CargaResumo = {
      id: m.id,
      nome: m.nome,
      qlik_path: m.caminho,
      connection_id: esp.connection_id,
      espaco_nome: esp.nome,
      file_id: `f-${m.id}`,
      ativo: true,
      ultima_execucao_id: ultima.id,
      ultimo_status: ultima.status,
      ultima_finalizacao: ultima.finalizado_em,
      ultimo_tamanho_bytes: ultimaOk?.tamanho_bytes ?? null,
      agendamento: m.agendamento,
      proxima_execucao: m.agendamento ? proxima(m) : null,
      criado_em: criado,
      criador_nome: ANA.nome,
      criador_email: ANA.email,
      fonte_id: fonte.id,
      fonte_nome: fonte.nome,
      fonte_padrao: fonte.padrao,
    };
    const detalhe: CargaDetalhe = {
      id: m.id,
      nome: m.nome,
      query: `SELECT ${m.colunas.map((c) => c[0]).join(",\n       ")}\n  FROM ${m.tabela}${m.tabela.includes("vendas") || m.tabela.includes("itens") ? "\n WHERE data_venda >= DATEADD(year, -3, CAST(GETDATE() AS date))".replace("data_venda", m.colunas.find((c) => c[1] === "data")?.[0] ?? "data") : ""}`,
      params: {},
      qlik_path: m.caminho,
      connection_id: esp.connection_id,
      file_id: `f-${m.id}`,
      ativo: true,
      criado_em: criado,
      atualizado_em: criado,
      agendamento: m.agendamento ?? (app ? null : null),
      fuso: null,
      proxima_execucao: resumo.proxima_execucao ?? null,
      fonte_id: fonte.id,
      fonte_nome: fonte.nome,
      fonte_padrao: fonte.padrao,
    };
    return { ...resumo, detalhe };
  });

  const vinculos = new Map(APLICACOES.map((a) => [a.id, [...a.cargas]]));
  const mundo: Mundo = {
    agora,
    cargas,
    execucoes,
    composicoes,
    aplicacoes: APLICACOES.map((a) => ({ ...a, proxima: proxima(a) }) as ModeloAplicacao & { proxima: string | null }),
    vinculos,
    rodadas,
    rodando: { execucaoId: rodando.id, inicio: inicioItens, linhasPorSeg: 223_000, previstas: Math.round(itens.linhas * 1.0006) },
  };
  // a rodada atual guarda quais execuções são dela (as 4 prontas + a dos Itens)
  rodadaCargas.set(rodadaAtual.id, [...cargasDaRodada, rodando.id]);
  return mundo;
}

/** Execuções de cada rodada de aplicação que está em andamento (rodada -> execucao_ids). */
export const rodadaCargas = new Map<number, number[]>();

// ---------------------------------------------------------------------- //
// Visões calculadas (o que a API devolveria)
// ---------------------------------------------------------------------- //

const segDe = (e: Execucao) =>
  e.iniciado_em && e.finalizado_em ? (new Date(e.finalizado_em).getTime() - new Date(e.iniciado_em).getTime()) / 1000 : null;

/** A execução que está rodando, com o progresso de agora (lendo, a 223 mil linhas/s). */
export function progressoAgora(m: Mundo, e: Execucao): Execucao {
  if (e.id !== m.rodando.execucaoId || e.status !== "rodando") return e;
  const decorrido = (Date.now() - m.rodando.inicio) / 1000;
  const lendo = Math.max(0, decorrido - 7);
  const linhas = Math.min(m.rodando.previstas - 1, Math.round(lendo * m.rodando.linhasPorSeg));
  return {
    ...e,
    progresso: {
      fase: "lendo",
      fase_desde: iso(m.rodando.inicio + 7_000),
      atualizado_em: iso(Date.now()),
      linhas,
      linhas_previstas: m.rodando.previstas,
      linhas_por_seg: m.rodando.linhasPorSeg,
      bytes_lidos: Math.round(linhas * 51.6),
      mb_por_seg: 11.2,
    },
  };
}

export function aplicacaoVisao(m: Mundo, id: number): Aplicacao | null {
  const a = m.aplicacoes.find((x) => x.id === id) as (ModeloAplicacao & { proxima: string | null }) | undefined;
  if (!a) return null;
  const rodadas = m.rodadas.filter((r) => r.aplicacao_id === id);
  const ultima = rodadas[0];
  const ultimaOk = rodadas.find((r) => r.status === "sucesso");
  const ids = m.vinculos.get(id) ?? [];
  return {
    id: a.id,
    nome: a.nome,
    descricao: a.descricao,
    qlik_app_id: a.app ? `app-${a.id}` : null,
    qlik_app_nome: a.app,
    agendamento: a.agendamento,
    proxima_execucao: a.proxima,
    ativo: true,
    criado_em: iso(m.agora - 60 * DIA),
    criador_nome: ANA.nome,
    criador_email: ANA.email,
    criador_foto: null,
    cargas: ids.map((cid, ordem) => {
      const c = m.cargas.find((x) => x.id === cid)!;
      const ok = m.execucoes.find((e) => e.carga_id === cid && e.status === "sucesso");
      const ultimaExec = m.execucoes.find((e) => e.carga_id === cid)!;
      return {
        id: c.id,
        nome: c.nome,
        ativo: true,
        ordem,
        ultimo_status: ultimaExec.status,
        ultima_execucao_id: ultimaExec.id,
        ultima_finalizacao: ultimaExec.finalizado_em,
        ultimo_tamanho_bytes: ok?.tamanho_bytes ?? null,
        ultima_duracao: ok ? Math.round(segDe(ok)!) : null,
      };
    }),
    ultima_execucao_id: ultima?.id ?? null,
    ultimo_status: (ultima?.status ?? null) as StatusAplicacao | null,
    ultima_solicitacao: ultima?.solicitado_em ?? null,
    ultimo_inicio: ultima?.iniciado_em ?? null,
    ultima_finalizacao: ultima?.finalizado_em ?? null,
    ultimo_reload_status: ultima?.reload_status ?? null,
    ultimo_erro: ultima?.erro ?? null,
    ultimo_sucesso_em: ultimaOk?.finalizado_em ?? null,
    ultimo_sucesso_seg: ultimaOk ? Math.round((new Date(ultimaOk.finalizado_em!).getTime() - new Date(ultimaOk.iniciado_em!).getTime()) / 1000) : null,
    ultimo_reload_seg: ultimaOk?.reload_iniciado_em
      ? Math.round((new Date(ultimaOk.reload_finalizado_em!).getTime() - new Date(ultimaOk.reload_iniciado_em).getTime()) / 1000)
      : null,
  };
}

/** Rodada com as cargas dela (a em andamento traz o progresso de cada uma). */
export function rodadaVisao(m: Mundo, r: ExecucaoAplicacao): ExecucaoAplicacao {
  const a = m.aplicacoes.find((x) => x.id === r.aplicacao_id)!;
  const execIds = rodadaCargas.get(r.id);
  const cargas = (m.vinculos.get(a.id) ?? []).map((cid) => {
    const e0 = execIds
      ? m.execucoes.find((e) => execIds.includes(e.id) && e.carga_id === cid)
      : m.execucoes.find((e) => e.carga_id === cid && e.iniciado_em && e.iniciado_em >= r.iniciado_em! && (!r.finalizado_em || e.iniciado_em <= r.finalizado_em));
    const e = e0 ? progressoAgora(m, e0) : null;
    return {
      carga_id: cid,
      nome: nomeCarga(cid),
      disparada_aqui: true,
      execucao_id: e?.id ?? null,
      status: e?.status ?? null,
      progresso: e?.progresso ?? null,
      iniciado_em: e?.iniciado_em ?? null,
      finalizado_em: e?.finalizado_em ?? null,
      linhas: e?.linhas ?? null,
      tamanho_bytes: e?.tamanho_bytes ?? null,
      erro: e?.erro ?? null,
      cancelar_em: null,
      duracao: e ? (segDe(e) != null ? Math.round(segDe(e)!) : null) : null,
    };
  });
  return { ...r, aplicacao_nome: a.nome, qlik_app_nome: a.app, qlik_app_id: a.app ? `app-${a.id}` : null, cargas };
}
