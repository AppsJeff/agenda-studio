/* ==========================================================
   AGENDA STUDIO — Mousik
   Cada compromisso tem uma lista de "participantes".
   Só quem está na lista consegue ver o compromisso.
   A Vanessa (secretária) entra automaticamente em todos.
   ========================================================== */

const PESSOAS = [
  { chave: "jeferson", nome: "Jeferson", cor: "#F3F3F1" },
  { chave: "john",      nome: "John",      cor: "#C4C4C0" },
  { chave: "umberto",  nome: "Umberto",  cor: "#9A9A96" },
  // Moderadores: veem TODOS os compromissos e têm o Painel.
  // A Vanessa ainda entra automaticamente em todo compromisso (sempre: true).
  { chave: "vanessa",   nome: "Vanessa",   cor: "#6E6E6A", sempre: true, moderador: true },
  { chave: "gustavo",   nome: "Gustavo",   cor: "#8A8A86", moderador: true },
];
const PESSOA = Object.fromEntries(PESSOAS.map((p) => [p.chave, p]));
const MARCAVEIS = PESSOAS.filter((p) => !p.moderador); // os que podem ser marcados um a um
const ehModerador = (k) => !!PESSOA[k]?.moderador;

// Tipos de compromisso (só a Reunião Externa pede endereço)
const TIPOS = [
  { id: "externa",  nome: "Reunião Externa", endereco: true },
  { id: "online",   nome: "Reunião Online", link: true },
  { id: "studio",   nome: "Reunião Studio" },
  { id: "producao", nome: "Produção" },
  { id: "voz",      nome: "Voz" },
  { id: "comite",   nome: "Comitê Mousik" },
];
// Situação do compromisso (obrigatória)
const STATUS = [
  { id: "confirmado",  nome: "Confirmado" },
  { id: "a_confirmar", nome: "A confirmar" },
];
const statusDe = (e) => (e.status === "confirmado" ? "confirmado" : "a_confirmar");
const statusTag = (e) => statusDe(e) === "confirmado"
  ? `<span class="st st-ok">✓ Confirmado</span>`
  : `<span class="st st-pend">◷ A confirmar</span>`;

const TIPO = Object.fromEntries(TIPOS.map((t) => [t.id, t]));
const nomeTipo = (e) => TIPO[e.tipo]?.nome || "";
const tituloDe = (e) => e.titulo || nomeTipo(e) || "Compromisso";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro"];

const TITULOS = {
  semana: ["Semana", "Compromissos da semana"],
  mes: ["Calendário", "Calendário do mês"],
  proximos: ["Próximos", "Próximos compromissos"],
  painel: ["Painel", "Agenda de todo mundo na semana"],
  contatos: ["Histórico de contatos", "Com quem nos reunimos e sobre o quê"],
};

const DEMO = typeof firebaseConfig === "undefined" || String(firebaseConfig.apiKey).includes("COLE");

/* ----- Carregamento: se demorar ou faltar internet, avisa e oferece "Tentar de novo" ----- */
function carregou() {
  clearTimeout(window.__avisoLento);
  const l = document.getElementById("loading");
  if (l) l.classList.add("hidden");
}
function avisoCarregamento(msg) {
  const m = document.getElementById("loading-msg");
  if (m) m.textContent = msg;
  const b = document.getElementById("loading-retry");
  if (b) b.classList.remove("hidden");
  const sp = document.querySelector(".spinner");
  if (sp) sp.style.visibility = "hidden";
}
window.__avisoLento = setTimeout(() => avisoCarregamento(
  navigator.onLine === false
    ? "Sem internet. Confira o Wi-Fi ou os dados móveis e toque em Tentar de novo."
    : "Está demorando mais que o normal. Confira a internet e toque em Tentar de novo."), 12000);
if (!DEMO && typeof firebase === "undefined") {
  // Os arquivos do Firebase não carregaram (internet fraca ou bloqueada)
  avisoCarregamento("Não foi possível conectar. Confira a internet e toque em Tentar de novo.");
  throw new Error("Firebase não carregou");
}

let state = {
  me: null,            // chave da pessoa logada
  email: "",
  tab: "semana",
  eventos: [],         // compromissos que eu posso ver
  ocupados: [],        // horários ocupados de todos (sem detalhes)
  nomes: [],           // contatos e assuntos já usados pela equipe
  rep: { modo: "nao", ate: "", dias: [] }, // repetição do compromisso novo
  escopo: "este",      // ao editar um que se repete: "este" ou "proximos"
  rel: { ano: String(new Date().getFullYear()), mes: "", equipe: "", modo: "pessoa", aberto: "", busca: "" },
  semanaRef: new Date(),
  mesRef: new Date(),
  filtro: "",          // chave de pessoa ou ""
  filtroStatus: "",    // "", "confirmado" ou "a_confirmar"
  editingId: null,
  draftPessoas: new Set(),
};

