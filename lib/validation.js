function normalizarSJ(valor) {
  return String(valor ?? "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00A0]/g, "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
}

function validarFormatoSJ(valor) {
  return /^[A-Z]{2}[0-9]{4}\/[0-9]{2}$/.test(normalizarSJ(valor));
}

module.exports = {
  normalizarSJ,
  validarFormatoSJ,
};
