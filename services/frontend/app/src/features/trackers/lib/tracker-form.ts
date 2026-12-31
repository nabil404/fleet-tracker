import { z } from 'zod';
import { phoneNumberSchema } from '@/lib/phone-number';

export const trackerForm = z.object({ phoneNumber: phoneNumberSchema });