/* ---------------------- UTILITÁRIOS ---------------------- */

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const inicioSemana = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const dow = (x.getDay() + 6) % 7; return addDays(x, -dow); };
const hojeStr = () => ymd(new Date());
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dataBonita = (s) => { const d = parseYmd(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };

function ordenar(lista) {
  return [...lista].sort((a, b) => (a.data + (a.inicio || "99")).localeCompare(b.data + (b.inicio || "99")));
}
function visiveis() {
  let lista = state.filtro ? state.eventos.filter((e) => e.participantes.includes(state.filtro)) : state.eventos;
  if (state.filtroStatus) lista = lista.filter((e) => statusDe(e) === state.filtroStatus);
  return ordenar(lista);
}
// Horários em que outras pessoas estão ocupadas em compromissos que eu NÃO vejo
function ocupadosDoDia(dataStr, soPessoas) {
  const meus = new Set(state.eventos.map((e) => e.id));
  return state.ocupados
    .filter((o) => o.data === dataStr && !meus.has(o.id))
    .map((o) => ({ ...o, pessoas: (o.pessoas || []).filter((k) => PESSOA[k] && k !== state.me && (!soPessoas || soPessoas.includes(k))) }))
    .filter((o) => o.pessoas.length)
    .sort((a, b) => (a.inicio || "99").localeCompare(b.inicio || "99"));
}
const nomesDe = (lista) => {
  const n = lista.map((k) => PESSOA[k].nome);
  return n.length > 1 ? n.slice(0, -1).join(", ") + " e " + n[n.length - 1] : n[0];
};
function horarioOcupado(o) {
  if (!o.inicio) return "o dia todo";
  return o.fim ? `${o.inicio}–${o.fim}` : `a partir de ${o.inicio}`;
}
function barraOcupado(o) {
  const plural = o.pessoas.length > 1;
  return `<div class="busy"><span class="busy-ico">🔒</span><span><b>${nomesDe(o.pessoas)}</b> · ${plural ? "ocupados" : "ocupado"} ${horarioOcupado(o)}</span></div>`;
}

function doDia(dataStr) { return visiveis().filter((e) => e.data === dataStr); }
// Nomes (contatos e assuntos): "Sony Music", "sony  music" e "Sony Música" viram a mesma chave
function chaveNome(n) {
  return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}
function limparNome(n) { return String(n || "").replace(/\s+/g, " ").trim().slice(0, 80); }
// Devolve a grafia já cadastrada (se existir) para não duplicar
function nomeOficial(tipo, n) {
  const k = chaveNome(n);
  const achado = state.nomes.find((x) => x.tipo === tipo && chaveNome(x.nome) === k);
  return achado ? achado.nome : limparNome(n);
}

// O que os outros veem de um compromisso: só data, horário e quem (a Vanessa não entra)
function resumoOcupado(e) {
  return {
    data: e.data,
    inicio: e.inicio || "",
    fim: e.fim || "",
    pessoas: (e.participantes || []).filter((k) => PESSOA[k] && !PESSOA[k]?.moderador).sort(),
  };
}
function ehTodos(e) { return MARCAVEIS.every((p) => e.participantes.includes(p.chave)); }

/* ---------------------- CAMADA DE DADOS ---------------------- */

let store;

if (DEMO) {
  // Dados de exemplo, só em memória
  const seg = inicioSemana(new Date());
  let demoData = [
    { id: "d1", status: "confirmado", tipo: "comite", titulo: "Pauta da semana", data: ymd(seg), inicio: "10:00", fim: "11:00", obs: "", participantes: ["jeferson", "john", "umberto", "vanessa"] },
    { id: "d2", status: "confirmado", tipo: "voz", com: ["Guga Nandes"], titulo: "Gravação de voz", data: ymd(addDays(seg, 1)), inicio: "14:00", fim: "18:00", obs: "Levar as guias", participantes: ["jeferson", "vanessa"] },
    { id: "d3", status: "a_confirmar", tipo: "producao", titulo: "Mix do single", data: ymd(addDays(seg, 2)), inicio: "15:00", fim: "", obs: "", participantes: ["john", "vanessa"] },
    { id: "d4", status: "a_confirmar", tipo: "online", link: "https://meet.google.com/abc-defg-hij", com: ["Distribuidora Onerpm"], titulo: "Lançamento do single", data: ymd(addDays(seg, 3)), inicio: "11:30", fim: "12:30", obs: "", participantes: ["umberto", "vanessa"] },
    { id: "d5", status: "confirmado", tipo: "externa", com: ["Rádio FM O Dia"], titulo: "Lançamento do single", endereco: "Endereço de exemplo, 123 — Centro", data: ymd(addDays(seg, 4)), inicio: "09:00", fim: "12:00", obs: "", participantes: ["jeferson", "umberto", "vanessa"] },
    // Exemplos já concluídos (para a aba Contatos)
    { id: "p1", status: "confirmado", tipo: "studio", com: ["Guga Nandes"], titulo: "Repertório do EP", data: ymd(addDays(seg, -40)), inicio: "15:00", fim: "16:00", obs: "", participantes: ["jeferson", "vanessa"] },
    { id: "p2", status: "confirmado", tipo: "online", com: ["Distribuidora Onerpm"], titulo: "Lançamento do single", data: ymd(addDays(seg, -25)), inicio: "10:00", fim: "11:00", obs: "", participantes: ["jeferson", "umberto", "vanessa"] },
    { id: "p3", status: "confirmado", tipo: "voz", com: ["Guga Nandes"], titulo: "Gravação de voz", data: ymd(addDays(seg, -12)), inicio: "14:00", fim: "18:00", obs: "", participantes: ["jeferson", "vanessa"] },
    { id: "p4", status: "confirmado", tipo: "externa", com: ["Rádio FM O Dia", "Guga Nandes"], titulo: "Divulgação", endereco: "Endereço de exemplo, 123 — Centro", data: ymd(addDays(seg, -5)), inicio: "09:00", fim: "10:00", obs: "", participantes: ["jeferson", "john", "vanessa"] },
  ];
  let ouvinte = null, ouvinteOc = null;
  const emitir = () => {
    if (ouvinte) ouvinte(demoData.filter((e) => ehModerador(state.me) || e.participantes.includes(state.me)));
    if (ouvinteOc) ouvinteOc(demoData.map((e) => ({ id: e.id, ...resumoOcupado(e) })));
  };
  let demoNomes = [
    { tipo: "contato", nome: "Guga Nandes" }, { tipo: "contato", nome: "Rádio FM O Dia" },
    { tipo: "contato", nome: "Distribuidora Onerpm" }, { tipo: "assunto", nome: "Gravação de voz" },
    { tipo: "assunto", nome: "Lançamento do single" }, { tipo: "assunto", nome: "Pauta da semana" },
  ];
  let ouvinteNomes = null;
  store = {
    listenNomes(cb) { ouvinteNomes = cb; cb(demoNomes); },
    async addNome(tipo, nome) {
      if (demoNomes.some((x) => x.tipo === tipo && chaveNome(x.nome) === chaveNome(nome))) return;
      demoNomes = [...demoNomes, { tipo, nome }]; ouvinteNomes && ouvinteNomes(demoNomes);
    },
    listen(cb, cbOc) { ouvinte = cb; ouvinteOc = cbOc; emitir(); },
    async save(id, data) {
      if (id) demoData = demoData.map((e) => (e.id === id ? { ...e, ...data } : e));
      else demoData.push({ id: "d" + Date.now(), ...data });
      emitir();
    },
    async remove(id) { demoData = demoData.filter((e) => e.id !== id); emitir(); },
    async saveMany(itens) {
      itens.forEach(({ id, data }, i) => {
        if (id) demoData = demoData.map((e) => (e.id === id ? { ...e, ...data } : e));
        else demoData.push({ id: "d" + Date.now() + "_" + i, ...data });
      });
      emitir();
    },
    async removeMany(ids) { demoData = demoData.filter((e) => !ids.includes(e.id)); emitir(); },
    sincronizarOcupado() {},
    stop() {},
  };
} else {
  firebase.initializeApp(firebaseConfig);
  var auth = firebase.auth();
  auth.languageCode = "pt"; // e-mails do Firebase em português
  // Continua logado neste aparelho até tocar em "Trocar usuário"
  auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
  var db = firebase.firestore();
  let unsub = null, unsubOc = null, unsubNomes = null;
  const jaSincronizados = new Set();
  store = {
    listenNomes(cb) {
      if (unsubNomes) unsubNomes();
      unsubNomes = db.collection("nomes").onSnapshot((snap) => cb(snap.docs.map((d) => d.data())),
        (err) => console.error("nomes:", err));
    },
    async addNome(tipo, nome) {
      const k = chaveNome(nome);
      if (!k || state.nomes.some((x) => x.tipo === tipo && chaveNome(x.nome) === k)) return;
      await db.collection("nomes").doc(`${tipo}__${k}`).set({ tipo, nome }).catch((e) => console.warn("nome", e.message));
    },
    listen(cb, cbOc) {
      this.stop();
      // Moderadores (Vanessa e Gustavo) veem todos; os outros, só onde estão marcados
      const consulta = ehModerador(state.me)
        ? db.collection("compromissos")
        : db.collection("compromissos").where("participantes", "array-contains", state.me);
      unsub = consulta
        .onSnapshot((snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
          (err) => { console.error(err); alert("Erro ao carregar a agenda: " + err.message); });
      // "Ocupado": só data, horário e quem — sem nenhum detalhe do compromisso
      const desde = ymd(addDays(new Date(), -60));
      unsubOc = db.collection("ocupado").where("data", ">=", desde)
        .onSnapshot((snap) => cbOc(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
          (err) => console.error("ocupado:", err));
    },
    async save(id, data) {
      const meta = { atualizadoPor: PESSOA[state.me].nome, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() };
      const ref = id ? db.collection("compromissos").doc(id) : db.collection("compromissos").doc();
      const lote = db.batch();
      if (id) lote.update(ref, { ...data, ...meta });
      else lote.set(ref, { ...data, ...meta, criadoPor: PESSOA[state.me].nome, criadoEm: firebase.firestore.FieldValue.serverTimestamp() });
      lote.set(db.collection("ocupado").doc(ref.id), resumoOcupado(data));
      await lote.commit();
    },
    async remove(id) {
      const lote = db.batch();
      lote.delete(db.collection("compromissos").doc(id));
      lote.delete(db.collection("ocupado").doc(id));
      await lote.commit();
    },
    // Vários de uma vez (compromissos que se repetem). Tudo ou nada.
    async saveMany(itens) {
      const quem = PESSOA[state.me].nome;
      const agora = firebase.firestore.FieldValue.serverTimestamp();
      const lote = db.batch();
      itens.forEach(({ id, data }) => {
        const ref = id ? db.collection("compromissos").doc(id) : db.collection("compromissos").doc();
        if (id) lote.update(ref, { ...data, atualizadoPor: quem, atualizadoEm: agora });
        else lote.set(ref, { ...data, criadoPor: quem, criadoEm: agora, atualizadoPor: quem, atualizadoEm: agora });
        lote.set(db.collection("ocupado").doc(ref.id), resumoOcupado(data));
      });
      await lote.commit();
    },
    async removeMany(ids) {
      const lote = db.batch();
      ids.forEach((id) => {
        lote.delete(db.collection("compromissos").doc(id));
        lote.delete(db.collection("ocupado").doc(id));
      });
      await lote.commit();
    },
    // Compromissos antigos (de antes do "ocupado") ganham sua barra automaticamente
    sincronizarOcupado(eventos, ocupados) {
      const mapa = new Map(ocupados.map((o) => [o.id, o]));
      eventos.forEach((e) => {
        const r = resumoOcupado(e);
        const o = mapa.get(e.id);
        const igual = o && o.data === r.data && o.inicio === r.inicio && o.fim === r.fim &&
          o.pessoas.join() === r.pessoas.join();
        if (igual || jaSincronizados.has(e.id) || typeof e.data !== "string") return;
        jaSincronizados.add(e.id);
        db.collection("ocupado").doc(e.id).set(r).catch((err) => console.warn("ocupado", e.id, err.message));
      });
    },
    stop() {
      if (unsub) unsub();
      if (unsubOc) unsubOc();
      if (unsubNomes) unsubNomes();
      unsub = unsubOc = unsubNomes = null;
    },
  };
}

/* ---------------------- LOGIN / TROCAR USUÁRIO ---------------------- */
// Toca no nome, digita a senha. "Trocar usuário" sai da conta e volta para os nomes.

const EMAIL_DE = (typeof EMAILS !== "undefined" && EMAILS) || {};
let erroPendente = "";

function mostrarQuem() {
  carregou();
  store.stop();
  state.me = null;
  state.eventos = [];
  state.ocupados = [];
  state.carregouEv = state.carregouOc = false;
  document.getElementById("app").classList.add("hidden");
  document.getElementById("login-screen").classList.remove("hidden");
  document.getElementById("login-error").className = "login-error";
  document.getElementById("login-error").textContent = erroPendente;
  erroPendente = "";
  document.getElementById("login-step-quem").classList.remove("hidden");
  document.getElementById("login-step-senha").classList.add("hidden");
  document.getElementById("login-people").innerHTML = PESSOAS.map((p) => `
    <button class="person-card" data-pessoa="${p.chave}" style="--c:${p.cor}">
      <span class="avatar">${p.nome[0]}</span>
      <span class="person-name">${p.nome}</span>
    </button>`).join("");
}

document.getElementById("login-people").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-pessoa]");
  if (!b) return;
  const chave = b.dataset.pessoa;
  if (DEMO) return entrarComo(chave); // na prévia não pede senha
  const p = PESSOA[chave];
  document.getElementById("login-chosen").innerHTML =
    `<span class="avatar" style="--c:${p.cor}">${p.nome[0]}</span><span>${p.nome}</span>`;
  const emailEl = document.getElementById("login-email");
  emailEl.value = EMAIL_DE[chave] || "";
  // E-mail aparece já preenchido (só leitura): assim o iPhone/iPad oferece
  // "Salvar senha" nas Chaves do iCloud e preenche sozinho com Face ID nas próximas vezes
  emailEl.classList.remove("hidden");
  emailEl.readOnly = !!EMAIL_DE[chave];
  document.getElementById("login-password").value = "";
  ocultarSenha();
  document.getElementById("login-step-quem").classList.add("hidden");
  document.getElementById("login-step-senha").classList.remove("hidden");
  document.getElementById("login-error").textContent = "";
  (EMAIL_DE[chave] ? document.getElementById("login-password") : emailEl).focus();
});

