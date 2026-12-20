import { MongoClient, MongoServerError } from "mongodb";
const cache = globalThis as typeof globalThis & {
  mongoPromise?: Promise<MongoClient>;
};
export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI ayarlanmamış.");
  cache.mongoPromise ??= new MongoClient(uri).connect().catch((e) => {
    cache.mongoPromise = undefined;
    throw e;
  });
  return (await cache.mongoPromise).db(process.env.MONGODB_DB || "gonok");
}
export async function ensureIndexes() {
  const db = await getDb();
  await Promise.all([
    db.collection("weeks").createIndex({ weekKey: 1 }, { unique: true }),
    db
      .collection("scores")
      .createIndex({ weekId: 1, studentId: 1 }, { unique: true }),
  ]);
}

export async function retryDuplicate<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000)
      return operation();
    throw error;
  }
}
