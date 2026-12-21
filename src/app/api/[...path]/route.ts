import { NextRequest, NextResponse } from "next/server";
import { ObjectId, MongoServerError, MongoBulkWriteError } from "mongodb";
import { getDb, ensureIndexes } from "@/lib/mongodb";
import { COOKIE, MAX_AGE, checkPassword, createSession } from "@/lib/auth";
import { settingsSchema, studentSchema, scoreSchema } from "@/lib/validation";
import { resolveCategory } from "@/lib/categories";
import { monthlyWins, standings, standingsIndex } from "@/lib/standings";
import { weekFor } from "@/lib/dates";
import { saveScore } from "@/lib/scoreWrite";
import { loginWait } from "@/lib/loginAttempts";
import { duplicateFlags, normalizeName } from "@/lib/bulkImport";
import {
  categoryChecks,
  dateInWeek,
  newWeekSchema,
  weekUpdateSchema,
} from "@/lib/validation";
import { ZodError } from "zod";
type Ctx = { params: Promise<{ path: string[] }> };
const fail = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });
async function handle(req: NextRequest, ctx: Ctx) {
  try {
    const { path } = await ctx.params;
    const route = path.join("/");
    const method = req.method;
    if (route === "auth/login" && method === "POST") {
      const body = await req.json();
      const correct =
        typeof body?.password === "string" && checkPassword(body.password);
      const ip =
        req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
        req.headers.get("x-real-ip") ||
        "unknown";
      const wait = await loginWait(ip, correct);
      if (wait)
        return NextResponse.json(
          {
            error: `Çok fazla başarısız giriş. ${Math.ceil(wait / 60)} dakika sonra tekrar deneyin.`,
          },
          { status: 429, headers: { "Retry-After": String(wait) } },
        );
      if (!correct) return fail("Şifre hatalı.", 401);
      const res = NextResponse.json({ ok: true });
      res.cookies.set(COOKIE, createSession(), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: MAX_AGE,
      });
      return res;
    }
    if (route === "auth/logout" && method === "POST") {
      const res = NextResponse.redirect(new URL("/login", req.url), 303);
      res.cookies.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
      return res;
    }
    const db = await getDb();
    const settingsCol = db.collection("settings");
    const settings = await settingsCol.findOne({ _id: "app" } as never);
    if (!settings)
      return fail("Ayarlar bulunamadı. Önce seed komutunu çalıştırın.", 503);
    const students = db.collection("students"),
      weeks = db.collection("weeks"),
      scores = db.collection("scores");
    if (route === "settings") {
      if (method === "GET") return NextResponse.json(settings);
      if (method === "PUT") {
        const data = settingsSchema.parse(await req.json());
        await settingsCol.updateOne({ _id: "app" } as never, { $set: data });
        return NextResponse.json({
          ok: true,
          warnings: categoryChecks(data.categories).warnings,
        });
      }
    }
    if (route === "backup" && method === "GET") {
      const [s, w, sc] = await Promise.all([
        students.find().toArray(),
        weeks.find().toArray(),
        scores.find().toArray(),
      ]);
      return NextResponse.json({ settings, students: s, weeks: w, scores: sc });
    }
    if (route === "weeks" && method === "PUT") {
      const { weekKey, closed } = weekUpdateSchema.parse(await req.json());
      const week = await weeks.findOneAndUpdate(
        { weekKey },
        { $set: { closed } },
        { returnDocument: "after" },
      );
      return week ? NextResponse.json(week) : fail("Hafta bulunamadı.", 404);
    }
    if (route === "weeks") {
      if (method === "GET")
        return NextResponse.json(
          await weeks.find().sort({ weekKey: -1 }).toArray(),
        );
      if (method === "POST") {
        const body = newWeekSchema.parse(await req.json());
        const data = weekFor(body.date);
        await ensureIndexes();
        await weeks.updateOne(
          { weekKey: data.weekKey },
          {
            $setOnInsert: {
              ...data,
              environment: settings.defaultEnvironment,
              maxScore: settings.maxScore,
              closed: false,
              createdAt: new Date(),
            },
          },
          { upsert: true },
        );
        return NextResponse.json(
          await weeks.findOne({ weekKey: data.weekKey }),
        );
      }
    }
    if (route === "students" && method === "GET")
      return NextResponse.json(await students.find().toArray());

    const adding = route === "students" && method === "POST";
    const importing = route === "students/import" && method === "POST";
    const editing =
      path[0] === "students" &&
      path.length === 2 &&
      (method === "PATCH" || method === "PUT");
    if (adding || importing || editing) {
      const body = await req.json();
      if (editing && !ObjectId.isValid(path[1]))
        return fail("Geçersiz öğrenci.", 404);
      const id = editing ? new ObjectId(path[1]) : null;
      const original = id ? await students.findOne({ _id: id }) : null;
      if (id && !original) return fail("Öğrenci bulunamadı.", 404);
      if (
        !importing &&
        (!body || typeof body !== "object" || Array.isArray(body))
      )
        return fail("Geçersiz öğrenci.");
      const input = importing
        ? body
        : [method === "PATCH" ? { ...original, ...body } : body];
      if (!Array.isArray(input) || input.length > 1000)
        return fail("Geçersiz öğrenci listesi.");
      const rows = input.map((item) => {
        const data = studentSchema.parse(item);
        return { ...data, normalizedName: normalizeName(data.fullName) };
      });
      // Older students have no normalizedName. Check them too, without a migration.
      await students.createIndex(
        { normalizedName: 1, birthYear: 1 },
        {
          unique: true,
          partialFilterExpression: { normalizedName: { $type: "string" } },
        },
      );
      const existing = await students
        .find(
          {
            birthYear: { $in: rows.map((row) => row.birthYear) },
            ...(id ? { _id: { $ne: id } } : {}),
          },
          { projection: { fullName: 1, birthYear: 1 } },
        )
        .toArray();
      const duplicates = duplicateFlags(
        existing.map((r) => ({ fullName: r.fullName, birthYear: r.birthYear })),
        rows,
      );
      const conflict = () =>
        fail(
          "Bu ad soyad ve doğum yılında kayıtlı bir öğrenci zaten var.",
          409,
        );
      if (!importing && duplicates[0]) return conflict();
      try {
        if (importing) {
          const fresh = rows
            .filter((_, i) => !duplicates[i])
            .map((row) => ({ ...row, createdAt: new Date() }));
          const insertedCount = fresh.length
            ? (await students.insertMany(fresh, { ordered: false }))
                .insertedCount
            : 0;
          return NextResponse.json({
            insertedCount,
            skippedCount: rows.length - insertedCount,
          });
        }
        if (id) {
          await students.updateOne({ _id: id }, { $set: rows[0] });
          return NextResponse.json({ ok: true });
        }
        const result = await students.insertOne({
          ...rows[0],
          createdAt: new Date(),
        });
        return NextResponse.json({ id: result.insertedId });
      } catch (error) {
        if (importing && error instanceof MongoBulkWriteError) {
          const failures = error.result.getWriteErrors();
          if (
            failures.length &&
            failures.every((e) => e.code === 11000) &&
            !error.result.getWriteConcernError()
          ) {
            const insertedCount = error.result.insertedCount;
            return NextResponse.json({
              insertedCount,
              skippedCount: rows.length - insertedCount,
            });
          }
        }
        if (
          !importing &&
          error instanceof MongoServerError &&
          error.code === 11000
        )
          return conflict();
        throw error;
      }
    }
    if (path[0] === "students" && path.length === 2) {
      if (!ObjectId.isValid(path[1])) return fail("Geçersiz öğrenci.", 404);
      const id = new ObjectId(path[1]);
      if (method === "DELETE") {
        const deleted = await db.client.withSession((session) =>
          session.withTransaction(async () => {
            const result = await students.deleteOne({ _id: id }, { session });
            if (!result.deletedCount) return false;
            await scores.deleteMany({ studentId: id }, { session });
            return true;
          }),
        );
        return deleted
          ? NextResponse.json({ ok: true })
          : fail("Öğrenci bulunamadı.", 404);
      }
      if (method === "GET") {
        const student = await students.findOne({ _id: id });
        if (!student) return fail("Öğrenci bulunamadı.", 404);
        const [history, allWeeks, peers] = await Promise.all([
          scores.find({ studentId: id }).toArray(),
          weeks.find().toArray(),
          students.find({ gender: student.gender }, { projection: { fullName: 1, gender: 1 } }).toArray(),
        ]);
        const attempts = await scores.find({
          studentId: { $in: peers.map(p => p._id) },
          status: "present",
          categorySnapshot: { $in: [...new Set(history.map(s => s.categorySnapshot))] },
        }).toArray();
        const source = { settings, weeks: allWeeks, students: peers, scores: attempts };
        const wins = monthlyWins(JSON.parse(JSON.stringify(source)), id.toHexString());
        return NextResponse.json({ student, history, weeks: allWeeks, monthlyWins: wins });
      }
    }
    if (route === "scores" && (method === "POST" || method === "PUT")) {
      const data = scoreSchema.parse(await req.json());
      if (!ObjectId.isValid(data.studentId)) return fail("Geçersiz öğrenci.");
      const week = await weeks.findOne({ weekKey: data.weekKey });
      const student = await students.findOne({
        _id: new ObjectId(data.studentId),
      });
      if (!week || !student) return fail("Hafta veya öğrenci bulunamadı.", 404);
      if (week.closed) return fail("Hafta kapalı.");
      if (
        !dateInWeek(data.shotDate, {
          startDate: week.startDate,
          endDate: week.endDate,
        })
      )
        return fail(
          `Atış tarihi ${week.startDate} ile ${week.endDate} arasında olmalı.`,
        );
      if (
        data.status === "present" &&
        (data.score === null || data.score < 0 || data.score > week.maxScore)
      )
        return fail(`Puan 0 ile ${week.maxScore} arasında olmalı.`);
      if (data.status === "absent" && data.score !== null)
        return fail("Gelmedi kaydında puan boş olmalı.");
      const category = resolveCategory(
        {
          birthYear: student.birthYear,
          manualCategoryKey: student.manualCategoryKey,
        },
        settings.categories,
      );
      if (!category) return fail("Öğrencinin kategorisi bulunamadı.");
      const filter = { weekId: week._id, studentId: student._id };
      await ensureIndexes();
      const result = await saveScore(
        scores,
        filter,
        {
          score: data.score,
          status: data.status,
          targetType: data.targetType,
          categorySnapshot: category.key,
          bowTypeSnapshot: student.bowType,
          shotDate: data.shotDate,
        },
        settings.duplicateScorePolicy,
        !!data.confirmed,
      );
      if (result.keptExisting && settings.duplicateScorePolicy === "overwrite")
        return NextResponse.json(
          { ...result, error: "Mevcut kaydı değiştirmeyi onaylayın." },
          { status: 409 },
        );
      return NextResponse.json({
        ok: true,
        ...result,
        unchanged: result.keptExisting,
      });
    }
    if (
      method === "GET" &&
      path.length === 3 &&
      path[0] === "weeks" &&
      (path[2] === "report" || path[2] === "excel")
    ) {
      const week = await weeks.findOne({ weekKey: path[1] });
      if (!week) return fail("Hafta bulunamadı.", 404);
      const [allStudents, allScores, allWeeks] = await Promise.all([
        students.find().toArray(),
        scores.find().toArray(),
        weeks.find().toArray(),
      ]);
      const report = {
        week,
        settings,
        students: allStudents,
        scores: allScores,
        weeks: allWeeks,
      };
      if (path[2] === "report") return NextResponse.json(report);

      const period = req.nextUrl.searchParams.get("period");
      if (period !== null && !/^(all|[0-9]{4}-(0[1-9]|1[0-2]))$/.test(period))
        return fail("Geçersiz dönem.");
      const { resultsWorkbook, standingsWorkbook } = await import("@/lib/excel");
      // Serialize BSON identifiers exactly as in the poster's JSON response.
      const source = JSON.parse(JSON.stringify(report));
      const file = period
        ? await standingsWorkbook(standings(standingsIndex(source), period))
        : await resultsWorkbook(source);
      return new NextResponse(file, {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="gonok-${period ?? week.weekKey}-sonuclar.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return fail("Bulunamadı.", 404);
  } catch (e) {
    if (e instanceof SyntaxError) return fail("Geçersiz istek.");
    if (e instanceof ZodError) {
      const issue = e.issues[0];
      return fail(
        issue.code === "custom" ||
          issue.path.includes("shotDate") ||
          issue.path.includes("date")
          ? issue.message
          : "Girdi doğrulanamadı.",
      );
    }
    console.error(e);
    return fail("İşlem tamamlanamadı.", 500);
  }
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;

export const PATCH = handle;
export const DELETE = handle;