// "Esqueci / criar minha senha": o Firebase manda um e-mail com link para a pessoa criar a senha
document.getElementById("reset-btn").addEventListener("click", async () => {
  const msg = document.getElementById("login-error");
  const email = document.getElementById("login-email").value.trim();
  msg.className = "login-error";
  if (!email) {
    document.getElementById("login-email").classList.remove("hidden");
    msg.textContent = "Digite seu e-mail e toque de novo em “Esqueci / criar minha senha”.";
    return;
  }
  if (DEMO) { msg.className = "login-error ok"; msg.textContent = "Na prévia não envia e-mail."; return; }
  try {
    await auth.sendPasswordResetEmail(email);
    msg.className = "login-error ok";
    msg.textContent = `Pronto! Enviamos um e-mail para ${email} com o link para criar sua senha. Veja também a caixa de spam.`;
  } catch (err) {
    console.error(err);
    msg.textContent = err.code === "auth/invalid-email"
      ? "Esse e-mail não parece certo. Confira e tente de novo."
      : "Não foi possível enviar o e-mail agora. Confira o endereço ou fale com o Jeferson.";
  }
});

// Botão "Mostrar / Ocultar" a senha
function ocultarSenha() {
  document.getElementById("login-password").type = "password";
  const b = document.getElementById("toggle-pass");
  b.textContent = "Mostrar";
  b.setAttribute("aria-label", "Mostrar senha");
}
document.getElementById("toggle-pass").addEventListener("click", () => {
  const campo = document.getElementById("login-password");
  const b = document.getElementById("toggle-pass");
  const mostrar = campo.type === "password";
  campo.type = mostrar ? "text" : "password";
  b.textContent = mostrar ? "Ocultar" : "Mostrar";
  b.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
  campo.focus();
});

document.getElementById("login-back").addEventListener("click", () => {
  document.getElementById("login-error").textContent = "";
  document.getElementById("login-step-quem").classList.remove("hidden");
  document.getElementById("login-step-senha").classList.add("hidden");
});

function sincronizar() {
  if (state.carregouEv && state.carregouOc) store.sincronizarOcupado(state.eventos, state.ocupados);
}

function entrarComo(chave, uid, dadosMembro) {
  carregou();
  if (!PESSOA[chave]) return mostrarQuem();
  state.me = chave;
  state.uid = uid || "";
  state.icalToken = (dadosMembro && dadosMembro.icalToken) || "";
  state.filtro = "";
  const ehVanessa = !!ehModerador(chave);
  document.getElementById("nav-painel").classList.toggle("hidden", !ehVanessa);
  state.tab = ehVanessa ? "painel" : "semana";
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));
  document.getElementById("login-screen").classList.add("hidden");
  document.getElementById("app").classList.remove("hidden");
  document.getElementById("me-label").textContent = PESSOA[chave].nome;
  store.listenNomes((lista) => { state.nomes = lista; if (state.tab === "contatos") render(); });
  store.listen(
    (lista) => { state.eventos = lista; state.carregouEv = true; sincronizar(); render(); },
    (lista) => { state.ocupados = lista; state.carregouOc = true; sincronizar(); render(); }
  );
}

if (DEMO) {
  document.getElementById("demo-banner").classList.remove("hidden");
  document.getElementById("switch-btn").addEventListener("click", mostrarQuem);
  window.addEventListener("DOMContentLoaded", mostrarQuem);
} else {
  document.getElementById("login-step-senha").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const pass = document.getElementById("login-password").value;
    const errEl = document.getElementById("login-error");
    errEl.className = "login-error";
    errEl.textContent = "";
    if (!email || !pass) { errEl.textContent = "Preencha e-mail e senha."; return; }
    auth.signInWithEmailAndPassword(email, pass).catch((err) => {
      errEl.textContent = "E-mail ou senha incorretos.";
      console.error(err);
    });
  });
  document.getElementById("switch-btn").addEventListener("click", () => auth.signOut());

  auth.onAuthStateChanged(async (user) => {
    if (!user) return mostrarQuem();
    let doc;
    try {
      doc = await db.collection("membro").doc(user.uid).get();
    } catch (err) {
      // Falha de conexão: NÃO desloga; só avisa para tentar de novo
      console.error(err);
      avisoCarregamento("Não foi possível conectar à agenda. Confira a internet e toque em Tentar de novo.");
      return;
    }
    const chave = doc.exists ? doc.data().chave : null;
    if (!chave || !PESSOA[chave]) {
      erroPendente = "Esse usuário ainda não foi cadastrado na agenda (coleção membro).";
      await auth.signOut();
      return;
    }
    entrarComo(chave, user.uid, doc.data());
  });
}

/* ---------------------- NAVEGAÇÃO ---------------------- */


document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.tab = btn.dataset.tab;
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b === btn));
    render();
  });
});

/* ---------------------- RENDER ---------------------- */

function render() {
  const [eyebrow, title] = TITULOS[state.tab];
  document.getElementById("tab-eyebrow").textContent = eyebrow;
  document.getElementById("tab-title").textContent = title;
  const c = document.getElementById("content");
  if (state.tab === "painel") c.innerHTML = renderPainel();
  if (state.tab === "semana") c.innerHTML = renderFiltro() + renderSemana();
  if (state.tab === "mes") c.innerHTML = renderFiltro() + renderMes();
  if (state.tab === "proximos") c.innerHTML = renderFiltro() + renderProximos();
  if (state.tab === "contatos") c.innerHTML = renderHistorico();
}

function renderFiltro() {
  // Só faz sentido filtrar por pessoas que aparecem nos meus compromissos
  const opcoes = MARCAVEIS.map((p) =>
    `<button class="chip ${state.filtro === p.chave ? "on" : ""}" data-filtro="${p.chave}" style="--c:${p.cor}">${p.nome}</button>`).join("");
  return `<div class="filter-bar chip-row">
    <button class="chip ${state.filtro === "" ? "on" : ""}" data-filtro="" style="--c:#F3F3F1">Todos</button>
    ${opcoes}
  </div>
  <div class="filter-bar chip-row status-filter">
    <button class="chip ${state.filtroStatus === "" ? "on" : ""}" data-fstatus="" style="--c:#F3F3F1">Todas as situações</button>
    <button class="chip ${state.filtroStatus === "confirmado" ? "on" : ""}" data-fstatus="confirmado" style="--c:#F3F3F1">✓ Confirmados</button>
    <button class="chip ${state.filtroStatus === "a_confirmar" ? "on" : ""}" data-fstatus="a_confirmar" style="--c:#B4B4AF">◷ A confirmar</button>
  </div>`;
}

function pessoasChips(e) {
  if (ehTodos(e)) return `<span class="pill pill-todos">Todos</span>`;
  return e.participantes
    .filter((k) => PESSOA[k] && !PESSOA[k]?.moderador)
    .map((k) => `<span class="pill" style="color:${PESSOA[k].cor};border:1px solid ${PESSOA[k].cor}55">${PESSOA[k].nome}</span>`)
    .join("");
}

function horario(e) {
  if (!e.inicio) return "Dia todo";
  return e.fim ? `${e.inicio} – ${e.fim}` : e.inicio;
}

const comDe = (e) => (Array.isArray(e.com) ? e.com.filter(Boolean) : []);

// Só aceita links http/https (evita links estranhos)
function linkSeguro(l) {
  if (!l) return "";
  let u = String(l).trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch (e) { return ""; }
}

function eventCard(e, mostrarData = false) {
  const meu = e.participantes.includes(state.me) && !ehModerador(state.me);
  const end = e.endereco || e.local;
  return `
    <div class="ev-card ${meu ? "mine" : ""} ${statusDe(e) === "a_confirmar" ? "pendente" : ""}" data-ev="${e.id}" role="button" tabindex="0">
      <div class="ev-time">${mostrarData ? `<span class="ev-date">${dataBonita(e.data)}</span>` : ""}${horario(e)}</div>
      <div class="ev-main">
        <div class="tags">${statusTag(e)}${e.serieId ? `<span class="st st-rep">🔁 Repete</span>` : ""}${nomeTipo(e) ? `<span class="tipo-tag">${nomeTipo(e)}</span>` : ""}</div>
        <p class="task-title">${esc(tituloDe(e))}</p>
        ${comDe(e).length ? `<p class="ev-com">👤 ${comDe(e).map(esc).join(" · ")}</p>` : ""}
        ${linkSeguro(e.link) ? `<a class="ev-link" href="${esc(linkSeguro(e.link))}" target="_blank" rel="noopener">🔗 Entrar na reunião</a>` : ""}
        ${end ? `<a class="ev-end" href="https://waze.com/ul?q=${encodeURIComponent(end)}&navigate=yes" target="_blank" rel="noopener">📍 ${esc(end)}</a>` : ""}
        ${e.obs ? `<p class="task-obs">${esc(e.obs)}</p>` : ""}
      </div>
      <div class="ev-side">
        <div class="ev-people">${pessoasChips(e)}</div>
        <span class="task-edit-btn">✎ Editar</span>
      </div>
    </div>`;
}

