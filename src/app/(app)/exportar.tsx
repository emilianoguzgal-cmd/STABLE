import { useState } from 'react';

import { ProGate } from '@/components/ProLocked';
import { Banner, Button, Card, OptionPill, Row, Screen, Segmented, T } from '@/components/ui';
import { exportExcel, exportMonthPdf } from '@/features/export/service';
import { monthLabel, recentMonths } from '@/lib/export/report';
import { todayIn } from '@/lib/finance';
import { spacing, useTheme } from '@/theme';

/** Exportar (Pro): resumen del mes en PDF y movimientos en Excel. */
export default function Exportar() {
  return (
    <Screen edges={[]}>
      <ProGate feature="exportar">
        <ExportOptions />
      </ProGate>
    </Screen>
  );
}

function ExportOptions() {
  const { colors } = useTheme();
  const months = recentMonths(todayIn(), 12);
  const [month, setMonth] = useState(months[0] ?? '');
  const [scope, setScope] = useState<'mes' | 'todo'>('mes');
  const [busy, setBusy] = useState<'pdf' | 'excel' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (kind: 'pdf' | 'excel') => {
    setBusy(kind);
    setMsg(null);
    try {
      if (kind === 'pdf') {
        await exportMonthPdf(month, colors.primary);
        setMsg({ ok: true, text: 'PDF listo' });
      } else {
        const n = await exportExcel(scope === 'mes' ? month : null);
        setMsg({ ok: true, text: `Excel listo · ${n} movimientos` });
      }
    } catch {
      setMsg({ ok: false, text: 'No pudimos exportar. Intenta de nuevo.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {msg ? (
        <Banner
          tone={msg.ok ? 'positive' : 'warning'}
          icon={msg.ok ? 'checkmark-circle' : 'alert-circle'}
          title={msg.text}
        />
      ) : null}
      <T variant="label">Mes</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {months.map((m) => (
          <OptionPill
            key={m}
            label={monthLabel(m)}
            selected={month === m}
            onPress={() => setMonth(m)}
          />
        ))}
      </Row>

      <Card style={{ gap: spacing.sm }}>
        <T variant="subtitle">Resumen en PDF</T>
        <T variant="caption">
          Ingresos, gastos por categoría y movimientos de {monthLabel(month)}.
        </T>
        <Button
          title="Crear PDF"
          icon="document-text-outline"
          onPress={() => run('pdf')}
          loading={busy === 'pdf'}
          disabled={busy !== null}
        />
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <T variant="subtitle">Movimientos en Excel</T>
        <Segmented
          options={[
            { value: 'mes', label: 'Ese mes' },
            { value: 'todo', label: 'Todos' },
          ]}
          value={scope}
          onChange={setScope}
        />
        <T variant="caption">Con fecha, categoría, monto en pesos y moneda original.</T>
        <Button
          title="Crear Excel"
          icon="grid-outline"
          variant="secondary"
          onPress={() => run('excel')}
          loading={busy === 'excel'}
          disabled={busy !== null}
        />
      </Card>
      <T variant="caption" align="center">
        Se abre el menú para compartir: guárdalo en Archivos, mándalo por WhatsApp o correo.
      </T>
    </>
  );
}
