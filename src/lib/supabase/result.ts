interface PgError {
  message: string;
}

/** Regresa los datos o lanza si hubo error / no hay datos. */
export function must<R extends { data: unknown; error: PgError | null }>(
  res: R,
): NonNullable<R['data']> {
  if (res.error) throw new Error(res.error.message);
  if (res.data === null || res.data === undefined) throw new Error('Sin datos');
  return res.data as NonNullable<R['data']>;
}

/** Lanza si hubo error (para insert/update/delete sin select). */
export function ok(res: { error: PgError | null }): void {
  if (res.error) throw new Error(res.error.message);
}