function renderSemana() {
  const seg = inicioSemana(state.semanaRef);
  const dom = addDays(seg, 6);
  const titulo = seg.getMonth() === dom.getMonth()
    ? `${seg.getDate()} a ${dom.getDate()} de ${MESES[seg.getMonth()]}`
    : `${seg.getDate()} de ${MESES[seg.getMonth()]} a ${dom.getDate()} de ${MESES[dom.getMonth()]}`;
  let html = `
    <div class="cal-header">
      <button class="btn-small" data-nav="sem-prev">‹</button>
      <span class="cal-title">${titulo}</span>
      <button class="btn-small" data-nav="sem-next">›</button>
      <button class="btn-small" data-nav="sem-hoje">Hoje</button>
    </div>`;
  for (let i = 0; i < 7; i++) {
    const d = addDays(seg, i);
    const ds = ymd(d);
    const evs = doDia(ds);
    html += `
      <section class="day-block ${ds === hojeStr() ? "today" : ""}">
        <div class="day-head">
          <span class="day-name">${DIAS[d.getDay()]}</span>
          <span class="day-date">${dataBonita(ds)}</span>
          ${ds === hojeStr() ? `<span class="today-tag">Hoje</span>` : ""}
          <button class="day-add" data-add="${ds}" title="Novo compromisso neste dia">+</button>
        </div>
        ${(() => {
          const busy = ocupadosDoDia(ds, state.filtro ? [state.filtro] : null);
          const itens = [
            ...evs.map((e) => ({ t: e.inicio || "", html: eventCard(e) })),
            ...busy.map((o) => ({ t: o.inicio || "", html: barraOcupado(o) })),
          ].sort((a, b) => a.t.localeCompare(b.t));
          return itens.length ? itens.map((i) => i.html).join("") : `<p class="day-empty">Nenhum compromisso</p>`;
        })()}
      </section>`;
  }
  return html;
}

