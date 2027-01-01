import mongoose from "mongoose";

const uri = process.env.MONGODB_URI as string;

const KrakenDB = mongoose.createConnection(uri, {
  dbName: "KrakenDB",
});

KrakenDB.on("connected", () => {
  console.log("Conectado ao KrakenDB");
});

KrakenDB.on("error", (error) => {
  console.log("Erro na conexão ao KrakenDB:", error);
});

export { KrakenDB };
