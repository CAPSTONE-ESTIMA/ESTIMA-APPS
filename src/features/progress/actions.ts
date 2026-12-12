"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { reviewProgressEntry, submitProgressEntry } from "@/server/services/progress.service";
import type { ProgressEntryInput, ProgressReviewInput } from "./schema";

export type ProgressActionResult = { ok: true } | { ok: false; error: string };

function formatProgressError(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? "Data pengajuan progress tidak valid.";
  }
  if (err instanceof Error) {
    if (err.message === "Unauthenticated") return "Sesi Anda telah berakhir. Silakan login kembali.";
    if (err.message === "Forbidden") return "Akses ditolak untuk role Anda pada proyek ini.";
    return err.message;
  }
  return "Terjadi kesalahan pada server saat memproses progress.";
}

function revalidateProgressViews() {
  revalidatePath("/planning");
  revalidatePath("/wbs");
  revalidatePath("/dashboard");
}

export async function submitProgressAction(
  projectId: string,
  input: ProgressEntryInput
): Promise<ProgressActionResult> {
  try {
    await submitProgressEntry(projectId, input);
    revalidateProgressViews();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatProgressError(err) };
  }
}

export async function reviewProgressAction(
  projectId: string,
  entryId: string,
  input: ProgressReviewInput
): Promise<ProgressActionResult> {
  try {
    await reviewProgressEntry(projectId, entryId, input);
    revalidateProgressViews();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatProgressError(err) };
  }
}
