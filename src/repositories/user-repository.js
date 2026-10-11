export class UserRepository {
  constructor(database) { this.database = database; }

  async initialize() {
    await this.database.query(`
      CREATE TABLE IF NOT EXISTS users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        email text NOT NULL UNIQUE,
        password_hash text,
        google_sub text UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await this.database.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash text PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await this.database.query('ALTER TABLE contracts ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE CASCADE');
    await this.database.query('CREATE INDEX IF NOT EXISTS contracts_user_position_idx ON contracts(user_id, position)');
    await this.database.query(`
      UPDATE contracts AS contract
      SET user_id = NULL
      FROM users AS account
      WHERE contract.user_id = account.id
        AND contract.updated_at < account.created_at
    `);
  }

  async create({ name, email, passwordHash }) {
    const { rows } = await this.database.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
      [name, email, passwordHash],
    );
    return rows[0];
  }

  async findByEmail(email) {
    const { rows } = await this.database.query('SELECT id, name, email, password_hash AS "passwordHash", google_sub AS "googleSub" FROM users WHERE email = $1', [email]);
    return rows[0] ?? null;
  }

  async findById(id) {
    const { rows } = await this.database.query('SELECT id, name, email FROM users WHERE id = $1', [id]);
    return rows[0] ?? null;
  }

  async findOrCreateGoogle({ sub, name, email }) {
    const { rows } = await this.database.query(`
      INSERT INTO users (name, email, google_sub) VALUES ($1, $2, $3)
      ON CONFLICT (email) DO UPDATE SET google_sub = COALESCE(users.google_sub, EXCLUDED.google_sub)
      RETURNING id, name, email, google_sub AS "googleSub"
    `, [name, email, sub]);
    if (rows[0].googleSub !== sub) {
      const error = new Error('Este e-mail já está vinculado a outra conta Google.');
      error.statusCode = 409;
      throw error;
    }
    return rows[0];
  }

  async createResetToken(userId, tokenHash, expiresAt) {
    await this.database.query('DELETE FROM password_reset_tokens WHERE user_id = $1 OR expires_at < now()', [userId]);
    await this.database.query('INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt]);
  }

  async resetPassword(tokenHash, passwordHash) {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query('SELECT user_id FROM password_reset_tokens WHERE token_hash = $1 AND expires_at > now() FOR UPDATE', [tokenHash]);
      if (!rows[0]) {
        const error = new Error('Link inválido ou expirado. Solicite uma nova recuperação.');
        error.statusCode = 400;
        throw error;
      }
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, rows[0].user_id]);
      await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [rows[0].user_id]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
}
