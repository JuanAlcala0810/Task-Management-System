import { cleanSyntheticAccounts } from "./database-cleanup.js";

export default async function globalTeardown(): Promise<void> {
  await cleanSyntheticAccounts();
}