function renderMes() {
  // Calendário do mês: cada janelinha mostra horário, convidado e assunto
  const ref = state.mesRef;
  const primeiro = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const diasNoMes = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
  const offset = (primeiro.getDay() + 6) % 7; // começa na segunda
  const mesStr = `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
  if (!state.diaSel || !state.diaSel.startsWith(mesStr)) {
    state.diaSel = hojeStr().startsWith(mesStr) ? hojeStr() : `${mesStr}-01`;
  }
  const soPessoas = state.filtro ? [state.filtro] : null;
  let cells = "";
  for (let i = 0; i < offset; i++) cells += `<div class="cal-cell empty"></div>`;
  for (let dia = 1; dia <= diasNoMes; dia++) {
    const ds = `${mesStr}-${pad(dia)}`;
    const evs = doDia(ds);
    const busy = ocupadosDoDia(ds, soPessoas);
    const total = evs.length + busy.length;
    const mostrar = evs.slice(0, 3);
    const vagas = Math.max(0, 3 - mostrar.length);
    const extra = total - mostrar.length - Math.min(busy.length, vagas);
    cells += `
      <div class="cal-cell ${ds === hojeStr() ? "today" : ""} ${ds === state.diaSel ? "sel" : ""} ${total ? "tem" : ""}" data-dia="${ds}">
        <div class="cal-day-num">${dia}${total ? `<span class="cal-qtd">${total}</span>` : ""}</div>
        ${mostrar.map((e) => `
          <button class="cal-ev ${statusDe(e) === "a_confirmar" ? "pendente" : ""}" data-ev="${e.id}">
            <span class="cal-ev-h">${statusDe(e) === "a_confirmar" ? "◷ " : ""}${e.inicio ? e.inicio + (e.fim ? "–" + e.fim : "") : "Dia todo"}</span>
            ${comDe(e).length ? `<span class="cal-ev-c">👤 ${esc(comDe(e).join(", "))}</span>` : ""}
            <span class="cal-ev-a">${esc(e.titulo || nomeTipo(e) || "Compromisso")}</span>
          </button>`).join("")}
        ${busy.slice(0, vagas).map((o) =>
          `<span class="cal-busy">🔒 ${o.inicio || ""} ${o.pessoas.map((k) => PESSOA[k].nome).join(", ")}</span>`).join("")}
        ${extra > 0 ? `<span class="cal-more">+${extra}</span>` : ""}
      </div>`;
  }

  // Lista do dia escolhido (no celular é por aqui que se lê tudo)
  const dSel = parseYmd(state.diaSel);
  const evsSel = doDia(state.diaSel);
  const busySel = ocupadosDoDia(state.diaSel, soPessoas);
  const itensSel = [
    ...evsSel.map((e) => ({ t: e.inicio || "", html: eventCard(e) })),
    ...busySel.map((o) => ({ t: o.inicio || "", html: barraOcupado(o) })),
  ].sort((a, b) => a.t.localeCompare(b.t));

  return `
    <div class="cal-header">
      <button class="btn-small" data-nav="mes-prev" aria-label="Mês anterior">‹</button>
      <span class="cal-title">${MESES[ref.getMonth()]} ${ref.getFullYear()}</span>
      <button class="btn-small" data-nav="mes-next" aria-label="Próximo mês">›</button>
      <button class="btn-small" data-nav="mes-hoje">Hoje</button>
    </div>
    <div class="cal-grid cal-grande">
      ${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
      ${cells}
    </div>
    <section class="day-block cal-dia-sel">
      <div class="day-head">
        <span class="day-name">${DIAS[dSel.getDay()]}</span>
        <span class="day-date">${dataBonita(state.diaSel)}</span>
        ${state.diaSel === hojeStr() ? `<span class="today-tag">Hoje</span>` : ""}
        <button class="day-add" data-add="${state.diaSel}" title="Novo compromisso neste dia">+</button>
      </div>
      ${itensSel.length ? itensSel.map((i) => i.html).join("") : `<p class="day-empty">Nenhum compromisso</p>`}
    </section>`;
}

function renderProximos() {
  const hoje = hojeStr();
  const lista = visiveis().filter((e) => e.data >= hoje);
  if (!lista.length) {
    return `<div class="empty-state"><p>Nenhum compromisso pela frente</p><p>Toque em "+ Novo Compromisso" para marcar.</p></div>`;
  }
  let html = "";
  let ultimo = "";
  lista.forEach((e) => {
    if (e.data !== ultimo) {
      const d = parseYmd(e.data);
      html += `<p class="obras-section-title" style="margin-top:18px">${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}${e.data === hoje ? " · Hoje" : ""}</p>`;
      ultimo = e.data;
    }
    html += eventCard(e);
  });
  return html;
}


/* ---------------------- PAINEL DA VANESSA ---------------------- */
// Semana em grade: um dia por linha, uma coluna para "Todos" e uma para cada pessoa.

function renderPainel() {
  const seg = inicioSemana(state.semanaRef);
  const dom = addDays(seg, 6);
  const todosEvs = ordenar(state.eventos);
  const semana = todosEvs.filter((e) => e.data >= ymd(seg) && e.data <= ymd(dom));
  const colunas = [{ chave: "__todos", nome: "Todos", cor: "#F3F3F1" }, ...MARCAVEIS];
  const daColuna = (e, col) => col.chave === "__todos" ? ehTodos(e) : (!ehTodos(e) && e.participantes.includes(col.chave));

  const resumo = MARCAVEIS.map((p) => {
    const n = semana.filter((e) => e.participantes.includes(p.chave)).length;
    return `<div class="pn-stat" style="--c:${p.cor}"><span class="pn-stat-n">${n}</span><span class="pn-stat-l">${p.nome}</span></div>`;
  }).join("");

  let linhas = "";
  for (let i = 0; i < 7; i++) {
    const d = addDays(seg, i);
    const ds = ymd(d);
    const doDiaTodos = semana.filter((e) => e.data === ds);
    linhas += `<div class="pn-day ${ds === hojeStr() ? "today" : ""}">
        <span class="day-name">${DIAS_CURTOS[d.getDay()]}</span>
        <span class="day-date">${dataBonita(ds)}</span>
        ${ds === hojeStr() ? `<span class="today-tag">Hoje</span>` : ""}
      </div>`;
    colunas.forEach((col) => {
      const evs = doDiaTodos.filter((e) => daColuna(e, col));
      linhas += `<div class="pn-cell ${evs.length ? "" : "vazio"}" data-l="${col.nome}" style="--c:${col.cor}">
          ${evs.map((e) => `<button class="pn-ev ${statusDe(e) === "a_confirmar" ? "pendente" : ""}" data-ev="${e.id}">
              <span class="pn-ev-time">${e.inicio || "Dia todo"}${nomeTipo(e) ? " · " + nomeTipo(e) : ""}</span>
              <span class="pn-ev-title">${esc(tituloDe(e))}</span>
              <span class="pn-ev-st">${statusDe(e) === "confirmado" ? "✓ Confirmado" : "◷ A confirmar"}</span>
            </button>`).join("")}
          <button class="pn-add" data-add="${ds}" data-para="${col.chave}" title="Marcar para ${col.nome}">+</button>
        </div>`;
    });
  }

  return `
    <div class="pn-resumo">${resumo}<div class="pn-stat" style="--c:#B4B4AF"><span class="pn-stat-n">${semana.length}</span><span class="pn-stat-l">Total</span></div><div class="pn-stat pn-stat-pend" style="--c:#B4B4AF"><span class="pn-stat-n">${semana.filter((e) => statusDe(e) === "a_confirmar").length}</span><span class="pn-stat-l">◷ A confirmar</span></div></div>
    <div class="cal-header">
      <button class="btn-small" data-nav="sem-prev">‹</button>
      <span class="cal-title">${seg.getDate()} de ${MESES[seg.getMonth()]} a ${dom.getDate()} de ${MESES[dom.getMonth()]}</span>
      <button class="btn-small" data-nav="sem-next">›</button>
      <button class="btn-small" data-nav="sem-hoje">Hoje</button>
    </div>
    <div class="pn-grid">
      <div class="pn-head"></div>
      ${colunas.map((c) => `<div class="pn-head" style="color:${c.cor}">${c.nome}</div>`).join("")}
      ${linhas}
    </div>
    <p class="field-hint" style="margin-top:12px">Toque no + da coluna para marcar direto para aquela pessoa. A Vanessa entra automaticamente em todos; você e o outro moderador veem tudo.</p>`;
}


/* ---------------------- HISTÓRICO DE CONTATOS ---------------------- */
// Contam só as reuniões CONCLUÍDAS: confirmadas e que já terminaram.

function concluida(e) {
  if (statusDe(e) !== "confirmado" || typeof e.data !== "string") return false;
  const hoje = hojeStr();
  if (e.data < hoje) return true;
  if (e.data > hoje || !e.inicio) return false;
  const agora = new Date();
  return paraMin(e.fim || e.inicio) <= agora.getHours() * 60 + agora.getMinutes();
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEM_CONV = "(sem convidado informado)";
const SEM_ASS = "(sem assunto)";

// Reuniões que entram no histórico, de acordo com ano / mês / pessoa da equipe
function reunioesDoHistorico() {
  const r = state.rel;
  let lista = state.eventos.filter(concluida).filter((e) => e.data.startsWith(r.ano));
  if (r.mes) lista = lista.filter((e) => e.data.slice(5, 7) === r.mes);
  if (r.equipe) lista = lista.filter((e) => e.participantes.includes(r.equipe));
  return ordenar(lista).reverse(); // mais recentes primeiro
}

// Agrupa as reuniões por convidado, assunto ou mês
function agrupar(lista, modo) {
  const grupos = new Map();
  lista.forEach((e) => {
    let nomes;
    if (modo === "pessoa") nomes = comDe(e).length ? comDe(e) : [SEM_CONV];
    else if (modo === "assunto") nomes = [e.titulo || SEM_ASS];
    else nomes = [e.data.slice(0, 7)];
    nomes.forEach((nome) => {
      const k = modo === "mes" ? nome : (chaveNome(nome) || nome);
      if (!grupos.has(k)) grupos.set(k, { k, nome, modo, itens: [] });
      grupos.get(k).itens.push(e);
    });
  });
  return [...grupos.values()];
}

// Conta o "outro lado": de um convidado → assuntos; de um assunto → convidados
function detalhar(g) {
  const conta = new Map();
  g.itens.forEach((e) => {
    const nomes = g.modo === "pessoa" ? [e.titulo].filter(Boolean)
      : g.modo === "assunto" ? comDe(e)
      : comDe(e);
    nomes.forEach((n) => { const k = chaveNome(n); conta.set(k, { n, c: (conta.get(k)?.c || 0) + 1 }); });
  });
  return [...conta.values()].sort((a, b) => b.c - a.c || a.n.localeCompare(b.n, "pt"));
}

function nomeDoMes(ym) {
  const [y, m] = ym.split("-");
  const n = MESES[Number(m) - 1];
  return n[0].toUpperCase() + n.slice(1) + " " + y;
}

function cartaoGrupo(g, maxN) {
  const aberto = state.rel.aberto === g.modo + ":" + g.k;
  const det = detalhar(g);
  const qtd = g.itens.length;
  const ultima = g.itens[0];
  const rotulo = g.modo === "pessoa" ? "Convidado" : g.modo === "assunto" ? "Assunto" : "Mês";
  const titulo = g.modo === "mes" ? nomeDoMes(g.nome) : g.nome;
  let sub;
  if (g.modo === "pessoa") sub = det.length === 1 ? "1 assunto" : `${det.length} assuntos diferentes`;
  else if (g.modo === "assunto") sub = det.length === 1 ? "1 convidado" : `${det.length} convidados diferentes`;
  else {
    const na = new Set(g.itens.map((e) => chaveNome(e.titulo)).filter(Boolean)).size;
    sub = `${det.length} ${det.length === 1 ? "convidado" : "convidados"} · ${na} ${na === 1 ? "assunto" : "assuntos"}`;
  }
  const barra = maxN ? `<span class="rel-bar"><span style="width:${Math.max(4, (qtd / maxN) * 100)}%"></span></span>` : "";
  return `
    <div class="rel-row ${aberto ? "aberto" : ""}">
      <button class="rel-head" data-rel-abrir="${esc(g.modo + ":" + g.k)}">
        <span class="rel-n">${qtd}<small>${qtd === 1 ? "reunião" : "reuniões"}</small></span>
        <span class="rel-info">
          <span class="rel-tipo">${rotulo}</span>
          <span class="rel-nome">${esc(titulo)}</span>
          <span class="rel-sub">${sub}${g.modo !== "mes" ? ` · última em ${dataBonita(ultima.data)}/${ultima.data.slice(2, 4)}` : ""}</span>
          ${barra}
          ${det.length ? `<span class="rel-sec">${det.slice(0, aberto ? 50 : 4).map((x) =>
            `<span class="pill">${esc(x.n)}${x.c > 1 ? ` ×${x.c}` : ""}</span>`).join("")}${!aberto && det.length > 4 ? `<span class="pill">+${det.length - 4}</span>` : ""}</span>` : ""}
        </span>
        <span class="rel-seta">${aberto ? "▴" : "▾"}</span>
      </button>
      ${aberto ? `<div class="rel-lista">${g.itens.map((e) => `
        <button class="rel-item" data-ev="${e.id}">
          <span class="rel-data">${dataBonita(e.data)}/${e.data.slice(2, 4)}</span>
          <span class="rel-det">
            <b>${esc(e.titulo || nomeTipo(e) || "Compromisso")}</b>
            <span>${[nomeTipo(e), comDe(e).join(", "), e.participantes.filter((k) => !PESSOA[k]?.moderador).map((k) => PESSOA[k]?.nome).join(", ")].filter(Boolean).map(esc).join(" · ")}</span>
          </span>
        </button>`).join("")}</div>` : ""}
    </div>`;
}

// Lista de resultados (busca ou ranking) — atualizada sozinha ao digitar, sem perder o teclado
function resultadosHistorico() {
  const r = state.rel;
  const lista = reunioesDoHistorico();
  const busca = chaveNome(r.busca);
  if (!lista.length) {
    return `<div class="empty-state"><p>Nenhuma reunião concluída nesse período</p><p>Contam só compromissos confirmados que já aconteceram. Preencha "Convidado" e "Assunto" ao marcar.</p></div>`;
  }
  if (busca) {
    const achados = [...agrupar(lista, "pessoa"), ...agrupar(lista, "assunto")]
      .filter((g) => !g.nome.startsWith("(") && chaveNome(g.nome).includes(busca))
      .sort((a, b) => b.itens.length - a.itens.length);
    if (!achados.length) return `<p class="rel-vazio">Nada encontrado para “${esc(r.busca)}” nesse período.</p>`;
    return `<p class="rel-resumo">${achados.length} ${achados.length === 1 ? "resultado" : "resultados"} para “${esc(r.busca)}”</p>` +
      achados.map((g) => cartaoGrupo(g)).join("");
  }
  let grupos = agrupar(lista, r.modo);
  if (r.modo === "mes") grupos.sort((a, b) => b.k.localeCompare(a.k));
  else grupos.sort((a, b) => (a.nome.startsWith("(") ? 1 : 0) - (b.nome.startsWith("(") ? 1 : 0)
    || b.itens.length - a.itens.length || a.nome.localeCompare(b.nome, "pt"));
  const maxN = Math.max(...grupos.map((g) => g.itens.length));
  return grupos.map((g) => cartaoGrupo(g, maxN)).join("");
}

function renderHistorico() {
  const r = state.rel;
  const todas = state.eventos.filter(concluida);
  const anos = [...new Set([String(new Date().getFullYear()), ...todas.map((e) => e.data.slice(0, 4))])].sort().reverse();
  const lista = reunioesDoHistorico();
  const nConv = new Set(lista.flatMap((e) => comDe(e)).map(chaveNome)).size;
  const nAss = new Set(lista.map((e) => chaveNome(e.titulo)).filter(Boolean)).size;
  const opt = (v, txt, sel) => `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(txt)}</option>`;
  const ehVanessa = ehModerador(state.me);
  const periodo = (r.mes ? MESES[Number(r.mes) - 1] + " de " : "") + r.ano;

  return `
    <div class="rel-filtros">
      <label>Ano<select data-rel="ano">${anos.map((a) => opt(a, a, r.ano)).join("")}</select></label>
      <label>Mês<select data-rel="mes">${opt("", "Todos", r.mes)}${MESES.map((m, i) => opt(pad(i + 1), m[0].toUpperCase() + m.slice(1), r.mes)).join("")}</select></label>
      ${ehVanessa ? `<label>Da equipe<select data-rel="equipe">${opt("", "Todos", r.equipe)}${MARCAVEIS.map((p) => opt(p.chave, p.nome, r.equipe)).join("")}</select></label>` : ""}
    </div>

    <div class="rel-tiles">
      <div class="rel-tile"><span>${lista.length}</span><small>${lista.length === 1 ? "reunião" : "reuniões"}</small></div>
      <div class="rel-tile"><span>${nConv}</span><small>${nConv === 1 ? "convidado" : "convidados"}</small></div>
      <div class="rel-tile"><span>${nAss}</span><small>${nAss === 1 ? "assunto" : "assuntos"}</small></div>
    </div>
    <p class="rel-resumo">Reuniões concluídas em ${periodo}${ehVanessa && !r.equipe ? " · equipe toda" : r.equipe ? " · " + PESSOA[r.equipe].nome : ""}</p>

    <div class="rel-busca-wrap">
      <input id="rel-busca" type="search" autocomplete="off" placeholder="🔎 Pesquisar convidado ou assunto" value="${esc(r.busca)}" />
    </div>

    <div id="rel-modos" class="filter-bar chip-row ${r.busca ? "hidden" : ""}">
      <button class="chip ${r.modo === "pessoa" ? "on" : ""}" data-rel-modo="pessoa" style="--c:#F3F3F1">Por convidado</button>
      <button class="chip ${r.modo === "assunto" ? "on" : ""}" data-rel-modo="assunto" style="--c:#F3F3F1">Por assunto</button>
      <button class="chip ${r.modo === "mes" ? "on" : ""}" data-rel-modo="mes" style="--c:#F3F3F1">Por mês</button>
    </div>

    <div id="rel-res">${resultadosHistorico()}</div>
    <p class="field-hint" style="margin-top:14px">${ehVanessa ? "Você vê as reuniões de toda a equipe." : "Contam as reuniões concluídas em que você participou."} Toque num item para ver as reuniões.</p>`;
}

/* ---------------------- CLIQUES NO CONTEÚDO ---------------------- */

document.getElementById("content").addEventListener("click", (ev) => {
  if (ev.target.closest("a")) return; // link do endereço abre o mapa
  const ra = ev.target.closest("[data-rel-abrir]");
  if (ra) { const k = ra.getAttribute("data-rel-abrir"); state.rel.aberto = state.rel.aberto === k ? "" : k; return render(); }
  const rm = ev.target.closest("[data-rel-modo]");
  if (rm) { state.rel.modo = rm.dataset.relModo; state.rel.aberto = ""; return render(); }
  const t = ev.target.closest("[data-ev],[data-add],[data-nav],[data-filtro],[data-fstatus],[data-dia]");
  if (!t) return;
  if (t.dataset.ev) return abrirModal(state.eventos.find((e) => e.id === t.dataset.ev));
  if (t.dataset.add) {
    const para = t.dataset.para;
    const pessoas = !para ? null : para === "__todos" ? MARCAVEIS.map((p) => p.chave) : [para];
    return abrirModal(null, t.dataset.add, pessoas);
  }
  if (t.dataset.filtro !== undefined) { state.filtro = t.dataset.filtro; return render(); }
  if (t.dataset.fstatus !== undefined) { state.filtroStatus = t.dataset.fstatus; return render(); }
  if (t.dataset.dia) {
    // Toque num dia do calendário: mostra a lista desse dia logo abaixo
    state.diaSel = t.dataset.dia;
    state.semanaRef = parseYmd(t.dataset.dia);
    render();
    const alvo = document.querySelector(".cal-dia-sel");
    if (alvo && window.innerWidth <= 860) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const nav = t.dataset.nav;
  if (nav === "sem-prev") state.semanaRef = addDays(state.semanaRef, -7);
  if (nav === "sem-next") state.semanaRef = addDays(state.semanaRef, 7);
  if (nav === "sem-hoje") state.semanaRef = new Date();
  if (nav === "mes-prev") state.mesRef = new Date(state.mesRef.getFullYear(), state.mesRef.getMonth() - 1, 1);
  if (nav === "mes-next") state.mesRef = new Date(state.mesRef.getFullYear(), state.mesRef.getMonth() + 1, 1);
  if (nav === "mes-hoje") { state.mesRef = new Date(); state.diaSel = hojeStr(); }
  render();
});

document.getElementById("content").addEventListener("input", (ev) => {
  if (ev.target.id !== "rel-busca") return;
  state.rel.busca = ev.target.value;
  state.rel.aberto = "";
  document.getElementById("rel-res").innerHTML = resultadosHistorico();
  document.getElementById("rel-modos").classList.toggle("hidden", !!state.rel.busca.trim());
});

document.getElementById("content").addEventListener("change", (ev) => {
  const sel = ev.target.closest("[data-rel]");
  if (!sel) return;
  state.rel[sel.dataset.rel] = sel.value;
  state.rel.aberto = "";
  render();
});

document.getElementById("content").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && ev.target.matches(".ev-card")) ev.target.click();
});

/* ---------------------- MODAL ---------------------- */

const $ = (id) => document.getElementById(id);

function abrirModal(e, dataPadrao, pessoasPadrao) {
  state.editingId = e ? e.id : null;
  $("ev-modal-title").textContent = e ? "Editar Compromisso" : "Novo Compromisso";
  $("e-titulo").value = e?.titulo || "";
  $("e-data").value = e?.data || dataPadrao || hojeStr();
  $("e-inicio").value = e?.inicio || "";
  $("e-fim").value = e?.fim || "";
  state.draftTipo = e?.tipo || "";
  state.draftStatus = e?.status || "";
  $("e-endereco").value = e?.endereco || e?.local || "";
  $("e-link").value = e?.link || "";
  $("e-com").value = comDe(e || {}).join(", ");
  esconderSugestoes();
  $("e-obs").value = e?.obs || "";
  // Novo compromisso já vem marcado com quem está criando (se não for a Vanessa)
  const inicial = e ? e.participantes : (pessoasPadrao || (ehModerador(state.me) ? [] : [state.me]));
  state.draftPessoas = new Set(inicial.filter((k) => PESSOA[k] && !PESSOA[k]?.moderador));
  $("e-audit").textContent = e
    ? [e.criadoPor && `Criado por ${e.criadoPor}`, e.atualizadoPor && `última edição: ${e.atualizadoPor}`].filter(Boolean).join(" · ")
    : "";
  $("delete-ev-btn").classList.toggle("hidden", !e);
  renderChipsModal();
  renderTiposModal();
  renderStatusModal();
  // Repetir aparece só ao criar; ao editar um que se repete, aparece "Só este / Este e os próximos"
  state.rep = { modo: "nao", ate: "", dias: [] };
  state.escopo = "este";
  $("e-ate").value = "";
  $("e-dia-extra").value = "";
  $("e-repetir-wrap").classList.toggle("hidden", !!e);
  $("e-serie-wrap").classList.toggle("hidden", !(e && e.serieId));
  if (!e) renderRepetir();
  if (e && e.serieId) renderEscopo();
  $("ev-modal").classList.remove("hidden");
}

// Mostra no formulário quem já está ocupado no dia escolhido (e avisa se bate o horário)
const paraMin = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
function bate(aIni, aFim, bIni, bFim) {
  if (!aIni || !bIni) return true; // "dia todo" conflita com tudo
  const a1 = paraMin(aIni), a2 = aFim ? paraMin(aFim) : a1 + 60;
  const b1 = paraMin(bIni), b2 = bFim ? paraMin(bFim) : b1 + 60;
  return a1 < b2 && b1 < a2;
}
function renderAgendaDia() {
  const el = $("e-dia-agenda");
  const data = $("e-data").value;
  const quem = [...state.draftPessoas];
  if (!data || !quem.length) { el.innerHTML = ""; return; }
  const itens = [
    ...state.eventos
      .filter((e) => e.data === data && e.id !== state.editingId)
      .map((e) => ({ inicio: e.inicio || "", fim: e.fim || "", pessoas: e.participantes.filter((k) => quem.includes(k) && !PESSOA[k]?.moderador) })),
    ...ocupadosDoDia(data, quem).filter((o) => o.id !== state.editingId),
  ].filter((o) => o.pessoas.length)
   .sort((a, b) => (a.inicio || "").localeCompare(b.inicio || ""));
  if (!itens.length) {
    el.innerHTML = `<p class="dia-livre">✓ Ninguém marcado está ocupado nesse dia.</p>`;
    return;
  }
  const ini = $("e-inicio").value, fim = $("e-fim").value;
  el.innerHTML = `<p class="dia-titulo">Nesse dia já tem:</p>` + itens.map((o) => {
    const conflito = ini && bate(ini, fim, o.inicio, o.fim);
    return `<p class="dia-item ${conflito ? "conflito" : ""}">${conflito ? "⚠️" : "🔒"} <b>${nomesDe(o.pessoas)}</b> · ${o.pessoas.length > 1 ? "ocupados" : "ocupado"} ${horarioOcupado(o)}${conflito ? " — bate com o horário escolhido" : ""}</p>`;
  }).join("");
}
["e-data", "e-inicio", "e-fim"].forEach((id) => $(id).addEventListener("change", renderAgendaDia));
["e-inicio", "e-fim"].forEach((id) => $(id).addEventListener("input", renderAgendaDia));

function renderChipsModal() {
  const todos = MARCAVEIS.every((p) => state.draftPessoas.has(p.chave));
  let html = `<button type="button" class="chip ${todos ? "on" : ""}" data-p="__todos" style="--c:#F3F3F1">Todos</button>`;
  html += MARCAVEIS.map((p) =>
    `<button type="button" class="chip ${state.draftPessoas.has(p.chave) ? "on" : ""}" data-p="${p.chave}" style="--c:${p.cor}">${p.nome}</button>`).join("");
  const v = PESSOA.vanessa;
  html += `<span class="chip on locked" style="--c:${v.cor}" title="A Vanessa está em todos os compromissos">🔒 ${v.nome}</span>`;
  $("e-pessoas").innerHTML = html;

  const hint = $("e-pessoas-hint");
  if (!state.draftPessoas.size) {
    hint.textContent = "Marque pelo menos uma pessoa (ou Todos).";
    hint.className = "field-hint warn";
  } else if (!ehModerador(state.me) && !state.draftPessoas.has(state.me)) {
    hint.textContent = "Você não está marcado: depois de salvar, esse compromisso some da sua agenda.";
    hint.className = "field-hint warn";
  } else {
    hint.textContent = "Só as pessoas marcadas e os moderadores (Vanessa e Gustavo) vão ver esse compromisso.";
    hint.className = "field-hint";
  }
  renderAgendaDia();
}

$("e-pessoas").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-p]");
  if (!b) return;
  const k = b.dataset.p;
  if (k === "__todos") {
    const todos = MARCAVEIS.every((p) => state.draftPessoas.has(p.chave));
    state.draftPessoas = todos ? new Set() : new Set(MARCAVEIS.map((p) => p.chave));
  } else if (state.draftPessoas.has(k)) state.draftPessoas.delete(k);
  else state.draftPessoas.add(k);
  renderChipsModal();
});

/* ----- "Com quem" (vários) e "Assunto", com sugestões do que a equipe já usou ----- */

// "Convidado": texto livre; vários separados por vírgula
const partesCom = (txt) => String(txt || "").split(",").map(limparNome).filter(Boolean);

function sugestoes(tipo, texto, excluir = []) {
  const k = chaveNome(texto);
  if (!k) return [];
  const fora = new Set(excluir.map(chaveNome));
  return state.nomes
    .filter((x) => x.tipo === tipo && !fora.has(chaveNome(x.nome)) && chaveNome(x.nome).includes(k))
    .map((x) => x.nome)
    .sort((a, b) => (chaveNome(a).startsWith(k) ? 0 : 1) - (chaveNome(b).startsWith(k) ? 0 : 1) || a.localeCompare(b, "pt"))
    .slice(0, 6);
}
function mostrarSugestoes(elId, lista, attr) {
  const el = $(elId);
  if (!lista.length) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  el.innerHTML = lista.map((n) => `<button type="button" class="sug-item" ${attr}="${esc(n)}">${esc(n)}</button>`).join("");
  el.classList.remove("hidden");
}
function esconderSugestoes() {
  ["e-com-sug", "e-titulo-sug"].forEach((id) => { $(id).classList.add("hidden"); $(id).innerHTML = ""; });
}

// Sugere nomes já usados para o nome que está sendo digitado (o último depois da vírgula)
$("e-com").addEventListener("input", () => {
  const partes = $("e-com").value.split(",");
  const atual = partes[partes.length - 1];
  const ja = partes.slice(0, -1);
  mostrarSugestoes("e-com-sug", sugestoes("contato", atual, ja).filter((n) => n !== limparNome(atual)), "data-sug-com");
});
$("e-com-sug").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-sug-com]");
  if (!b) return;
  const partes = $("e-com").value.split(",");
  partes[partes.length - 1] = (partes.length > 1 ? " " : "") + b.getAttribute("data-sug-com");
  $("e-com").value = partes.join(",");
  esconderSugestoes();
  $("e-com").focus();
});
$("e-titulo").addEventListener("input", () =>
  mostrarSugestoes("e-titulo-sug", sugestoes("assunto", $("e-titulo").value).filter((n) => n !== $("e-titulo").value), "data-sug-ass"));
$("e-titulo-sug").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-sug-ass]");
  if (!b) return;
  $("e-titulo").value = b.getAttribute("data-sug-ass");
  esconderSugestoes();
});

/* ----- Repetir: não repetir, toda semana, todo mês ou dias escolhidos ----- */

const REPETIR = [
  { id: "nao", nome: "Não repetir" },
  { id: "semanal", nome: "Toda semana" },
  { id: "mensal", nome: "Todo mês" },
  { id: "dias", nome: "Escolher os dias" },
];
const MAX_REPETICOES = 60;

function datasDaRepeticao(data) {
  const r = state.rep;
  if (!data) return [];
  if (r.modo === "dias") return [...new Set([data, ...r.dias])].sort();
  if (r.modo === "nao" || !r.ate || r.ate < data) return [data];
  const lista = [];
  const base = parseYmd(data);
  for (let k = 0; lista.length <= MAX_REPETICOES; k++) {
    let d;
    if (r.modo === "semanal") d = addDays(base, 7 * k);
    else {
      // todo mês no mesmo dia (se o mês não tiver esse dia, usa o último dia do mês)
      const ultimo = new Date(base.getFullYear(), base.getMonth() + k + 1, 0).getDate();
      d = new Date(base.getFullYear(), base.getMonth() + k, Math.min(base.getDate(), ultimo));
    }
    const ds = ymd(d);
    if (ds > r.ate) break;
    lista.push(ds);
  }
  return lista;
}

function renderRepetir() {
  const r = state.rep;
  $("e-repetir").innerHTML = REPETIR.map((o) =>
    `<button type="button" class="chip ${r.modo === o.id ? "on" : ""}" data-rep="${o.id}" style="--c:#F3F3F1">${o.id !== "nao" ? "🔁 " : ""}${o.nome}</button>`).join("");
  $("e-ate-wrap").classList.toggle("hidden", !(r.modo === "semanal" || r.modo === "mensal"));
  $("e-dias-wrap").classList.toggle("hidden", r.modo !== "dias");
  $("e-dias-chips").innerHTML = r.dias.map((d, i) =>
    `<span class="chip on com-chip" style="--c:#F3F3F1">${dataBonita(d)}/${d.slice(2, 4)}<button type="button" class="com-x" data-rmdia="${i}" aria-label="Remover dia">×</button></span>`).join("");
  const datas = datasDaRepeticao($("e-data").value);
  const hint = $("e-rep-hint");
  hint.className = "field-hint";
  if (r.modo === "nao") hint.textContent = "";
  else if (datas.length > MAX_REPETICOES) { hint.className = "field-hint warn"; hint.textContent = `São mais de ${MAX_REPETICOES} repetições. Escolha uma data final mais próxima.`; }
  else {
    const amostra = datas.slice(0, 6).map((d) => `${dataBonita(d)}/${d.slice(2, 4)}`).join(", ");
    hint.textContent = datas.length > 1
      ? `Vai criar ${datas.length} compromissos: ${amostra}${datas.length > 6 ? "…" : ""}`
      : (r.modo === "dias" ? "Adicione os outros dias acima." : "Escolha até quando repetir.");
  }
}

$("e-repetir").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-rep]");
  if (!b) return;
  state.rep.modo = b.dataset.rep;
  if ((state.rep.modo === "semanal" || state.rep.modo === "mensal") && !state.rep.ate) {
    const base = $("e-data").value ? parseYmd($("e-data").value) : new Date();
    state.rep.ate = ymd(new Date(base.getFullYear(), base.getMonth() + 3, base.getDate()));
    $("e-ate").value = state.rep.ate;
  }
  renderRepetir();
});
$("e-ate").addEventListener("change", () => { state.rep.ate = $("e-ate").value; renderRepetir(); });
$("e-data").addEventListener("change", () => { if (!$("e-repetir-wrap").classList.contains("hidden")) renderRepetir(); });
$("e-dia-add").addEventListener("click", () => {
  const d = $("e-dia-extra").value;
  if (!d) return alert("Escolha o dia no campo ao lado e toque em Adicionar.");
  if (!state.rep.dias.includes(d) && d !== $("e-data").value) state.rep.dias.push(d);
  state.rep.dias.sort();
  $("e-dia-extra").value = "";
  renderRepetir();
});
$("e-dias-chips").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-rmdia]");
  if (!b) return;
  state.rep.dias.splice(Number(b.dataset.rmdia), 1);
  renderRepetir();
});

// Ao editar um compromisso que se repete: só este, ou este e os próximos
function membrosDaSerie(e, aPartirDe) {
  if (!e?.serieId) return [];
  return state.eventos.filter((x) => x.serieId === e.serieId && x.data >= aPartirDe).sort((a, b) => a.data.localeCompare(b.data));
}
function renderEscopo() {
  const e = state.eventos.find((x) => x.id === state.editingId);
  const proximos = membrosDaSerie(e, e?.data || "");
  $("e-escopo").innerHTML = [
    { id: "este", nome: "Só este" },
    { id: "proximos", nome: `Este e os próximos (${proximos.length})` },
  ].map((o) => `<button type="button" class="chip ${state.escopo === o.id ? "on" : ""}" data-escopo="${o.id}" style="--c:#F3F3F1">${o.nome}</button>`).join("");
  $("e-escopo-hint").textContent = state.escopo === "proximos"
    ? "As mudanças (e a exclusão) valem para este e todos os seguintes. Cada um mantém a própria data."
    : "As mudanças (e a exclusão) valem só para este dia.";
}
$("e-escopo").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-escopo]");
  if (!b) return;
  state.escopo = b.dataset.escopo;
  renderEscopo();
});

function renderStatusModal() {
  $("e-status").innerHTML = STATUS.map((st) =>
    `<button type="button" class="chip st-chip st-chip-${st.id} ${state.draftStatus === st.id ? "on" : ""}" data-status="${st.id}" style="--c:${st.id === "confirmado" ? "#F3F3F1" : "#B4B4AF"}">${st.id === "confirmado" ? "✓ " : "◷ "}${st.nome}</button>`).join("");
}

