/* ==========================================================
   AGENDA STUDIO — Mousik · Calendário assinado (iPhone / iCloud)
   Endereço: https://southamerica-east1-<projeto>.cloudfunctions.net/ical?u=<UID>&t=<código>
   Cada pessoa tem um link secreto que devolve SÓ os compromissos dela,
   no formato de calendário (.ics). O iPhone confere esse link sozinho.
   ========================================================== */

const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const crypto = require("crypto");

admin.initializeApp();
const db = admin.firestore();

const NOMES = { jeferson: "Jeferson", john: "John", umberto: "Umberto", vanessa: "Vanessa", gustavo: "Gustavo" };
const MODERADORES = ["vanessa", "gustavo"]; // recebem todos os compromissos
const TIPOS = {
  externa: "Reunião Externa",
  online: "Reunião Online",
  studio: "Reunião Studio",
  producao: "Produção",
  voz: "Voz",
  comite: "Comitê Mousik",
};

const pad = (n) => String(n).padStart(2, "0");

// Texto seguro para o formato de calendário
function esc(t) {
  return String(t || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

// Linhas de calendário não podem passar de 75 caracteres
function dobrar(linha) {
  const partes = [];
  let resto = linha;
  while (Buffer.byteLength(resto, "utf8") > 74) {
    let corte = 74;
    while (Buffer.byteLength(resto.slice(0, corte), "utf8") > 74) corte--;
    partes.push(resto.slice(0, corte));
    resto = " " + resto.slice(corte);
  }
  partes.push(resto);
  return partes.join("\r\n");
}

// Horário de Brasília (UTC-3) → UTC
function utc(data, hhmm) {
  const [y, m, d] = data.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, h + 3, mi)).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function diaSeguinte(data) {
  const [y, m, d] = data.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + 1));
  return `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1)}${pad(x.getUTCDate())}`;
}

function evento(id, e, agora) {
  const tipo = TIPOS[e.tipo] || "";
  const confirmado = e.status === "confirmado";
  const com = Array.isArray(e.com) && e.com.length ? ` (${e.com.join(", ")})` : "";
  const base = (e.titulo ? (tipo ? `${tipo} — ${e.titulo}` : e.titulo) : (tipo || "Compromisso")) + com;
  const titulo = confirmado ? base : `(A confirmar) ${base}`;
  const quem = (e.participantes || []).filter((k) => !MODERADORES.includes(k)).map((k) => NOMES[k]).filter(Boolean).join(", ");
  const link = /^https?:\/\//i.test(e.link || "") ? e.link : "";
  const desc = [confirmado ? "Situação: Confirmado" : "Situação: A confirmar", tipo && `Tipo: ${tipo}`, (e.com || []).length && `Convidado: ${e.com.join(", ")}`, link && `Link: ${link}`, `Quem vai: ${quem}`, e.obs].filter(Boolean).join("\n");

  const linhas = ["BEGIN:VEVENT", `UID:${id}@mousik-agenda`, `DTSTAMP:${agora}`];
  if (e.inicio) {
    let fim = e.fim;
    if (!fim || fim <= e.inicio) {
      const [h, mi] = e.inicio.split(":").map(Number);
      fim = `${pad(Math.min(h + 1, 23))}:${pad(mi)}`;
    }
    linhas.push(`DTSTART:${utc(e.data, e.inicio)}`, `DTEND:${utc(e.data, fim)}`);
  } else {
    linhas.push(`DTSTART;VALUE=DATE:${e.data.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${diaSeguinte(e.data)}`);
  }
  linhas.push(`SUMMARY:${esc(titulo)}`, `DESCRIPTION:${esc(desc)}`, `STATUS:${confirmado ? "CONFIRMED" : "TENTATIVE"}`);
  if (e.endereco) linhas.push(`LOCATION:${esc(e.endereco)}`);
  if (link) linhas.push(`URL:${link}`, `LOCATION:${esc(link)}`);
  if (e.inicio) {
    linhas.push("BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", `DESCRIPTION:${esc(titulo)}`, "END:VALARM");
  }
  linhas.push("END:VEVENT");
  return linhas;
}

function mesmoCodigo(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

exports.ical = onRequest({ region: "southamerica-east1", maxInstances: 2 }, async (req, res) => {
  try {
    const uid = String(req.query.u || "");
    const codigo = String(req.query.t || "");
    if (!uid || !codigo || uid.includes("/")) return res.status(404).send("Link inválido.");

    const membro = await db.collection("membro").doc(uid).get();
    if (!membro.exists || !mesmoCodigo(membro.data().icalToken, codigo)) {
      return res.status(404).send("Link inválido ou desativado.");
    }
    const chave = membro.data().chave;
    if (!NOMES[chave]) return res.status(404).send("Link inválido.");

    // Compromissos da pessoa, a partir de 60 dias atrás
    const limite = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    const snap = MODERADORES.includes(chave)
      ? await db.collection("compromissos").where("data", ">=", limite).get()
      : await db.collection("compromissos").where("participantes", "array-contains", chave).get();

    const agora = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const linhas = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Mousik//Agenda Studio//PT",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${esc("Agenda Studio — " + NOMES[chave])}`,
      "X-WR-TIMEZONE:America/Sao_Paulo",
      "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
      "X-PUBLISHED-TTL:PT15M",
    ];
    snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((e) => typeof e.data === "string" && e.data >= limite)
      .forEach((e) => linhas.push(...evento(e.id, e, agora)));
    linhas.push("END:VCALENDAR");

    res.set("Content-Type", "text/calendar; charset=utf-8");
    res.set("Content-Disposition", 'inline; filename="agenda-mousik.ics"');
    res.set("Cache-Control", "private, max-age=300");
    res.send(linhas.map(dobrar).join("\r\n") + "\r\n");
  } catch (err) {
    console.error(err);
    res.status(500).send("Erro ao gerar a agenda.");
  }
});
