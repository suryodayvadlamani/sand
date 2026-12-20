import { INPUT_LIMITS } from '@sanvad/domain';
import { z } from 'zod';

export const experienceLevelSchema = z.enum(['student', 'early', 'mid', 'senior', 'lead']);
export type ExperienceLevel = z.infer<typeof experienceLevelSchema>;

export const updateProfileSchema = z
  .strictObject({
    targetRole: z.string().trim().min(2).max(INPUT_LIMITS.targetRoleMaxChars),
    experienceLevel: experienceLevelSchema,
    yearsOfExperience: z.number().int().min(0).max(50),
    skills: z
      .array(z.string().trim().min(1).max(INPUT_LIMITS.skillMaxChars))
      .max(INPUT_LIMITS.maxSkills),
    experienceSummary: z.string().trim().max(INPUT_LIMITS.experienceMaxChars),
  })
  .meta({ id: 'UpdateProfile' });
export type UpdateProfile = z.infer<typeof updateProfileSchema>;

export const profileSchema = z
  .object({ ...updateProfileSchema.shape, updatedAt: z.iso.datetime() })
  .meta({ id: 'Profile' });
export type Profile = z.infer<typeof profileSchema>;

/** Purposes a person can consent to separately, as the DPDP Act requires. */
export const consentPurposeSchema = z.enum(['ai_processing', 'product_emails']);
export type ConsentPurpose = z.infer<typeof consentPurposeSchema>;

/** Bump when the privacy notice changes in a way that needs fresh consent. */
export const CONSENT_VERSION = '2026-12-20';

export const recordConsentSchema = z
  .strictObject({
    purpose: consentPurposeSchema,
    granted: z.boolean(),
    version: z.literal(CONSENT_VERSION),
  })
  .meta({ id: 'RecordConsent' });
export type RecordConsent = z.infer<typeof recordConsentSchema>;

export const consentSchema = z
  .object({
    purpose: consentPurposeSchema,
    granted: z.boolean(),
    version: z.string(),
    recordedAt: z.iso.datetime(),
  })
  .meta({ id: 'Consent' });
export type Consent = z.infer<typeof consentSchema>;

/** Everything a client needs to decide where to send a signed-in person. */
export const meSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(['user', 'admin']),
    profile: profileSchema.nullable(),
    consents: z.array(consentSchema),
    creditBalance: z.number().int(),
  })
  .meta({ id: 'Me' });
export type Me = z.infer<typeof meSchema>;
