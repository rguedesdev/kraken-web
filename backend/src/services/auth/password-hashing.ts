import argon2 from "argon2";

// node-argon2 defaults to Argon2id when no type is provided.
const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

type PasswordVerification = {
  valid: boolean;
  needsRehash: boolean;
};

export async function hashPassword(value: string) {
  return argon2.hash(value, ARGON2_OPTIONS);
}

export async function verifyPassword(value: string, storedHash: string): Promise<PasswordVerification> {
  if (!storedHash.startsWith("$argon2id$")) return { valid: false, needsRehash: false };
  const valid = await argon2.verify(storedHash, value);
  return { valid, needsRehash: valid && argon2.needsRehash(storedHash, ARGON2_OPTIONS) };
}
