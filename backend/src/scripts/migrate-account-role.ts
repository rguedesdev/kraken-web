import { KrakenDB } from "../plugins/mongoose";

async function migrateAccountRole() {
  await KrakenDB.asPromise();

  const result = await KrakenDB.collection("users").updateMany(
    { accountType: "AEGIS" },
    { $set: { accountType: "HADES" } },
  );

  console.log(`Migração concluída: ${result.modifiedCount} conta(s) atualizada(s) para HADES.`);
}

migrateAccountRole()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await KrakenDB.close();
  });