$("e-status").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-status]");
  if (!b) return;
  state.draftStatus = b.dataset.status;
  renderStatusModal();
});

function renderTiposModal() {
  $("e-tipos").innerHTML = TIPOS.map((t) =>
    `<button type="button" class="chip ${state.draftTipo === t.id ? "on" : ""}" data-tipo="${t.id}" style="--c:#F3F3F1">${t.nome}</button>`).join("");
  const externa = !!TIPO[state.draftTipo]?.endereco;
  $("e-endereco-wrap").classList.toggle("hidden", !externa);
  $("e-link-wrap").classList.toggle("hidden", !TIPO[state.draftTipo]?.link);
}

$("e-tipos").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-tipo]");
  if (!b) return;
  state.draftTipo = b.dataset.tipo;
  renderTiposModal();
  if (TIPO[state.draftTipo].endereco) $("e-endereco").focus();
  if (TIPO[state.draftTipo].link) $("e-link").focus();
});

function fecharModal() { $("ev-modal").classList.add("hidden"); }
$("close-ev-btn").addEventListener("click", fecharModal);
$("ev-modal").addEventListener("click", (ev) => { if (ev.target.id === "ev-modal") fecharModal(); });
$("new-btn").addEventListener("click", () => abrirModal(null));

$("save-ev-btn").addEventListener("click", async () => {
  const titulo = $("e-titulo").value.trim();
  const data = $("e-data").value;
  const tipo = state.draftTipo;
  const endereco = $("e-endereco").value.trim();
  const status = state.draftStatus;
  if (!status) return alert("Escolha se o compromisso está Confirmado ou A confirmar.");
  if (!tipo) return alert("Escolha o tipo de compromisso.");
  if (TIPO[tipo].endereco && !endereco) return alert("Coloque o endereço da reunião externa.");
  const linkTxt = $("e-link").value.trim();
  const link = TIPO[tipo].link ? linkSeguro(linkTxt) : "";
  if (TIPO[tipo].link && linkTxt && !link) return alert("Esse link não parece certo. Confira e cole de novo.");
  if (!data) return alert("Escolha a data.");
  if (!state.draftPessoas.size) return alert("Marque pelo menos uma pessoa (ou Todos).");
  const inicio = $("e-inicio").value;
  const fim = $("e-fim").value;
  if (inicio && fim && fim < inicio) return alert("O horário de fim está antes do início.");

  const participantes = [...state.draftPessoas, "vanessa"]; // Vanessa sempre junto
  // Convidados: usa a grafia já existente (se houver) e tira repetidos
  const com = [...new Map(partesCom($("e-com").value).map((n) => nomeOficial("contato", n)).map((n) => [chaveNome(n), n])).values()];
  const assunto = titulo ? nomeOficial("assunto", titulo) : "";
  const dados = { status, tipo, com, titulo: assunto, data, inicio, fim, endereco: TIPO[tipo].endereco ? endereco : "", link, local: "", obs: $("e-obs").value.trim(), participantes };
  const btn = $("save-ev-btn");
  const original = state.eventos.find((x) => x.id === state.editingId);
  btn.disabled = true;
  try {
    if (!state.editingId && state.rep.modo !== "nao") {
      // Novo compromisso que se repete: cria um para cada data
      const datas = datasDaRepeticao(data);
      if (datas.length > MAX_REPETICOES) throw new Error(`são mais de ${MAX_REPETICOES} repetições. Escolha uma data final mais próxima.`);
      if (datas.length < 2) throw new Error(state.rep.modo === "dias" ? "adicione pelo menos mais um dia." : "escolha até quando repetir.");
      const serieId = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      await store.saveMany(datas.map((d) => ({ id: null, data: { ...dados, data: d, serieId } })));
    } else if (original?.serieId && state.escopo === "proximos") {
      // Editar este e os próximos da série (cada um mantém a sua data)
      const membros = membrosDaSerie(original, original.data);
      await store.saveMany(membros.map((x) => ({
        id: x.id,
        data: { ...dados, data: x.id === original.id ? dados.data : x.data, serieId: original.serieId },
      })));
    } else {
      await store.save(state.editingId, dados);
    }
    // Guarda os nomes novos na lista da equipe (para sugerir da próxima vez)
    dados.com.forEach((n) => store.addNome("contato", n));
    if (dados.titulo) store.addNome("assunto", dados.titulo);
    fecharModal();
  } catch (err) {
    console.error(err);
    alert("Não foi possível salvar: " + err.message);
  } finally {
    btn.disabled = false;
  }
});

