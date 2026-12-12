import { userServiceMethood } from "../services/userService";

// The credentials vault: the signed-in person's own saved logins.

export type Credential = {
  id: string;
  title: string;
  url: string;
  projectId: string | null;
  projectName: string | null;
  isConfidential: boolean;
  // null for a confidential one until it is revealed.
  username: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CredentialSecret = { username: string; secret: string; notes: string };

export type CredentialInput = {
  title: string;
  url: string;
  username: string;
  secret: string;
  notes: string;
  project_id: string | null;
  is_confidential: boolean;
};

// The server's 403 when a confidential credential needs the emailed code.
export const VERIFY_REQUIRED = "Verify with the code sent to your email first";

export const needsVerification = (error: unknown) =>
  (error as { response?: { status?: number; data?: { message?: string } } })?.response?.data?.message ===
  VERIFY_REQUIRED;

export const errorMessage = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export const fetchCredentials = async () => {
  const response = await userServiceMethood.getJson("/credentials");
  return response.data?.data as { credentials: Credential[]; unlockedUntil: string | null };
};

export const revealCredential = async (id: string) => {
  const response = await userServiceMethood.getJson("/credentials/reveal", { id });
  return response.data?.data as CredentialSecret;
};

export const createCredential = async (data: CredentialInput) => {
  const response = await userServiceMethood.postJson("/credentials", data);
  return response.data?.data as { id: string };
};

export const updateCredential = async (id: string, data: CredentialInput) => {
  const response = await userServiceMethood.patchTask(`/credentials?id=${encodeURIComponent(id)}`, data);
  return response.data?.data as { id: string };
};

export const deleteCredential = async (id: string) => {
  const response = await userServiceMethood.deleteTask(`/credentials?id=${encodeURIComponent(id)}`);
  return response.data?.data as { id: string };
};

export const sendVaultCode = async () => {
  const response = await userServiceMethood.postJson("/credentials/send-code", {});
  return response.data?.data as { email: string; expiresInMinutes: number };
};

export const verifyVaultCode = async (code: string) => {
  const response = await userServiceMethood.postJson("/credentials/verify-code", { code });
  return response.data?.data as { unlockedUntil: string };
};

export const lockVault = async () => {
  await userServiceMethood.postJson("/credentials/lock", {});
};
