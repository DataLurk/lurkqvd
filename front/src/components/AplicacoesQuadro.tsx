// Visão "Por aplicação" da aba Cargas: um quadro por app, com as cargas que o alimentam.
// Admin arrasta cargas entre aplicações (Alt/Option ao soltar = copiar); cada carga também tem um
// menu com as mesmas ações, para quem usa teclado.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppWindow, Ban, CalendarClock, ChartNoAxesColumn, CheckCircle2, ChevronDown, Copy, GripVertical, Inbox, LayoutDashboard, MoreHorizontal, Play, Plus, Undo2, X } from "lucide-react";
import type { Api, Aplicacao, CargaResumo, StatusExecucao, Usuario } from "../api";
import { descrever } from "../lib/agenda";
import { relativo, tamanho } from "../lib/formato";
import { link } from "../rotas";
import AplicacaoForm from "./AplicacaoForm";
import {
  etapasDaRodada,
  resumoRodada,
  StatusAplicacaoBadge,
  tempo,
  useRodadaAplicacao,
  type Etapa,
} from "./AplicacoesComum";

interface Props {
  api: Api;
  usuario: Usuario;
  cargas: CargaResumo[];
  busca: string;
  aoMudarCargas?: () => void;
}

interface Arrasto {
  cargaId: number;
  origemId: number | null;
}
interface Alvo {
  appId: number | null;
  indice: number;
  copiar: boolean;
}
interface Aviso {
  texto: string;
  desfazer?: () => void;
  erro?: boolean;
}

const SEM_APP = "sem-app";

