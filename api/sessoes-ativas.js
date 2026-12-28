const { sql, garantirTabelas } = require("../lib/db");
const { getCurrentUser } = require("../lib/auth");

module.exports = async (req, res) => {
  try {
    await garantirTabelas();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  const me = await getCurrentUser(req);
  if (!me) {
    return res.status(401).json({ error: "Sessão inválida ou encerrada." });
  }

  const meRole = String(me.role || "").trim().toUpperCase();

  if (req.method === "GET") {
    if (meRole !== "ADMIN") {
      return res.status(403).json({ error: "Acesso restrito a administradores." });
    }

    try {
      const sessions = await sql`
        SELECT device_id, usuario_id, usuario_nome, perfil, pagina_atual, ultimo_acesso
        FROM sessoes_ativas
        WHERE ultimo_acesso >= NOW() - INTERVAL '2 minutes'
          AND desconectado = FALSE
        ORDER BY ultimo_acesso DESC
      `;
      return res.json({ total: sessions.length, sessions });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "POST") {
    const { device_id, pagina_atual } = req.body ?? {};
    if (!device_id || !pagina_atual) {
      return res.status(400).json({ error: "device_id e pagina_atual são obrigatórios." });
    }

    try {
      const current = await sql`
        SELECT desconectado
        FROM sessoes_ativas
        WHERE device_id = ${String(device_id)}
        LIMIT 1
      `;

      if (current[0]?.desconectado) {
        return res.status(401).json({ error: "Sessão desconectada." });
      }

      await sql`
        INSERT INTO sessoes_ativas (
          device_id, usuario_id, usuario_nome, perfil, pagina_atual, ultimo_acesso, desconectado
        )
        VALUES (
          ${String(device_id)}, ${me.id}, ${me.username},
          ${String(me.role).trim().toUpperCase()}, ${String(pagina_atual)}, NOW(), FALSE
        )
        ON CONFLICT (device_id) DO UPDATE SET
          usuario_id = EXCLUDED.usuario_id,
          usuario_nome = EXCLUDED.usuario_nome,
          perfil = EXCLUDED.perfil,
          pagina_atual = EXCLUDED.pagina_atual,
          ultimo_acesso = EXCLUDED.ultimo_acesso,
          desconectado = FALSE
      `;
      return res.json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "DELETE") {
    const deviceId = String(req.query.device_id || "").trim();
    const disconnect = String(req.query.disconnect || "") === "true";
    if (!deviceId) {
      return res.status(400).json({ error: "device_id é obrigatório." });
    }

    if (disconnect) {
      if (meRole !== "ADMIN") {
        return res.status(403).json({ error: "Acesso restrito a administradores." });
      }

      try {
        await sql`
          UPDATE sessoes_ativas
          SET desconectado = TRUE
          WHERE device_id = ${deviceId}
        `;
        return res.json({ ok: true });
      } catch (err) {
        return res.status(500).json({ error: err.message });
      }
    }

    try {
      await sql`
        DELETE FROM sessoes_ativas
        WHERE device_id = ${deviceId} AND usuario_id = ${me.id}
      `;
      return res.json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
};