$("delete-ev-btn").addEventListener("click", async () => {
  if (!state.editingId) return;
  const original = state.eventos.find((x) => x.id === state.editingId);
  const serie = original?.serieId && state.escopo === "proximos" ? membrosDaSerie(original, original.data) : [];
  const msg = serie.length > 1
    ? `Excluir este e os próximos ${serie.length - 1} compromissos repetidos, para todos que estão marcados?`
    : "Excluir este compromisso para todos que estão marcados?";
  if (!confirm(msg)) return;
  try {
    if (serie.length > 1) await store.removeMany(serie.map((x) => x.id));
    else await store.remove(state.editingId);
    fecharModal();
  } catch (err) {
    alert("Não foi possível excluir: " + err.message);
  }
});

/* ---------------------- SINCRONIZAR COM IPHONE (calendário assinado) ---------------------- */

function codigoAleatorio() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function linkCalendario() {
  const projeto = DEMO ? "seu-projeto" : firebaseConfig.projectId;
  const base = `webcal://southamerica-east1-${projeto}.cloudfunctions.net/ical`;
  return `${base}?u=${encodeURIComponent(state.uid || "demo")}&t=${state.icalToken || "exemplo"}`;
}

async function garantirCodigo(novo) {
  if (DEMO) return;
  if (state.icalToken && !novo) return;
  const codigo = codigoAleatorio();
  await db.collection("membro").doc(state.uid).update({ icalToken: codigo });
  state.icalToken = codigo;
}

