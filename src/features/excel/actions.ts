"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  commitExcelImportBatch,
  createExcelProfile,
  createProjectShellPresetProfile,
  deleteExcelProfile,
  updateExcelProfile,
} from "@/server/services/excel.service";
import type { ExcelCommitBatchInput, ExcelImportProfileInput } from "./schema";

export type ExcelActionResult = { ok: true } | { ok: false; error: string };
export type ExcelCommitActionResult =
  | { ok: true; batchId: string; insertedCount: number }
  | { ok: false; error: string };

function formatExcelError(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? "Konfigurasi profil Excel tidak valid.";
  }
  const pgError = err as { code?: string; cause?: { code?: string } };
  if ((pgError?.code ?? pgError?.cause?.code) === "23505") {
    return "Kombinasi Nama Profil dan Versi sudah terdaftar pada proyek ini.";
  }
  if (err instanceof Error) {
    if (err.message === "Unauthenticated") {
      return "Sesi Anda telah berakhir. Silakan login kembali.";
    }
    if (err.message === "Forbidden") {
      return "Akses ditolak. Diperlukan role Project Control, Planner, atau Project Manager.";
    }
    return err.message;
  }
  return "Terjadi kesalahan pada server saat memproses profil Excel.";
}

export async function createExcelProfileAction(
  projectId: string,
  input: ExcelImportProfileInput
): Promise<ExcelActionResult> {
  try {
    await createExcelProfile(projectId, input);
    revalidatePath("/excel-integration");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatExcelError(err) };
  }
}

export async function createProjectShellPresetAction(projectId: string): Promise<ExcelActionResult> {
  try {
    await createProjectShellPresetProfile(projectId);
    revalidatePath("/excel-integration");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatExcelError(err) };
  }
}

export async function updateExcelProfileAction(
  projectId: string,
  profileId: string,
  input: ExcelImportProfileInput
): Promise<ExcelActionResult> {
  try {
    await updateExcelProfile(projectId, profileId, input);
    revalidatePath("/excel-integration");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatExcelError(err) };
  }
}

export async function deleteExcelProfileAction(
  projectId: string,
  profileId: string
): Promise<ExcelActionResult> {
  try {
    await deleteExcelProfile(projectId, profileId);
    revalidatePath("/excel-integration");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatExcelError(err) };
  }
}

export async function commitExcelImportBatchAction(
  projectId: string,
  input: ExcelCommitBatchInput
): Promise<ExcelCommitActionResult> {
  try {
    const result = await commitExcelImportBatch(projectId, input);
    revalidatePath("/excel-integration");
    revalidatePath("/planning");
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    revalidatePath("/reports");
    revalidatePath("/administration");
    return {
      ok: true,
      batchId: result.batch.id,
      insertedCount: result.insertedCount,
    };
  } catch (err) {
    return { ok: false, error: formatExcelError(err) };
  }
}
