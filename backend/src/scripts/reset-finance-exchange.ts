import mongoose from "mongoose";

const connection = await mongoose.createConnection(process.env.MONGODB_URI as string, {
  dbName: process.env.FINANCE_MONGODB_DB_NAME ?? "KrakenFinanceDB",
}).asPromise();

const exchangeCollections = [
  "financeassets",
  "financeaccounts",
  "financeledgerentries",
  "financeidempotencies",
  "financesequences",
  "financepricesnapshots",
];

try {
  const database = connection.db;
  if (!database) throw new Error("Não foi possível acessar o banco financeiro.");

  for (const collectionName of exchangeCollections) {
    const exists = await database.listCollections({ name: collectionName }, { nameOnly: true }).hasNext();
    if (exists) await database.collection(collectionName).drop();
  }

  const remaining = (await database.listCollections({}, { nameOnly: true }).toArray())
    .map((collection) => collection.name)
    .filter((name) => name.startsWith("finance"));
  console.log(`Exchange removida. Coleções financeiras preservadas: ${remaining.join(", ") || "nenhuma ainda"}.`);
} finally {
  await connection.close();
}
