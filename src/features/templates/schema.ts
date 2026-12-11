import { z } from 'zod';

export const FREQUENCIES = [
  'semanal',
  'quincenal',
  'mensual',
  'bimestral',
  'trimestral',
  'semestral',
  'anual',
  'cada_n_meses',
] as const;

export const templateSchema = z
  .object({
    kind: z.enum(['fijo', 'recibo', 'variable']),
    name: z.string().trim().min(1, 'Ponle un nombre').max(60, 'Máximo 60 caracteres'),
    amount: z.number({ message: 'Escribe un monto' }).int().positive('El monto debe ser mayor a 0'),
    categoryId: z.string().nullable(),
    groupId: z.string().nullable(),
    frequency: z.enum(FREQUENCIES).nullable(),
    everyNMonths: z.number().int().min(1).max(24).nullable(),
    dueDay: z.number().int().min(1).max(31).nullable(),
    dueDay2: z.number().int().min(1).max(31).nullable(),
    nextDueDate: z.string().nullable(),
    isAutopay: z.boolean(),
  })
  .refine((v) => v.kind === 'variable' || v.frequency !== null, {
    message: 'Elige cada cuándo se paga',
    path: ['frequency'],
  })
  .refine((v) => v.kind === 'variable' || v.dueDay !== null, {
    message: 'Elige el día de vencimiento',
    path: ['dueDay'],
  })
  .refine((v) => v.frequency !== 'cada_n_meses' || (v.everyNMonths ?? 0) >= 1, {
    message: 'Indica cada cuántos meses',
    path: ['everyNMonths'],
  })
  .refine((v) => v.frequency !== 'quincenal' || v.dueDay2 === null || v.dueDay2 !== v.dueDay, {
    message: 'Los dos días deben ser distintos',
    path: ['dueDay2'],
  });

export type TemplateFormValues = z.infer<typeof templateSchema>;