export default function AplicacoesQuadro({ api, usuario, cargas, busca }: Props) {
  const [apps, setApps] = useState<Aplicacao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [criando, setCriando] = useState(false);
  // um cartão aberto por vez: ele cresce por cima dos vizinhos, sem empurrar a grade
  const [aberto, setAberto] = useState<number | null>(null);
  const admin = usuario.papel === "admin";

  useEffect(() => {
    if (aberto == null) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    // clique fora fecha; a coluna "Sem aplicação" não conta, para dar para arrastar dela para o cartão aberto
    const clique = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      if (alvo?.closest?.(".app-celula[data-aberto], .sem-app, .chip-menu, .aviso-flutuante")) return;
      setAberto(null);
    };
    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", clique);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", clique);
    };
  }, [aberto]);

  const carregar = useCallback(() => {
    api
      .aplicacoes()
      .then((a) => {
        setApps(a);
        setErro(null);
      })
      .catch((e: Error) => setErro(e.message));
  }, [api]);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 20_000); // pega rodadas do agendador e mudanças de outras pessoas
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  const porId = useMemo(() => new Map(cargas.map((c) => [c.id, c])), [cargas]);
  const semApp = useMemo(() => {
    const usadas = new Set((apps ?? []).flatMap((a) => a.cargas.map((c) => c.id)));
    return cargas.filter((c) => !usadas.has(c.id));
  }, [apps, cargas]);

  const termo = busca.trim().toLowerCase();
  const casa = (nome: string) => !termo || nome.toLowerCase().includes(termo);
  const visiveis = (apps ?? []).filter((a) => !termo || casa(a.nome) || a.cargas.some((c) => casa(c.nome)));

  const mover = useCallback(
    async (cargaId: number, origemId: number | null, destinoId: number | null, copiar: boolean, posicao: number | null, silencioso = false) => {
      const antes = apps;
      const nome = porId.get(cargaId)?.nome ?? "Carga";
      const posAnterior = origemId != null ? (apps?.find((a) => a.id === origemId)?.cargas.findIndex((c) => c.id === cargaId) ?? null) : null;
      // otimista: a tela muda na hora; se a API recusar, volta
      setApps((lista) => (lista ? moverLocal(lista, cargaId, origemId, destinoId, copiar, posicao, porId) : lista));
      try {
        setApps(await api.moverCarga({ carga_id: cargaId, origem_id: origemId, destino_id: destinoId, copiar, posicao }));
        if (silencioso) return;
        const destinoNome = apps?.find((a) => a.id === destinoId)?.nome;
        const texto =
          destinoId == null
            ? `${nome} saiu de ${apps?.find((a) => a.id === origemId)?.nome}`
            : copiar
              ? `${nome} também está em ${destinoNome}`
              : origemId === destinoId
                ? `${nome} mudou de posição`
                : `${nome} movida para ${destinoNome}`;
        setAviso({
          texto,
          desfazer: () =>
            copiar || origemId == null
              ? mover(cargaId, destinoId, null, false, null, true)
              : mover(cargaId, destinoId, origemId, false, posAnterior, true),
        });
      } catch (e) {
        setApps(antes);
        setAviso({ texto: (e as Error).message, erro: true });
      }
    },
    [api, apps, porId],
  );

  function soltar() {
    if (!arrasto || !alvo) return;
    const { cargaId, origemId } = arrasto;
    const destinoId = alvo.appId;
    setArrasto(null);
    setAlvo(null);
    if (destinoId === null && origemId === null) return; // de "sem aplicação" para lá mesmo
    const jaEsta = destinoId != null && apps?.find((a) => a.id === destinoId)?.cargas.some((c) => c.id === cargaId);
    if (jaEsta && origemId !== destinoId) {
      setAviso({ texto: `${porId.get(cargaId)?.nome} já está nessa aplicação.` });
      return;
    }
    let indice = alvo.indice;
    if (origemId === destinoId) {
      // reordenar no mesmo quadro: o índice veio contando o próprio chip, que sai antes de entrar
      const atual = apps?.find((a) => a.id === destinoId)?.cargas.findIndex((c) => c.id === cargaId) ?? -1;
      if (atual >= 0 && indice > atual) indice -= 1;
      if (indice === atual) return;
    }
    mover(cargaId, origemId, destinoId, alvo.copiar && origemId != null, destinoId == null ? null : indice);
  }

  const ctx: Ctx = { admin, arrasto, alvo, setArrasto, setAlvo, soltar, casa, apps: apps ?? [], mover, porId, abertoId: aberto };

  return (
    <div className="mt-6">
      {erro && <p className="alerta alerta-erro">{erro}</p>}
      {!apps ? (
        <p className="vazio">Carregando aplicações…</p>
      ) : (
        <>
          {apps.length === 0 && (
            <div className="vazio-grande mb-5">
              <p className="vazio-titulo">Nenhuma aplicação ainda.</p>
              <p className="vazio">
                Agrupe as cargas de cada app da Qlik: executar a aplicação atualiza todas e, no fim, recarrega o app.
              </p>
            </div>
          )}
          <div className="quadro-layout">
            <SemAplicacao cargas={semApp.filter((c) => casa(c.nome) || !termo)} total={semApp.length} ctx={ctx} />

            <div className="quadro-apps" data-com-aberto={aberto != null || undefined}>
              {visiveis.map((a) => (
                <CartaoAplicacao
                  key={a.id}
                  api={api}
                  usuario={usuario}
                  aplicacao={a}
                  ctx={ctx}
                  aoTerminar={carregar}
                  aberto={aberto === a.id}
                  aoAbrir={setAberto}
                />
              ))}
              {admin && !termo && (
                <button type="button" className="app-nova" onClick={() => setCriando(true)}>
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  <span className="font-medium">Nova aplicação</span>
                  <span className="text-[12.5px] text-muted-foreground">Agrupe as cargas de um app da Qlik</span>
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {arrasto && admin && (
        <p className="dica-arrasto" role="status">
          Solte numa aplicação para mover · segure <kbd>Alt</kbd> para copiar
        </p>
      )}

      {aviso && (
        <div className={`aviso-flutuante${aviso.erro ? " aviso-erro" : ""}`} role="status">
          <span>{aviso.texto}</span>
          {aviso.desfazer && (
            <button
              type="button"
              className="aviso-acao"
              onClick={() => {
                aviso.desfazer?.();
                setAviso(null);
              }}
            >
              <Undo2 className="h-3.5 w-3.5" /> Desfazer
            </button>
          )}
          <button type="button" className="aviso-fechar" onClick={() => setAviso(null)} aria-label="Fechar aviso">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {criando && (
        <AplicacaoForm
          api={api}
          cargas={cargas}
          aoFechar={() => setCriando(false)}
          aoSalvar={() => {
            setCriando(false);
            carregar();
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------- //

interface Ctx {
  admin: boolean;
  arrasto: Arrasto | null;
  alvo: Alvo | null;
  setArrasto: (a: Arrasto | null) => void;
  setAlvo: (a: Alvo | null) => void;
  soltar: () => void;
  casa: (nome: string) => boolean;
  apps: Aplicacao[];
  mover: (cargaId: number, origemId: number | null, destinoId: number | null, copiar: boolean, posicao: number | null) => void;
  porId: Map<number, CargaResumo>;
  abertoId: number | null;
}

/** Recebe cargas arrastadas: calcula a posição de inserção pela posição do ponteiro sobre os chips. */
function useAreaSoltar(appId: number | null, ctx: Ctx, total = 0) {
  const lista = useRef<HTMLUListElement>(null);
  const ativo = ctx.admin && ctx.arrasto !== null;

  function indicePara(e: React.DragEvent): number {
    if (!lista.current) return total; // cartão recolhido: a carga entra no fim
    const chips = Array.from(lista.current.querySelectorAll<HTMLElement>("[data-chip]"));
    for (let i = 0; i < chips.length; i++) {
      const r = chips[i].getBoundingClientRect();
      if (e.clientY < r.top || (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2)) return i;
    }
    return chips.length;
  }

  const props = ativo
    ? {
        onDragOver: (e: React.DragEvent) => {
          e.preventDefault();
          const copiar = e.altKey && ctx.arrasto?.origemId != null && appId != null;
          e.dataTransfer.dropEffect = copiar ? "copy" : "move";
          const indice = appId == null ? 0 : indicePara(e);
          if (ctx.alvo?.appId !== appId || ctx.alvo?.indice !== indice || ctx.alvo?.copiar !== copiar) ctx.setAlvo({ appId, indice, copiar });
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) ctx.setAlvo(null);
        },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          ctx.soltar();
        },
      }
    : {};
  const ehAlvo = ativo && ctx.alvo?.appId === appId;
  return { lista, props, ehAlvo, indice: ehAlvo ? ctx.alvo!.indice : -1, copiar: ehAlvo && ctx.alvo!.copiar };
}

function CartaoAplicacao({
  api,
  usuario,
  aplicacao: a,
  ctx,
  aoTerminar,
  aberto,
  aoAbrir,
}: {
  api: Api;
  usuario: Usuario;
  aplicacao: Aplicacao;
  ctx: Ctx;
  aoTerminar: () => void;
  aberto: boolean;
  aoAbrir: (id: number | null) => void;
}) {
  const { rodada, emAndamento, executar, cancelar, ocupado, erro } = useRodadaAplicacao(api, a, aoTerminar);
  const area = useAreaSoltar(a.id, ctx, a.cargas.length);
  const podeExecutar = usuario.papel === "admin" || usuario.papel === "editor";
  const status = rodada && !rodada.terminou ? rodada.status : (rodada?.status ?? a.ultimo_status);
  const etapas = etapasDaRodada(rodada, a);
  const chips = a.cargas;
  const listaId = `cargas-app-${a.id}`;

  // arrastando sobre o cartão recolhido: abre depois de um instante, para escolher a posição.
  // Não abre se isso fecharia o cartão de onde a carga saiu (o chip sumiria no meio do arrasto).
  const origemAberta = ctx.arrasto?.origemId != null && ctx.arrasto.origemId === ctx.abertoId;
  const abrirNoArrasto = area.ehAlvo && !aberto && !origemAberta;
  useEffect(() => {
    if (!abrirNoArrasto) return;
    const t = setTimeout(() => aoAbrir(a.id), 650);
    return () => clearTimeout(t);
  }, [abrirNoArrasto, aoAbrir, a.id]);

  // linha do estado: o que importa agora (andamento > erro > último sucesso), com um ponto na cor dele
  const falha = erro || (a.ultimo_status === "erro" ? a.ultimo_erro : null);
  const [estado, textoEstado] = emAndamento
    ? (["andamento", resumoRodada(rodada) || "Executando…"] as const)
    : falha
      ? (["erro", falha] as const)
      : a.ultimo_sucesso_em
        ? (["ok", `Concluída ${relativo(a.ultimo_sucesso_em)}`] as const)
        : (["nunca", "Ainda não executada"] as const);

  return (
    <div className="app-celula" data-aberto={aberto || undefined}>
      <article className={`app-card${area.ehAlvo ? " app-card-alvo" : ""}${!a.ativo ? " app-card-inativo" : ""}`} {...area.props}>
        <header className="flex items-center gap-3">
          <span className="app-icone" aria-hidden="true">
            <AppWindow className="h-[18px] w-[18px]" />
          </span>
          <a href={link({ tela: "aplicacao", id: a.id })} className="app-nome min-w-0 flex-1 truncate" title={a.nome}>
            {a.nome}
          </a>
          {podeExecutar &&
            (emAndamento ? (
              <button type="button" className="btn-executar inline-flex items-center gap-1.5" onClick={cancelar} disabled={ocupado || !rodada}>
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Cancelar
              </button>
            ) : (
              <button
                type="button"
                className="btn-executar inline-flex items-center gap-1.5"
                title="Executar todas as cargas e recarregar o app"
                onClick={executar}
                disabled={ocupado || !a.ativo || (!a.cargas.length && !a.qlik_app_id)}
              >
                <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
                Executar
              </button>
            ))}
        </header>

        <div className="app-meta">
          {/* o app da Qlik tem a linha inteira: nomes de app costumam ser longos */}
          <p className="app-qlik" data-sem-app={!a.qlik_app_id || undefined} title={a.qlik_app_nome ?? undefined}>
            <LayoutDashboard className="app-qlik-icone" aria-hidden="true" />
            <span className="sr-only">App da Qlik: </span>
            <span className="truncate">{a.qlik_app_id ? a.qlik_app_nome : "Só QVDs, sem app da Qlik"}</span>
          </p>
          <p className="app-meta-linha">
            <span className="app-estado" data-estado={estado} title={estado === "erro" ? textoEstado : undefined}>
              {textoEstado}
            </span>
            {a.agendamento && (
              <span className="app-agenda" title="Agendamento">
                <CalendarClock aria-hidden="true" />
                {descrever(a.agendamento)}
              </span>
            )}
          </p>
        </div>

        <Indicadores aplicacao={a} etapas={etapas} rotulo={emAndamento ? resumoRodada(rodada) : "Tempo e estado de cada carga na última execução"} />

        <footer className="app-rodape">
          <button
            type="button"
            className="app-expandir"
            aria-expanded={aberto}
            aria-controls={listaId}
            onClick={() => aoAbrir(aberto ? null : a.id)}
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            {area.ehAlvo && !aberto ? "Solte para pôr no fim" : aberto ? "Recolher" : chips.length ? `Ver ${chips.length} ${chips.length === 1 ? "carga" : "cargas"}` : "Sem cargas"}
          </button>
          <span className="flex min-w-0 items-center gap-1.5">
            {!a.ativo && <span className="tag !ml-0">inativa</span>}
            {status && status !== "sucesso" && <StatusAplicacaoBadge status={status} />}
          </span>
        </footer>

        {aberto && (
          <ul id={listaId} ref={area.lista} className="chips-cargas" aria-label={`Cargas de ${a.nome}`}>
            {chips.map((c, i) => (
              <ChipEnvolto key={c.id} antes={area.indice === i} copiar={area.copiar}>
                <ChipCarga
                  cargaId={c.id}
                  nome={c.nome}
                  status={rodada && !rodada.terminou ? (rodada.cargas?.find((x) => x.carga_id === c.id)?.status ?? c.ultimo_status) : c.ultimo_status}
                  detalhe={c.ultimo_tamanho_bytes ? tamanho(c.ultimo_tamanho_bytes) : null}
                  origemId={a.id}
                  ctx={ctx}
                />
              </ChipEnvolto>
            ))}
            {area.indice === chips.length && <li className="caret-insercao" aria-hidden="true" data-copiar={area.copiar || undefined} />}
            {!chips.length && (
              <li className="chips-vazio">
                <Inbox className="h-4 w-4" aria-hidden="true" />
                {ctx.admin ? "Arraste cargas para cá" : "Nenhuma carga"}
              </li>
            )}
          </ul>
        )}
      </article>
    </div>
  );
}

const ROTULO_ETAPA: Record<Etapa, string> = {
  espera: "aguardando",
  andamento: "em andamento",
  feita: "concluída",
  falha: "com erro",
  cancelada: "cancelada",
};

/**
 * Painel do cartão recolhido: nº de cargas, volume publicado e duração da última rodada completa,
 * e embaixo uma coluna por carga, na ordem de execução (altura = tempo da última execução com
 * sucesso, cor = estado na rodada) e, no fim, o reload do app.
 */
// Quais cards estão com o gráfico expandido: preferência do navegador, por aplicação.
const CHAVE_GRAFICOS = "lurkqvd.quadro.graficos";

function graficosExpandidos(): Set<number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_GRAFICOS) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);
  } catch {
    return new Set();
  }
}

function useGraficoExpandido(appId: number): [boolean, () => void] {
  const [expandido, setExpandido] = useState(() => graficosExpandidos().has(appId));
  const alternar = () => {
    const novo = !expandido;
    const ids = graficosExpandidos();
    if (novo) ids.add(appId);
    else ids.delete(appId);
    try {
      localStorage.setItem(CHAVE_GRAFICOS, JSON.stringify([...ids]));
    } catch {
      // sem localStorage (modo privado): vale só nesta tela
    }
    setExpandido(novo);
  };
  return [expandido, alternar];
}

// Recolhido, o gráfico é uma fita fina (uma faixa por carga, na cor da etapa); expandido, cada faixa
// sobe até a coluna do tempo. Os rótulos dos números saem para dar lugar a ela: a altura do card não muda.
function Indicadores({ aplicacao: a, etapas, rotulo }: { aplicacao: Aplicacao; etapas: { cargas: Etapa[]; reload: Etapa | null }; rotulo: string }) {
  const [foco, setFoco] = useState<number | null>(null);
  const [grafico, alternarGrafico] = useGraficoExpandido(a.id);
  const volume = a.cargas.reduce((s, c) => s + (c.ultimo_tamanho_bytes ?? 0), 0);
  const comErro = etapas.cargas.filter((e) => e === "falha").length;

  const colunas = [
    ...a.cargas.map((c, i) => ({ chave: `c${c.id}`, nome: c.nome, seg: c.ultima_duracao || null, etapa: etapas.cargas[i] ?? "espera", app: false })),
    ...(etapas.reload ? [{ chave: "app", nome: a.qlik_app_nome ?? "Reload do app", seg: a.ultimo_reload_seg || null, etapa: etapas.reload, app: true }] : []),
  ];
  const maior = Math.max(0, ...colunas.map((c) => c.seg ?? 0));
  const focada = foco != null ? colunas[foco] : null;

  return (
    <div className="app-kpis" data-grafico={grafico || undefined}>
      <div className="app-kpis-linha">
        <dl className="app-kpi">
          <dt>Cargas</dt>
          <dd>
            <span>
              {a.cargas.length}
              <span className="app-kpi-unidade"> {a.cargas.length === 1 ? "carga" : "cargas"}</span>
            </span>
            {comErro > 0 && <span className="app-kpi-alerta">{comErro} com erro</span>}
          </dd>
        </dl>
        <dl className="app-kpi">
          <dt>Volume</dt>
          <dd>{volume ? tamanho(volume) : "—"}</dd>
        </dl>
        <dl className="app-kpi" title="Da primeira carga ao fim do reload, na última execução completa">
          <dt>Duração</dt>
          <dd>{a.ultimo_sucesso_seg != null ? tempo(a.ultimo_sucesso_seg) : "—"}</dd>
        </dl>
      </div>

      {colunas.length > 0 && (
        <button
          type="button"
          className="app-grafico-alternar"
          aria-pressed={grafico}
          aria-controls={`grafico-app-${a.id}`}
          aria-label={grafico ? "Recolher o gráfico" : "Expandir o gráfico do tempo por carga"}
          title={grafico ? "Recolher o gráfico" : "Tempo de cada carga"}
          onClick={alternarGrafico}
        >
          <ChartNoAxesColumn size={14} strokeWidth={2.2} />
        </button>
      )}

      {colunas.length > 0 ? (
        <div
          id={`grafico-app-${a.id}`}
          className="app-colunas"
          role="img"
          aria-label={rotulo}
          onMouseLeave={() => setFoco(null)}
          onClick={grafico ? undefined : alternarGrafico}
        >
          {colunas.map((c, i) => {
            const altura = c.seg && maior ? `${Math.max(14, (c.seg / maior) * 100)}%` : c.etapa === "andamento" ? "45%" : undefined;
            return (
              <span
                key={c.chave}
                className={`app-coluna-alvo${c.app ? " app-coluna-app" : ""}`}
                data-foco={foco === i || undefined}
                onMouseEnter={() => setFoco(i)}
              >
                <span
                  className={`app-coluna trecho-${c.etapa}`}
                  style={{ "--i": i, ...(altura ? { "--h": altura } : {}) } as React.CSSProperties}
                />
              </span>
            );
          })}
          {focada && (
            <span className="app-mini-dica" role="status">
              <span className="font-mono">{focada.app ? `App · ${focada.nome}` : focada.nome}</span>
              <span className="opacity-70">{ROTULO_ETAPA[focada.etapa]}</span>
              <b>{focada.seg ? tempo(focada.seg) : "—"}</b>
            </span>
          )}
        </div>
      ) : (
        <div className="app-colunas app-colunas-vazio" aria-hidden="true" />
      )}
    </div>
  );
}

function ChipEnvolto({ antes, copiar, children }: { antes: boolean; copiar: boolean; children: React.ReactNode }) {
  return (
    <>
      {antes && <li className="caret-insercao" aria-hidden="true" data-copiar={copiar || undefined} />}
      {children}
    </>
  );
}

function ChipCarga({
  cargaId,
  nome,
  status,
  detalhe,
  origemId,
  ctx,
}: {
  cargaId: number;
  nome: string;
  status: StatusExecucao | null;
  detalhe: string | null;
  origemId: number | null;
  ctx: Ctx;
}) {
  const [menu, setMenu] = useState(false);
  const arrastando = ctx.arrasto?.cargaId === cargaId && ctx.arrasto?.origemId === origemId;
  const apagado = !ctx.casa(nome);
  const outras = ctx.apps.filter((a) => a.id !== origemId);

  return (
    <li
      data-chip
      className={`chip-carga${arrastando ? " chip-arrastando" : ""}${apagado ? " chip-apagado" : ""}`}
      draggable={ctx.admin}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(cargaId));
        e.dataTransfer.effectAllowed = "copyMove";
        ctx.setArrasto({ cargaId, origemId });
      }}
      onDragEnd={() => {
        ctx.setArrasto(null);
        ctx.setAlvo(null);
      }}
    >
      {ctx.admin && <GripVertical className="chip-alca h-3.5 w-3.5" aria-hidden="true" />}
      <span className={`ponto-status !mt-0 ponto-${status ?? "nunca"}`} aria-hidden="true" />
      <a href={link({ tela: "carga", id: cargaId })} className="chip-nome" draggable={false} title={nome}>
        {nome}
      </a>
      {detalhe && <span className="chip-detalhe">{detalhe}</span>}
      {ctx.admin && (
        <span className="relative">
          <button
            type="button"
            className="chip-menu-btn"
            aria-label={`Ações de ${nome}`}
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
            onBlur={(e) => !e.currentTarget.parentElement?.contains(e.relatedTarget as Node) && setMenu(false)}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
          {menu && (
            <span className="chip-menu" role="menu" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setMenu(false)}>
              {outras.map((a) => (
                <button key={`m${a.id}`} type="button" role="menuitem" onClick={() => (setMenu(false), ctx.mover(cargaId, origemId, a.id, false, null))}>
                  Mover para {a.nome}
                </button>
              ))}
              {origemId != null &&
                outras.map((a) => (
                  <button key={`c${a.id}`} type="button" role="menuitem" onClick={() => (setMenu(false), ctx.mover(cargaId, origemId, a.id, true, null))}>
                    <Copy className="h-3 w-3" /> Copiar para {a.nome}
                  </button>
                ))}
              {origemId != null && (
                <button type="button" role="menuitem" onClick={() => (setMenu(false), ctx.mover(cargaId, origemId, null, false, null))}>
                  Tirar desta aplicação
                </button>
              )}
              {!outras.length && origemId == null && <span className="px-3 py-2 text-muted-foreground">Crie uma aplicação primeiro</span>}
            </span>
          )}
        </span>
      )}
    </li>
  );
}

/** Coluna fixa à esquerda: cargas ainda sem aplicação, prontas para arrastar (e área para tirar de uma). */
function SemAplicacao({ cargas, total, ctx }: { cargas: CargaResumo[]; total: number; ctx: Ctx }) {
  const area = useAreaSoltar(null, ctx);
  const tirando = ctx.admin && ctx.arrasto?.origemId != null;
  return (
    <aside className={`sem-app${area.ehAlvo ? " sem-app-alvo" : ""}${tirando ? " sem-app-receber" : ""}`} {...area.props} aria-labelledby={SEM_APP}>
      <header className="sem-app-topo">
        <h2 id={SEM_APP}>Sem aplicação</h2>
        <span className="sem-app-total">{cargas.length < total ? `${cargas.length} de ${total}` : total}</span>
      </header>
      <p className="sem-app-dica">
        {tirando ? "Solte aqui para tirar da aplicação" : ctx.admin && cargas.length ? "Arraste para uma aplicação" : " "}
      </p>
      {cargas.length ? (
        <ul ref={area.lista} className="chips-cargas sem-app-lista">
          {cargas.map((c) => (
            <ChipCarga key={c.id} cargaId={c.id} nome={c.nome} status={c.ultimo_status} detalhe={c.ultimo_tamanho_bytes ? tamanho(c.ultimo_tamanho_bytes) : null} origemId={null} ctx={ctx} />
          ))}
        </ul>
      ) : (
        <div className="sem-app-vazio">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          <span>{total ? "Nenhuma com esse nome" : "Todas as cargas já estão em alguma aplicação"}</span>
        </div>
      )}
    </aside>
  );
}

/** Aplica o mover na lista local (para a tela responder na hora, antes da API). */
function moverLocal(
  lista: Aplicacao[],
  cargaId: number,
  origemId: number | null,
  destinoId: number | null,
  copiar: boolean,
  posicao: number | null,
  porId: Map<number, CargaResumo>,
): Aplicacao[] {
  const original = lista.flatMap((a) => a.cargas).find((c) => c.id === cargaId);
  const c = porId.get(cargaId);
  const item = original ?? {
    id: cargaId,
    nome: c?.nome ?? "",
    ativo: c?.ativo ?? true,
    ordem: 0,
    ultimo_status: c?.ultimo_status ?? null,
    ultima_execucao_id: c?.ultima_execucao_id ?? null,
    ultima_finalizacao: c?.ultima_finalizacao ?? null,
    ultimo_tamanho_bytes: c?.ultimo_tamanho_bytes ?? null,
    ultima_duracao: null,
  };
  return lista.map((a) => {
    let cs = a.cargas;
    if (a.id === origemId && !copiar) cs = cs.filter((x) => x.id !== cargaId);
    if (a.id === destinoId) {
      cs = cs.filter((x) => x.id !== cargaId);
      const pos = posicao == null ? cs.length : Math.min(posicao, cs.length);
      cs = [...cs.slice(0, pos), item, ...cs.slice(pos)];
    }
    return cs === a.cargas ? a : { ...a, cargas: cs };
  });
}

