import { QueryClient } from '@tanstack/react-query';

/**
 * Cliente único de TanStack Query. Los datos se guardan en el celular (ver OfflineProvider),
 * así que al abrir sin internet se ven los últimos datos.
 * - gcTime largo: lo guardado no se borra mientras no haya internet.
 * - networkMode "online" (por defecto): sin conexión las consultas esperan en lugar de fallar.
 */
// Ojo: no pasar de ~24 días. gcTime usa setTimeout y un valor mayor a 2^31 ms se dispara al
// instante (borraría lo restaurado al abrir sin internet).
export const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 20; // 20 días

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, gcTime: CACHE_MAX_AGE },
  },
});
