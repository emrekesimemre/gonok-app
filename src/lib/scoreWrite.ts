import { ObjectId, type Collection } from "mongodb";
import { retryDuplicate } from "./mongodb";
import type { Settings } from "./types";
import type { Score } from "./report";

export async function saveScore(
  scores: Collection,
  filter: { weekId: ObjectId; studentId: ObjectId },
  values: Omit<Score, "weekId" | "studentId">,
  policy: Settings["duplicateScorePolicy"],
  confirmed: boolean,
) {
  // A unique token distinguishes an equal, retained score from this write even within one millisecond.
  const writeId = new ObjectId();
  const keep =
    policy === "keep_highest"
      ? {
          $and: [
            { $eq: ["$status", "present"] },
            { $gte: [{ $ifNull: ["$score", -1] }, values.score ?? -1] },
            { $ne: [{ $ifNull: ["$score", null] }, null] },
          ],
        }
      : confirmed
        ? false
        : { $ne: [{ $type: "$status" }, "missing"] };
  const record = await retryDuplicate(() =>
    scores.findOneAndUpdate(
      filter,
      [
        {
          $replaceWith: {
            $cond: [
              keep,
              "$$ROOT",
              {
                $mergeObjects: [
                  "$$ROOT",
                  { $literal: { ...values, writeId } },
                  { updatedAt: "$$NOW" },
                ],
              },
            ],
          },
        },
      ],
      { upsert: true, returnDocument: "after" },
    ),
  );
  if (!record) throw new Error("Puan kaydedilemedi.");
  const keptExisting = !writeId.equals(record.writeId);
  return { score: record, keptExisting };
}
