import type { Me } from '@tracker/types/company';
import { z } from 'zod';
import type { PhotoChange } from '@/hooks/use-photo-field';
import i18n from '@/i18n';
import { optionalPhoneSchema } from '@/lib/phone-number';

export const profileForm = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => i18n.t('settings:profile.nameMissing') }),
  phoneNumber: optionalPhoneSchema,
  photo: z.custom<PhotoChange>(),
});
export type ProfileForm = z.infer<typeof profileForm>;

/** The fields that a refusal of the API can be about. */
export const REFUSED_FIELDS = ['name', 'phoneNumber'] as const;

export const formOf = ({ name, phoneNumber }: Me['user']): ProfileForm => ({
  name,
  phoneNumber: phoneNumber ?? '',
  photo: null,
});

/** The photo has a request of its own. */
export const bodyOf = ({ name, phoneNumber }: ProfileForm) => ({
  name,
  phoneNumber: phoneNumber || null,
});
export type ProfileBody = ReturnType<typeof bodyOf>;
