import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Alert, Switch, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { CategoryGrid } from '@/components/CategoryGrid';
import { DayPicker } from '@/components/DayPicker';
import { MoneyInput } from '@/components/MoneyInput';
import {
  Banner,
  Button,
  Card,
  Field,
  OptionPill,
  Row,
  Screen,
  Segmented,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import type { Category, GroupRow, PeriodRow, Profile, TemplateRow } from '@/features/data/mappers';
import { deactivateTemplate, saveTemplate } from '@/features/data/mutations';
import {
  useCategories,
  useCurrentPeriodRow,
  useGroups,
  useProfile,
  useTemplates,
} from '@/features/data/queries';
import { askNotificationPermissionOnce } from '@/features/notifications/permissions';
import { FREQUENCIES, templateSchema, type TemplateFormValues } from '@/features/templates/schema';
import {
  formatShortDate,
  FREQUENCY_LABELS,
  isScheduledKind,
  monthStep,
  nextDueDate,
  nextDueOptions,
  parseISODate,
  todayIn,
  type TemplateKind,
} from '@/lib/finance';
import { spacing, useTheme } from '@/theme';

const KIND_OPTIONS: { value: TemplateKind; label: string }[] = [
  { value: 'fijo', label: 'Fijo' },
  { value: 'recibo', label: 'Recibo' },
  { value: 'variable', label: 'Presupuesto' },
];

const KIND_HELP: Record<TemplateKind, string> = {
  fijo: 'Mismo monto y misma fecha: renta, Netflix, gimnasio.',
  recibo:
    'Fecha fija, monto que cambia: luz, agua, gas. Estimamos el monto con tus recibos anteriores.',
  variable: 'Un tope que gastas en muchas compras: súper, gasolina.',
};

const NAME_HINT: Record<TemplateKind, string> = {
  fijo: 'Renta, Netflix, gimnasio…',
  recibo: 'Luz, agua, gas…',
  variable: 'Súper, gasolina…',
};

export default function TemplateForm() {
  const { id, kind: kindParam } = useLocalSearchParams<{ id: string; kind?: string }>();
  const templates = useTemplates();
  const categories = useCategories();
  const groups = useGroups();
  const profile = useProfile();
  const { period } = useCurrentPeriodRow();
  if (!templates.data || !categories.data || !groups.data || !profile.data) return <LoadState />;
  const existing = id === 'nuevo' ? undefined : templates.data.find((t) => t.id === id);
  if (id !== 'nuevo' && !existing) return <LoadState />;
  return (
    <Form
      key={id}
      existing={existing}
      defaultKind={kindParam === 'variable' || kindParam === 'recibo' ? kindParam : 'fijo'}
      data={{
        categories: categories.data,
        groups: groups.data,
        profile: profile.data,
        period,
        hasFixed: templates.data.some((t) => isScheduledKind(t.kind) && t.is_active),
      }}
    />
  );
}

type FormProps = {
  existing: TemplateRow | undefined;
  defaultKind: TemplateKind;
  data: {
    categories: Category[];
    groups: GroupRow[];
    profile: Profile;
    period: PeriodRow | undefined;
    hasFixed: boolean;
  };
};

function Form({ existing, defaultKind, data }: FormProps) {
  const router = useRouter();
  const userId = useUserId();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const today = todayIn(data.profile.timezone);

  const initialNext =
    existing && isScheduledKind(existing.kind) && existing.frequency && existing.anchor_date
      ? nextDueDate(
          {
            frequency: existing.frequency,
            dueDay: existing.due_day ?? 1,
            dueDay2: existing.due_day2,
            anchorDate: existing.anchor_date,
            everyNMonths: existing.every_n_months,
          },
          today,
        )
      : null;

  const { control, handleSubmit, setValue, formState } = useForm<TemplateFormValues>({
    resolver: zodResolver(templateSchema),
    defaultValues: {
      kind: existing?.kind ?? defaultKind,
      name: existing?.name ?? '',
      amount: existing?.amount ?? 0,
      categoryId: existing?.category_id ?? null,
      groupId: existing?.group_id ?? null,
      frequency: existing?.frequency ?? (isScheduledKind(defaultKind) ? 'mensual' : null),
      everyNMonths: existing?.every_n_months ?? null,
      dueDay: existing?.due_day ?? parseISODate(today).day,
      dueDay2: existing?.due_day2 ?? null,
      nextDueDate: initialNext,
      isAutopay: existing?.is_autopay ?? false,
    },
  });

  const kind = useWatch({ control, name: 'kind' });
  const scheduled = isScheduledKind(kind);
  const frequency = useWatch({ control, name: 'frequency' });
  const dueDay = useWatch({ control, name: 'dueDay' });
  const everyN = useWatch({ control, name: 'everyNMonths' });
  const step = frequency ? (monthStep({ frequency, everyNMonths: everyN }) ?? 1) : 1;
  const dueOptions = useMemo(
    () => (step > 1 && dueDay ? nextDueOptions(dueDay, step, today) : []),
    [step, dueDay, today],
  );

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const nextDue =
        isScheduledKind(v.kind) && step > 1
          ? v.nextDueDate && dueOptions.includes(v.nextDueDate)
            ? v.nextDueDate
            : (dueOptions[0] ?? null)
          : null;
      await saveTemplate({
        userId,
        profile: data.profile,
        currentPeriod: data.period,
        existing,
        input: {
          ...v,
          frequency: isScheduledKind(v.kind) ? v.frequency : null,
          nextDueDate: nextDue,
        },
      });
      if (isScheduledKind(v.kind) && !data.hasFixed) await askNotificationPermissionOnce();
      await qc.invalidateQueries();
      router.back();
    } catch {
      setError('No pudimos guardar. Intenta de nuevo.');
    }
  });

  const onDelete = () => {
    if (!existing) return;
    Alert.alert(
      `¿Quitar ${existing.name}?`,
      'Dejará de generar pagos. Lo que ya pagaste se queda en tu historial.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Quitar',
          style: 'destructive',
          onPress: async () => {
            await deactivateTemplate(existing, data.period);
            await qc.invalidateQueries();
            router.back();
          },
        },
      ],
    );
  };

  const noun = data.profile.period_type === 'quincenal' ? 'quincena' : 'mes';

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: existing ? existing.name : 'Nuevo gasto' }} />
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      {!existing || isScheduledKind(existing.kind) ? (
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <>
              <Segmented<TemplateKind>
                options={
                  existing ? KIND_OPTIONS.filter((o) => o.value !== 'variable') : KIND_OPTIONS
                }
                value={field.value}
                onChange={(k) => {
                  field.onChange(k);
                  if (isScheduledKind(k) !== isScheduledKind(field.value)) {
                    setValue('frequency', isScheduledKind(k) ? 'mensual' : null);
                  }
                }}
              />
              <T variant="caption">{KIND_HELP[field.value]}</T>
            </>
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <Field
            label="Nombre"
            placeholder={NAME_HINT[kind]}
            value={field.value}
            onChangeText={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="amount"
        render={({ field, fieldState }) => (
          <MoneyInput
            label={
              kind === 'fijo'
                ? 'Monto'
                : kind === 'recibo'
                  ? 'Monto de tu último recibo'
                  : `Presupuesto por ${noun}`
            }
            value={field.value || null}
            onChange={(c) => field.onChange(c ?? 0)}
            error={fieldState.error?.message}
          />
        )}
      />
      <T variant="label">Categoría</T>
      <Controller
        control={control}
        name="categoryId"
        render={({ field }) => (
          <CategoryGrid
            categories={data.categories}
            selectedId={field.value}
            onSelect={(c) => field.onChange(c.id)}
          />
        )}
      />

      {scheduled ? (
        <Card style={{ gap: spacing.md }}>
          <T variant="label">¿Cada cuándo se paga?</T>
          <Controller
            control={control}
            name="frequency"
            render={({ field, fieldState }) => (
              <>
                <Row style={{ flexWrap: 'wrap' }}>
                  {FREQUENCIES.map((f) => (
                    <OptionPill
                      key={f}
                      label={FREQUENCY_LABELS[f]}
                      selected={field.value === f}
                      onPress={() => field.onChange(f)}
                    />
                  ))}
                </Row>
                {fieldState.error ? (
                  <T variant="caption" color={colors.danger}>
                    {fieldState.error.message}
                  </T>
                ) : null}
              </>
            )}
          />
          {frequency === 'cada_n_meses' ? (
            <Controller
              control={control}
              name="everyNMonths"
              render={({ field, fieldState }) => (
                <Field
                  label="¿Cada cuántos meses?"
                  keyboardType="number-pad"
                  value={field.value ? String(field.value) : ''}
                  onChangeText={(t) => {
                    const n = parseInt(t.replace(/\D/g, ''), 10);
                    field.onChange(Number.isFinite(n) ? n : null);
                  }}
                  error={fieldState.error?.message}
                />
              )}
            />
          ) : null}
          {frequency !== 'semanal' ? (
            <Controller
              control={control}
              name="dueDay"
              render={({ field }) => (
                <DayPicker
                  label={frequency === 'quincenal' ? 'Primer día de pago' : 'Día de vencimiento'}
                  value={field.value ?? 1}
                  onChange={field.onChange}
                />
              )}
            />
          ) : (
            <T variant="caption">Se paga cada 7 días a partir de hoy.</T>
          )}
          {frequency === 'quincenal' ? (
            <Controller
              control={control}
              name="dueDay2"
              render={({ field, fieldState }) => (
                <>
                  <DayPicker
                    label="Segundo día de pago (opcional: 15 días después)"
                    value={field.value ?? 0}
                    onChange={field.onChange}
                  />
                  {fieldState.error ? (
                    <T variant="caption" color={colors.danger}>
                      {fieldState.error.message}
                    </T>
                  ) : null}
                </>
              )}
            />
          ) : null}
          {dueOptions.length > 1 ? (
            <Controller
              control={control}
              name="nextDueDate"
              render={({ field }) => (
                <>
                  <T variant="label">¿Cuándo es el próximo cobro?</T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    {dueOptions.map((d, i) => (
                      <OptionPill
                        key={d}
                        label={`${formatShortDate(d)} ${d.slice(0, 4)}`}
                        selected={field.value ? field.value === d : i === 0}
                        onPress={() => field.onChange(d)}
                      />
                    ))}
                  </Row>
                </>
              )}
            />
          ) : null}
          <T variant="caption">
            Si el día no existe en el mes (ej. 31 en abril), vence el último día.
          </T>
          <Controller
            control={control}
            name="isAutopay"
            render={({ field }) => (
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }}>Domiciliado</T>
                  <T variant="caption">
                    {kind === 'recibo'
                      ? 'Se marca pagado solo en su fecha con el estimado. Si llega distinto, corrige el monto.'
                      : 'Se marca pagado solo en su fecha.'}
                  </T>
                </View>
                <Switch
                  value={field.value}
                  onValueChange={field.onChange}
                  trackColor={{ true: colors.link, false: colors.inputBorder }}
                  accessibilityLabel="Domiciliado"
                />
              </Row>
            )}
          />
          {data.groups.length > 0 ? (
            <Controller
              control={control}
              name="groupId"
              render={({ field }) => (
                <>
                  <T variant="label">Grupo (opcional)</T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    <OptionPill
                      label="Sin grupo"
                      selected={!field.value}
                      onPress={() => field.onChange(null)}
                    />
                    {data.groups.map((g) => (
                      <OptionPill
                        key={g.id}
                        label={g.name}
                        selected={field.value === g.id}
                        onPress={() => field.onChange(g.id)}
                      />
                    ))}
                  </Row>
                </>
              )}
            />
          ) : null}
        </Card>
      ) : null}

      <Button title="Guardar" onPress={onSubmit} loading={formState.isSubmitting} />
      {existing ? (
        <Button title="Quitar este gasto" variant="danger" icon="trash" onPress={onDelete} />
      ) : null}
    </Screen>
  );
}
