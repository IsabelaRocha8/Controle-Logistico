const { neon } = require("@neondatabase/serverless");

function obterDatabaseUrl() {
  const candidatos = [
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_URL_NON_POOLING",
    "POSTGRES_PRISMA_URL",
    "NEON_DATABASE_URL",
  ];

  for (const nome of candidatos) {
    if (process.env[nome]) {
      return { nome, valor: process.env[nome] };
    }
  }

  return null;
}

const dbConfig = obterDatabaseUrl();
const sql = dbConfig ? neon(dbConfig.valor) : null;

let tabelasInicializadas = false;

async function garantirTabelas() {
  if (!sql) {
    throw new Error(
      "URL do banco não encontrada. Configure DATABASE_URL ou POSTGRES_URL."
    );
  }

  if (tabelasInicializadas) return;

  await sql`
    CREATE TABLE IF NOT EXISTS historico (
      id SERIAL PRIMARY KEY,
      sj TEXT NOT NULL,
      container TEXT NOT NULL,
      cte TEXT NOT NULL,
      doca TEXT NOT NULL,
      horaInicio TEXT,
      horaFinal TEXT,
      responsavel TEXT,
      transportadora TEXT,
      modalidade TEXT,
      dataRegistro TEXT,
      tempoMinutos INTEGER,
      tempoFormatado TEXT
    );
  `;

  await sql`CREATE INDEX IF NOT EXISTS idx_historico_container ON historico (container);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_historico_sj_container ON historico (sj, container);`;

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ux_historico_sj_container_pair'
          AND conrelid = 'historico'::regclass
      ) AND NOT EXISTS (
        SELECT 1
        FROM historico
        GROUP BY sj, container
        HAVING COUNT(*) > 1
      ) THEN
        ALTER TABLE historico
          ADD CONSTRAINT ux_historico_sj_container_pair UNIQUE (sj, container);
      END IF;
    END
    $$;
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS previsoesChegada (
      id SERIAL PRIMARY KEY,
      status TEXT NOT NULL,
      sj TEXT NOT NULL,
      conteudo TEXT,
      container TEXT NOT NULL,
      dataPrevisao TEXT,
      transportadora TEXT,
      usuario TEXT,
      modalImportacao TEXT,
      dataChegada TEXT,
      dataRegistro TEXT,
      horaRegistro TEXT
    );
  `;

  await sql`CREATE INDEX IF NOT EXISTS idx_previsoes_container ON previsoesChegada (container);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_previsoes_sj_container ON previsoesChegada (sj, container);`;

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ux_previsoes_sj_container_pair'
          AND conrelid = 'previsoesChegada'::regclass
      ) AND NOT EXISTS (
        SELECT 1
        FROM previsoesChegada
        GROUP BY sj, container
        HAVING COUNT(*) > 1
      ) THEN
        ALTER TABLE previsoesChegada
          ADD CONSTRAINT ux_previsoes_sj_container_pair UNIQUE (sj, container);
      END IF;
    END
    $$;
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS nilsGerados (
      id SERIAL PRIMARY KEY,
      numeroNIL TEXT NOT NULL,
      data TEXT NOT NULL,
      hora TEXT NOT NULL,
      usuario TEXT NOT NULL,
      dados TEXT NOT NULL
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS nil_print_history (
      id SERIAL PRIMARY KEY,
      numero_nil TEXT NOT NULL,
      referencia_sj TEXT,
      referencia_container TEXT,
      usuario TEXT NOT NULL,
      data TEXT NOT NULL,
      hora TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `;

  await sql`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_encrypted TEXT
  `;

  await sql`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS versao_sessao INTEGER DEFAULT 1
  `;

  await sql`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'users'
          AND column_name = 'senha_visivel'
      ) THEN
        EXECUTE 'ALTER TABLE public.users ALTER COLUMN senha_visivel DROP NOT NULL';
      END IF;
    END $$;
  `;

  await sql`
    UPDATE users
    SET versao_sessao = 1
    WHERE versao_sessao IS NULL
  `;

  await sql`
    ALTER TABLE users
    ALTER COLUMN versao_sessao SET DEFAULT 1
  `;

  await sql`
    DO $$
    DECLARE
      constraint_name TEXT;
    BEGIN
      FOR constraint_name IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace ns ON ns.oid = rel.relnamespace
        WHERE ns.nspname = 'public'
          AND rel.relname = 'users'
          AND con.contype = 'c'
          AND EXISTS (
            SELECT 1
            FROM unnest(con.conkey) AS key(attnum)
            JOIN pg_attribute attr
              ON attr.attrelid = con.conrelid
             AND attr.attnum = key.attnum
            WHERE attr.attname = 'role'
          )
      LOOP
        EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', constraint_name);
      END LOOP;
    END $$;
  `;

  await sql`
    ALTER TABLE users
    ALTER COLUMN role TYPE TEXT
    USING role::TEXT
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS sessoes_ativas (
      device_id TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL,
      usuario_nome TEXT NOT NULL,
      perfil TEXT NOT NULL,
      pagina_atual TEXT NOT NULL,
      ultimo_acesso TIMESTAMP DEFAULT NOW(),
      desconectado BOOLEAN DEFAULT FALSE
    )
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ADD COLUMN IF NOT EXISTS usuario_id INTEGER
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ADD COLUMN IF NOT EXISTS usuario_nome TEXT
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ADD COLUMN IF NOT EXISTS perfil TEXT
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ADD COLUMN IF NOT EXISTS pagina_atual TEXT
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMP DEFAULT NOW()
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ADD COLUMN IF NOT EXISTS desconectado BOOLEAN DEFAULT FALSE
  `;

  await sql`
    DO $$
    DECLARE
      constraint_name TEXT;
    BEGIN
      FOR constraint_name IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace ns ON ns.oid = rel.relnamespace
        WHERE ns.nspname = 'public'
          AND rel.relname = 'sessoes_ativas'
          AND con.contype = 'c'
          AND EXISTS (
            SELECT 1
            FROM unnest(con.conkey) AS key(attnum)
            JOIN pg_attribute attr
              ON attr.attrelid = con.conrelid
             AND attr.attnum = key.attnum
            WHERE attr.attname = 'perfil'
          )
      LOOP
        EXECUTE format(
          'ALTER TABLE public.sessoes_ativas DROP CONSTRAINT %I',
          constraint_name
        );
      END LOOP;
    END $$;
  `;

  await sql`
    ALTER TABLE sessoes_ativas
    ALTER COLUMN perfil TYPE TEXT
    USING perfil::TEXT
  `;

  tabelasInicializadas = true;
}

module.exports = {
  sql,
  dbConfig,
  garantirTabelas,
};
