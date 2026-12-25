import { env } from 'cloudflare:workers';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { eq } from 'drizzle-orm';
import { team } from '~/handrail.config';
import { db } from '~/db';
import * as schema from '~/db/schema';
import { sendAuthEmail } from '~/lib/auth-email';
import { verifyImportedPassword } from '~/lib/imported-password';

export const isOwnerEmail = (email: string) =>
  team.ownerEmails.some(
    (owner) => owner.toLowerCase() === email.toLowerCase()
  );

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL || undefined,
  secret: env.BETTER_AUTH_SECRET || undefined,
  advanced: {
    defaultCookieAttributes: {
      sameSite: 'none',
      secure: true,
      partitioned: true
    }
  },
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: {
    enabled: true,
    // Sign-up is closed. Writers join with an invitation; see src/server/team.ts.
    disableSignUp: true,
    password: { verify: verifyImportedPassword }
  },
  databaseHooks: {
    user: {
      create: {
        // A sign-in code may create an account only for an owner listed in the
        // config file.
        before: async (newUser) => {
          if (!isOwnerEmail(newUser.email)) return false;
          const name = newUser.name || newUser.email.split('@')[0]!;
          return { data: { ...newUser, name, role: 'owner' } };
        }
      }
    }
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      async sendVerificationOTP({ email, otp, type }) {
        // Strangers get the same answer as teammates, but no email.
        if (!isOwnerEmail(email)) {
          const [known] = await db
            .select({ role: schema.user.role })
            .from(schema.user)
            .where(eq(schema.user.email, email.toLowerCase()));
          if (known?.role !== 'owner' && known?.role !== 'writer') return;
        }
        await sendAuthEmail({
          email,
          otp,
          type: type === 'change-email' ? 'email-verification' : type
        });
      }
    }),
    admin(),
    // Must be the last plugin so it can attach Set-Cookie to responses.
    tanstackStartCookies()
  ]
});
