import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { expiryStatus } from '@/lib/expiry';
import { showRefusal } from '@/lib/fleet-problems';
import { showDone } from '@/lib/toast';
import { useStartMaintenance } from '../queries';

const maintenanceForm = z.object({
  reason: z.string().trim().min(1, { error: () => i18n.t('vehicles:problems.reason') }),
  expectedBackOn: z
    .string()
    .refine((day) => day !== '' && expiryStatus(day) !== 'expired', {
      error: () => i18n.t('vehicles:problems.expectedBack'),
    }),
});

/** Sends a vehicle to the workshop. Its drivers are free from then on. */
export function MaintenanceForm({
  id,
  name,
  onDone,
}: {
  id: string;
  name: string;
  onDone: () => void;
}) {
  const { t } = useTranslation(['vehicles', 'common']);
  const start = useStartMaintenance(id);
  const { formState, handleSubmit, register, setError } = useForm({
    resolver: zodResolver(maintenanceForm),
    defaultValues: { reason: '', expectedBackOn: '' },
  });
  const save = handleSubmit((values) =>
    start.mutate(values, {
      onSuccess: () => {
        showDone(t('done.inMaintenance', { name }));
        onDone();
      },
      onError: (error) => showRefusal(error, ['reason', 'expectedBackOn'], setError),
    }),
  );
  return (
    <form noValidate className="flex flex-col gap-3 pt-2" onSubmit={save}>
      <TextField
        label={t('maintenance.reason')}
        placeholder={t('maintenance.reasonHint')}
        maxLength={200}
        autoFocus
        error={formState.errors.reason?.message}
        {...register('reason')}
      />
      <TextField
        label={t('maintenance.expectedBack')}
        type="date"
        error={formState.errors.expectedBackOn?.message}
        {...register('expectedBackOn')}
      />
      <Button type="submit" busy={start.isPending}>
        {t(start.isPending ? 'common:form.saving' : 'maintenance.save')}
      </Button>
    </form>
  );
}
