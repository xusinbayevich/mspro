import { Pool, type PoolClient } from "pg";

type SqlRow = Record<string, unknown>;

export interface SqlQuery extends PromiseLike<SqlRow[]> {
  execute(client?: PoolClient): Promise<SqlRow[]>;
}

export interface SqlClient {
  (strings: TemplateStringsArray, ...values: unknown[]): SqlQuery;

  transaction(queries: SqlQuery[]): Promise<SqlRow[][]>;
  /**
   * Bitta tranzaksiya ichida bir necha so‘rovni oraliq natijaga qarab bajaradi.
   *
   * `transaction()` so‘rovlar ro‘yxatini oldindan talab qiladi; bu esa
   * "avval tekshir, keyin yoz" mantiqi uchun kerak — masalan advisory lock
   * ostida urinishlar sonini hisoblab, so‘ng qaror qabul qilish.
   */
  begin<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class DeferredQuery implements SqlQuery {
  private execution: Promise<SqlRow[]> | null = null;

  constructor(
    private readonly pool: Pool,
    private readonly text: string,
    private readonly values: unknown[],
    /** Tranzaksiyaga bog‘langan so‘rov shu client’da bajariladi. */
    private readonly boundClient?: PoolClient,
  ) {}

  execute(client?: PoolClient): Promise<SqlRow[]> {
    const target = client ?? this.boundClient;
    if (target) {
      return target
        .query<SqlRow>(this.text, this.values)
        .then((result) => result.rows);
    }

    if (!this.execution) {
      this.execution = this.pool
        .query<SqlRow>(this.text, this.values)
        .then((result) => result.rows);
    }

    return this.execution;
  }

  then<TResult1 = SqlRow[], TResult2 = never>(
    onfulfilled?:
      | ((value: SqlRow[]) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

function compile(strings: TemplateStringsArray, values: unknown[]): string {
  let text = strings[0] || "";
  for (let index = 0; index < values.length; index++) {
    text += `$${index + 1}${strings[index + 1] || ""}`;
  }
  return text;
}

export function createPgSql(connectionString: string): SqlClient {
  const configuredMax = Number(process.env.DB_POOL_MAX || 10);
  const max = Number.isFinite(configuredMax)
    ? Math.max(1, Math.min(50, configuredMax))
    : 10;

  const sslMode = process.env.DATABASE_SSL?.trim().toLowerCase();

  const pool = new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    /*
     * `verify` — sertifikat tekshiriladi (masofadagi baza uchun to‘g‘ri tanlov).
     * `require` — shifrlash bor, lekin sertifikat tekshirilmaydi; faqat baza
     * ishonchli tarmoq ichida bo‘lganda ishlatilsin.
     * `disable` — Docker tarmog‘i ichidagi local Postgres uchun.
     */
    ...(sslMode === "verify"
      ? { ssl: { rejectUnauthorized: true } }
      : sslMode === "require"
        ? { ssl: { rejectUnauthorized: false } }
        : sslMode === "disable"
          ? { ssl: false }
          : {}),
  });

  /*
   * Bo'sh turgan ulanish uzilsa (baza qayta ishga tushdi, tarmoq bir zum
   * uzildi, bulutdagi baza bo'sh ulanishni yopdi), Pool `error` hodisasini
   * chiqaradi. Tinglovchi bo'lmasa Node butun jarayonni o'ldiradi — bitta
   * uzilgan ulanish uchun server to'liq yiqilardi.
   *
   * Bu yerda faqat qayd qilinadi: Pool buzilgan ulanishni o'zi tashlab
   * yuboradi va keyingi so'rov uchun yangisini ochadi.
   */
  pool.on("error", (err) => {
    console.error("[pg] bo‘sh ulanish uzildi, keyingi so‘rovda yangisi ochiladi:", err.message);
  });

  /*
   * Band (tranzaksiya uchun `pool.connect()` bilan olingan) ulanish uzilsa,
   * xato Pool'ga emas, shu client'ning o'ziga chiqadi. Pool faqat bo'sh
   * ulanishlarni tinglaydi — band ulanishda tinglovchi yo'q edi va Node
   * butun serverni yiqitardi ("Unhandled 'error' event"): baza bir zum
   * uzilsa, hamma o'quvchi uchun sayt to'xtardi. Endi har bir ulanishga
   * ochilganidayoq doimiy tinglovchi qo'yiladi; so'rovning o'zi baribir
   * xato bilan tugaydi va 500 qaytaradi.
   */
  pool.on("connect", (client) => {
    client.on("error", (err) => {
      console.error("[pg] band ulanish uzildi:", err.message);
    });
  });

  /**
   * Tranzaksiya xato bilan tugadi — ROLLBACK qilinadi. Ulanishning o'zi
   * uzilgan bo'lsa ROLLBACK ham yiqiladi: u asl xatoni yashirmasligi kerak,
   * buzilgan ulanish esa Pool'ga qaytarilmay yo'q qilinadi.
   */
  async function orqagaQaytar(client: PoolClient): Promise<Error | undefined> {
    try {
      await client.query("ROLLBACK");
      return undefined;
    } catch (err) {
      return err instanceof Error ? err : new Error(String(err));
    }
  }

  /** Bitta client’ga bog‘langan sql — `begin()` callback’i ichida ishlatiladi. */
  function boundSql(client: PoolClient): SqlClient {
    const tx = ((
      strings: TemplateStringsArray,
      ...values: unknown[]
    ): SqlQuery =>
      new DeferredQuery(pool, compile(strings, values), values, client)) as SqlClient;

    tx.transaction = async (queries: SqlQuery[]) => {
      const results: SqlRow[][] = [];
      for (const query of queries) {
        results.push(await query.execute(client));
      }
      return results;
    };
    // Ichma-ich `begin()` yangi tranzaksiya ochmaydi — o‘sha tranzaksiyada qoladi.
    tx.begin = <T,>(fn: (inner: SqlClient) => Promise<T>) => fn(tx);
    tx.close = async () => {};

    return tx;
  }

  const sql = ((
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): SqlQuery =>
    new DeferredQuery(pool, compile(strings, values), values)) as SqlClient;

  sql.transaction = async (queries: SqlQuery[]) => {
    const client = await pool.connect();
    let buzuq: Error | undefined;

    try {
      await client.query("BEGIN");

      const results: SqlRow[][] = [];
      for (const query of queries) {
        results.push(await query.execute(client));
      }

      await client.query("COMMIT");
      return results;
    } catch (error) {
      buzuq = await orqagaQaytar(client);
      throw error;
    } finally {
      client.release(buzuq);
    }
  };

  sql.begin = async <T,>(fn: (tx: SqlClient) => Promise<T>): Promise<T> => {
    const client = await pool.connect();
    let buzuq: Error | undefined;

    try {
      await client.query("BEGIN");
      const result = await fn(boundSql(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      buzuq = await orqagaQaytar(client);
      throw error;
    } finally {
      client.release(buzuq);
    }
  };

  sql.close = () => pool.end();

  return sql;
}
