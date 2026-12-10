import { cleanSyntheticAccounts, prepareArtifactDirectory } from "./database-cleanup.js";

export default async function globalSetup(): Promise<void> {
  await prepareArtifactDirectory();
  await cleanSyntheticAccounts();
}
