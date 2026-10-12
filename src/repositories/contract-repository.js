import { ContractModel } from '../models/contract-model.js';
import { InstallmentModel } from '../models/installment-model.js';

export class ContractRepository {
  constructor(database) {
    this.database = database;
  }

  async initialize() {
    await this.database.query(`
      CREATE TABLE IF NOT EXISTS contracts (
        id text PRIMARY KEY,
        title text NOT NULL,
        client text NOT NULL,
        court_number text,
        notes text,
        total bigint NOT NULL CHECK (total > 0),
        received_amount bigint NOT NULL DEFAULT 0 CHECK (received_amount >= 0 AND received_amount <= total),
        received_at date,
        created date NOT NULL,
        archived boolean NOT NULL DEFAULT false,
        position integer NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await this.database.query(`
      ALTER TABLE contracts
      ADD COLUMN IF NOT EXISTS received_amount bigint NOT NULL DEFAULT 0 CHECK (received_amount >= 0 AND received_amount <= total)
    `);
    await this.database.query('ALTER TABLE contracts ADD COLUMN IF NOT EXISTS received_at date');
    await this.database.query(`
      CREATE TABLE IF NOT EXISTS contract_installments (
        contract_id text NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
        number integer NOT NULL CHECK (number > 0),
        due date NOT NULL,
        amount bigint NOT NULL CHECK (amount >= 0),
        paid_at date,
        PRIMARY KEY (contract_id, number)
      )
    `);

    await this.migrateLegacyCases();
  }

  async migrateLegacyCases() {
    const { rows } = await this.database.query(
      "SELECT to_regclass('public.guardiao_cases') IS NOT NULL AS exists",
    );
    if (!rows[0].exists) return;

    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        INSERT INTO contracts (
          id, title, client, court_number, notes, total, received_amount, received_at, created, archived, position
        )
        SELECT
          id,
          data->>'title',
          data->>'client',
          NULLIF(data->>'courtNumber', ''),
          NULLIF(data->>'notes', ''),
          (data->>'total')::bigint,
          COALESCE(NULLIF(data->>'receivedAmount', '')::bigint, 0),
          NULLIF(data->>'receivedAt', '')::date,
          COALESCE(NULLIF(data->>'created', '')::date, CURRENT_DATE),
          COALESCE((data->>'archived')::boolean, false),
          position
        FROM guardiao_cases
        ON CONFLICT (id) DO NOTHING
      `);
      await client.query(`
        INSERT INTO contract_installments (contract_id, number, due, amount, paid_at)
        SELECT
          legacy.id,
          (installment->>'number')::integer,
          (installment->>'due')::date,
          (installment->>'amount')::bigint,
          NULLIF(installment->>'paidAt', '')::date
        FROM guardiao_cases AS legacy
        CROSS JOIN LATERAL jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(legacy.data->'installments') = 'array' THEN legacy.data->'installments'
            ELSE '[]'::jsonb
          END
        ) AS installment
        ON CONFLICT (contract_id, number) DO NOTHING
      `);
      await client.query('DROP TABLE guardiao_cases');
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original migration error.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async checkConnection() {
    await this.database.query('SELECT 1');
  }

  async findAll(userId) {
    const { rows: contracts } = await this.database.query(`
      SELECT
        id,
        title,
        client,
        court_number AS "courtNumber",
        notes,
        total,
        received_amount AS "receivedAmount",
        to_char(received_at, 'YYYY-MM-DD') AS "receivedAt",
        to_char(created, 'YYYY-MM-DD') AS created,
        archived
      FROM contracts
      WHERE user_id = $1
      ORDER BY position ASC, id ASC
    `, [userId]);
    if (contracts.length === 0) return [];

    const ids = contracts.map((contract) => contract.id);
    const { rows: installments } = await this.database.query(`
      SELECT
        contract_id AS "contractId",
        number,
        to_char(due, 'YYYY-MM-DD') AS due,
        amount,
        to_char(paid_at, 'YYYY-MM-DD') AS "paidAt"
      FROM contract_installments
      WHERE contract_id = ANY($1::text[])
      ORDER BY contract_id ASC, number ASC
    `, [ids]);

    const installmentsByContract = new Map(ids.map((id) => [id, []]));
    for (const row of installments) {
      installmentsByContract.get(row.contractId).push(InstallmentModel.fromRow(row));
    }

    return contracts.map((contract) => ContractModel.fromRows(
      contract,
      installmentsByContract.get(contract.id),
    ));
  }

  async replaceAll(userId, contracts) {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM contracts WHERE user_id = $1', [userId]);
      if (contracts.length > 0) {
        await client.query(`
          INSERT INTO contracts (
            id, title, client, court_number, notes, total, received_amount, received_at, created, archived, position, user_id
          )
          SELECT * FROM unnest(
            $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
            $6::bigint[], $7::bigint[], $8::date[], $9::date[], $10::boolean[], $11::integer[], $12::uuid[]
          )
        `, [
          contracts.map((contract) => contract.id),
          contracts.map((contract) => contract.title),
          contracts.map((contract) => contract.client),
          contracts.map((contract) => contract.courtNumber ?? null),
          contracts.map((contract) => contract.notes ?? null),
          contracts.map((contract) => contract.total),
          contracts.map((contract) => contract.receivedAmount ?? 0),
          contracts.map((contract) => contract.receivedAt ?? null),
          contracts.map((contract) => contract.created),
          contracts.map((contract) => contract.archived ?? false),
          contracts.map((_, position) => position),
          contracts.map(() => userId),
        ]);

        const installments = contracts.flatMap((contract) => contract.installments.map((item) => ({
          contractId: contract.id,
          ...item,
        })));
        if (installments.length > 0) {
          await client.query(`
            INSERT INTO contract_installments (contract_id, number, due, amount, paid_at)
            SELECT * FROM unnest(
              $1::text[], $2::integer[], $3::date[], $4::bigint[], $5::date[]
            )
          `, [
            installments.map((item) => item.contractId),
            installments.map((item) => item.number),
            installments.map((item) => item.due),
            installments.map((item) => item.amount),
            installments.map((item) => item.paidAt ?? null),
          ]);
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Keep the original database error.
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
