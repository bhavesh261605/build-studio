import { supabase } from "@/integrations/supabase/client";
import { validateUploadFile } from "@/lib/validation";

export async function uploadEvidence(userId: string, reportId: string, file: File) {
  const v = validateUploadFile(file);
  if (v) throw new Error(v);
  const path = `${userId}/${reportId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80)}`;
  const { error } = await supabase.storage.from("fraud-evidence").upload(path, file, { contentType: file.type });
  if (error) throw new Error("Evidence upload failed.");
  const { error: e2 } = await supabase.from("fraud_evidence").insert({ report_id: reportId, uploaded_by: userId, storage_path: path, file_name: file.name });
  if (e2) throw new Error("Could not attach evidence.");
}

