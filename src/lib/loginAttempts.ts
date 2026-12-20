import { getDb, retryDuplicate } from "./mongodb";
const windowMs = 15 * 60 * 1000;
const limit = 10;

export async function loginWait(ip: string, correct: boolean) {
  const attempts = (await getDb()).collection<{
    _id: string;
    failures: Date[];
    expiresAt: Date;
  }>("login_attempts");
  await attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const now = new Date(),
    cutoff = new Date(now.getTime() - windowMs);
  // TTL cleanup can lag. Only count failures inside the sliding window.
  const previous = await retryDuplicate(() =>
    attempts.findOneAndUpdate(
      { _id: ip },
      [
        {
          $set: {
            failures: {
              $filter: {
                input: { $ifNull: ["$failures", []] },
                as: "time",
                cond: { $gt: ["$$time", cutoff] },
              },
            },
          },
        },
        {
          $set: {
            failures: {
              $cond: [
                { $gte: [{ $size: "$failures" }, limit] },
                "$failures",
                correct ? [] : { $concatArrays: ["$failures", [now]] },
              ],
            },
          },
        },
        {
          $set: {
            expiresAt: {
              $add: [
                { $ifNull: [{ $arrayElemAt: ["$failures", -1] }, new Date(0)] },
                windowMs,
              ],
            },
          },
        },
      ],
      { upsert: true, returnDocument: "before" },
    ),
  );
  const recent = previous?.failures.filter((d) => d > cutoff) ?? [];
  if (recent.length < limit) return 0;
  return Math.max(
    1,
    Math.ceil(
      (Math.min(...recent.map((d) => d.getTime())) - cutoff.getTime()) / 1000,
    ),
  );
}
