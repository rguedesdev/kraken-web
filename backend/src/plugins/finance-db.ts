import mongoose from "mongoose";

const uri = process.env.MONGODB_URI as string;

const FinanceDB = mongoose.createConnection(uri, {
  dbName: process.env.FINANCE_MONGODB_DB_NAME ?? "KrakenFinanceDB",
});

FinanceDB.on("connected", () => {
  console.log("Conectado ao KrakenFinanceDB");
});

FinanceDB.on("error", (error) => {
  console.log("Erro na conexão ao KrakenFinanceDB:", error);
});

export { FinanceDB };
