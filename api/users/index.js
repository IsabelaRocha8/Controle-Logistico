const bcrypt = require("bcryptjs");
const { sql, garantirTabelas } = require("../../lib/db");
const { getCurrentUser } = require("../../lib/auth");
const { encryptPassword, decryptPassword } = require("../../lib/passwordVault");

module.exports = async (req, res) => {
  try {
    await garantirTabelas();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  const me = await getCurrentUser(req);
  const meRole = String(me?.role || '').trim().toUpperCase();
  if (!me || meRole !== "ADMIN") {
    return res.status(403).json({ error: "Acesso restrito a administradores." });
  }

  if (req.method === "GET") {
    try {
      const rows =
        await sql`SELECT id, username, role, is_active, password_encrypted, created_at, updated_at FROM users ORDER BY id ASC`;
      return res.json(rows.map(({ password_encrypted, ...user }) => ({
        ...user,
        password: password_encrypted ? decryptPassword(password_encrypted) : null,
      })));
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  if (req.method === "POST") {
    const { username, password, role, is_active } = req.body ?? {};
    const normalizedRole = String(role || '').trim().toUpperCase();

    if (!username || !password || !normalizedRole) {
      return res
        .status(400)
        .json({ error: "Campos obrigatórios: username, password, role." });
    }

    const validRoles = ["ADMIN", "SUPERVISOR", "OPERADOR 2", "OPERADOR", "IMPORTACAO", "CADASTRO_NIL", "VISUALIZADOR"];
    if (!validRoles.includes(normalizedRole)) {
      return res.status(400).json({ error: "Role inválida." });
    }

    try {
      const hash = await bcrypt.hash(password, 10);
      const encryptedPassword = encryptPassword(password);

      const result = await sql`
        INSERT INTO users (username, password_hash, password_encrypted, role, is_active)
        VALUES (${String(username).trim()}, ${hash}, ${encryptedPassword}, ${normalizedRole}, ${is_active ?? true})
        RETURNING id, username, role, is_active, created_at, updated_at
      `;

      return res.status(201).json({ ...result[0], password });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
};
