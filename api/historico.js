const { sql, garantirTabelas } = require("../lib/db");
const { normalizarSJ, validarFormatoSJ } = require("../lib/validation");

function norm(v) {
  return String(v || "").trim().toUpperCase();
}

function erroDuplicado(err) {
  return err?.code === "23505" || err?.cause?.code === "23505";
}

function obterTipoSJ(sj) {
  const valor = norm(sj);
  if (valor.startsWith("SJ")) return "SJ";
  if (valor.startsWith("ZJ")) return "ZJ";
  return "OUTRO";
}

module.exports = async (req, res) => {
  try {
    await garantirTabelas();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  if (!sql) {
    return res
      .status(500)
      .json({ error: "Conexão com o banco não configurada (sql indefinido)." });
  }

  if (req.method === "GET") {
    try {
      const rows = await sql`SELECT * FROM historico ORDER BY id DESC`;
      return res.json(rows);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "POST") {
    const {
      sj,
      container,
      cte,
      doca,
      horaInicio,
      horaFinal,
      responsavel,
      transportadora,
      modalidade,
      dataRegistro,
      tempoMinutos,
      tempoFormatado,
    } = req.body ?? {};

    const sjNorm = normalizarSJ(sj);
    const containerNorm = norm(container);
    const cteNorm = norm(cte);

    if (!validarFormatoSJ(sjNorm) || !containerNorm || !cteNorm || !doca) {
      return res.status(400).json({
        error: "Campos obrigatórios: sj, container, cte, doca",
      });
    }

    try {
      const existentes = await sql`
        SELECT id
        FROM historico
        WHERE sj = ${sjNorm} AND container = ${containerNorm}
      `;

      if (existentes.length > 0) {
        return res.status(409).json({
          error: "Este container já está cadastrado para este mesmo processo SJ/ZJ!",
        });
      }

      const result = await sql`
        INSERT INTO historico (
          sj, container, cte, doca,
          horaInicio, horaFinal, responsavel,
          transportadora, modalidade, dataRegistro,
          tempoMinutos, tempoFormatado
        )
        VALUES (
          ${sjNorm}, ${containerNorm}, ${cteNorm}, ${doca},
          ${horaInicio ?? null}, ${horaFinal ?? null}, ${norm(responsavel) || null},
          ${norm(transportadora) || null}, ${modalidade ?? null}, ${dataRegistro ?? null},
          ${Number.isFinite(tempoMinutos) ? tempoMinutos : null},
          ${tempoFormatado ?? null}
        )
        RETURNING id
      `;

      return res.json({ id: result[0].id });
    } catch (err) {
      if (erroDuplicado(err)) {
        return res.status(409).json({
          error: "Este container jÃ¡ estÃ¡ cadastrado para este mesmo processo SJ/ZJ!",
        });
      }
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "DELETE") {
    const id =
      Number(req.query?.id) ||
      Number((req.body && req.body.id) || NaN);

    if (!id || Number.isNaN(id)) {
      return res.status(400).json({ error: "Parâmetro id obrigatório para DELETE" });
    }

    try {
      await sql`DELETE FROM historico WHERE id = ${id}`;
      return res.json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "PUT") {
    const id = Number(req.query?.id) || Number((req.body && req.body.id) || NaN);

    if (!id || Number.isNaN(id)) {
      return res.status(400).json({ error: "Parâmetro id obrigatório para PUT" });
    }

    const {
      sj,
      container,
      cte,
      doca,
      horaInicio,
      horaFinal,
      responsavel,
      transportadora,
      modalidade,
      dataRegistro,
      tempoMinutos,
      tempoFormatado,
    } = req.body ?? {};

    const sjNorm = sj ? normalizarSJ(sj) : null;
    const containerNorm = container ? norm(container) : null;

    if (!sjNorm || !validarFormatoSJ(sjNorm) || !containerNorm) {
      return res.status(400).json({
        error: "SJ inválido! Use 2 letras iniciais e 9 caracteres (ex: SJ1441/26).",
      });
    }

    try {
      if (containerNorm) {
        const existentes = await sql`
          SELECT id
          FROM historico
          WHERE sj = ${sjNorm} AND container = ${containerNorm} AND id != ${id}
        `;

        if (existentes.length > 0) {
          return res.status(409).json({
            error: "Este container já está cadastrado para este mesmo processo SJ/ZJ!",
          });
        }
      }

      await sql`
        UPDATE historico
        SET
          sj = ${sjNorm},
          container = ${container ? norm(container) : null},
          cte = ${cte ? norm(cte) : null},
          doca = ${doca ?? null},
          horaInicio = ${horaInicio ?? null},
          horaFinal = ${horaFinal ?? null},
          responsavel = ${responsavel ? norm(responsavel) : null},
          transportadora = ${transportadora ? norm(transportadora) : null},
          modalidade = ${modalidade ?? null},
          dataRegistro = ${dataRegistro ?? null},
          tempoMinutos = ${Number.isFinite(tempoMinutos) ? tempoMinutos : null},
          tempoFormatado = ${tempoFormatado ?? null}
        WHERE id = ${id}
      `;

      return res.json({ ok: true, id });
    } catch (err) {
      if (erroDuplicado(err)) {
        return res.status(409).json({
          error: "Este container jÃ¡ estÃ¡ cadastrado para este mesmo processo SJ/ZJ!",
        });
      }
      return res.status(500).json({ error: err.message });
    }
  }

  res.setHeader("Allow", "GET, POST, PUT, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
};
