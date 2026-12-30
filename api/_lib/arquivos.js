// PDF original das lâminas: Cloud Storage do projeto Firebase, bucket PRIVADO (sem acesso público).
// O servidor confere o login e devolve um link assinado que vale poucos minutos.
// O repositório é público: o PDF nunca entra no git nem em URL fixa.
const { admin } = require("./backend");

const BUCKET = process.env.LAMINAS_BUCKET || "aformula-institucional-laminas";
const VALE_MS = 5 * 60 * 1000;

// Nome do arquivo baixado: sem acento nem caractere que o cabeçalho HTTP não aceita.
function nomeSeguro(nome) {
  return String(nome || "lamina").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim().slice(0, 90) || "lamina";
}

// Devolve o link de download do PDF da lâmina `n`, ou null se o arquivo não existe.
async function linkDoPdf(n, nome) {
  const arquivo = admin.storage().bucket(BUCKET).file("laminas/" + n + ".pdf");
  const [existe] = await arquivo.exists();
  if (!existe) return null;
  const [url] = await arquivo.getSignedUrl({
    version: "v4", action: "read", expires: Date.now() + VALE_MS,
    responseDisposition: 'attachment; filename="' + nomeSeguro(nome) + '.pdf"',
    responseType: "application/pdf",
  });
  return url;
}

module.exports = { linkDoPdf, nomeSeguro };