async function abrirSync(novo = false) {
  $("sync-modal").classList.remove("hidden");
  $("sync-status").className = "field-hint";
  $("sync-status").textContent = DEMO ? "Na prévia o link é só um exemplo." : "Preparando seu link…";
  try {
    await garantirCodigo(novo);
    $("sync-link").value = linkCalendario();
    if (!DEMO) $("sync-status").textContent = novo ? "Link novo criado. O antigo parou de funcionar." : "";
  } catch (err) {
    console.error(err);
    $("sync-status").className = "field-hint warn";
    $("sync-status").textContent = "Não foi possível criar o link: " + err.message;
  }
}

$("sync-btn").addEventListener("click", () => abrirSync(false));
$("close-sync-btn").addEventListener("click", () => $("sync-modal").classList.add("hidden"));
$("sync-modal").addEventListener("click", (ev) => { if (ev.target.id === "sync-modal") $("sync-modal").classList.add("hidden"); });
$("new-sync-btn").addEventListener("click", () => {
  if (confirm("Gerar um link novo? O iPhone que usa o link antigo vai parar de atualizar até você colar o novo.")) abrirSync(true);
});
$("copy-sync-btn").addEventListener("click", async () => {
  const campo = $("sync-link");
  try {
    await navigator.clipboard.writeText(campo.value);
  } catch (e) {
    campo.select();
    document.execCommand && document.execCommand("copy");
  }
  $("sync-status").className = "field-hint ok";
  $("sync-status").textContent = "Link copiado! Agora siga o passo 2 no iPhone.";
});
