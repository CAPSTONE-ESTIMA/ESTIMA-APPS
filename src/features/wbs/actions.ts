"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  createWbsNode,
  createWorkItem,
  deleteWbsNode,
  deleteWorkItem,
  updateWbsNode,
  updateWorkItem,
} from "@/server/services/wbs.service";
import type { WbsNodeInput, WorkItemInput } from "./schema";

export type WbsActionResult = { ok: true } | { ok: false; error: string };

function formatWbsError(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? "Data WBS / Work Item tidak valid.";
  }
  const pgError = err as { code?: string; cause?: { code?: string }; constraint?: string };
  if ((pgError?.code ?? pgError?.cause?.code) === "23505") {
    return "Kode sudah digunakan pada proyek ini. Gunakan kode unik lain.";
  }
  if (err instanceof Error) {
    if (err.message === "Unauthenticated") {
      return "Sesi Anda telah berakhir. Silakan login kembali.";
    }
    if (err.message === "Forbidden") {
      return "Akses ditolak. Diperlukan role Project Control atau Project Manager.";
    }
    return err.message;
  }
  return "Terjadi kesalahan pada server saat memproses WBS.";
}

export async function createWbsNodeAction(
  projectId: string,
  input: WbsNodeInput
): Promise<WbsActionResult> {
  try {
    await createWbsNode(projectId, input);
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWbsError(err) };
  }
}

export async function updateWbsNodeAction(
  projectId: string,
  nodeId: string,
  input: WbsNodeInput
): Promise<WbsActionResult> {
  try {
    await updateWbsNode(projectId, nodeId, input);
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWbsError(err) };
  }
}

export async function deleteWbsNodeAction(
  projectId: string,
  nodeId: string
): Promise<WbsActionResult> {
  try {
    await deleteWbsNode(projectId, nodeId);
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWbsError(err) };
  }
}

export async function createWorkItemAction(
  projectId: string,
  input: WorkItemInput
): Promise<WbsActionResult> {
  try {
    await createWorkItem(projectId, input);
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWbsError(err) };
  }
}

export async function updateWorkItemAction(
  projectId: string,
  itemId: string,
  input: WorkItemInput
): Promise<WbsActionResult> {
  try {
    await updateWorkItem(projectId, itemId, input);
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWbsError(err) };
  }
}

export async function deleteWorkItemAction(
  projectId: string,
  itemId: string
): Promise<WbsActionResult> {
  try {
    await deleteWorkItem(projectId, itemId);
    revalidatePath("/wbs");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatWbsError(err) };
  }
}
