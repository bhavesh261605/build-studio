import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";

/**
 * Document extraction provider. Swap this module to change OCR vendors.
 * Returns null fields when values are not visible; never guesses.
 */
export interface ExtractedFields {
  candidate_name: string | null; company_name: string | null; designation: string | null; department: string | null;
  location: string | null; annual_ctc: number | null; fixed_compensation: number | null; variable_compensation: number | null;
  joining_bonus: number | null; annual_bonus: number | null; joining_date: string | null; issue_date: string | null;
  authorized_signatory: string | null; offer_reference: string | null; issuer_email: string | null; full_text: string;
}

const s = { type: ["string", "null"] } as const;
const n = { type: ["number", "null"] } as const;
const schema = {
  type: "object", additionalProperties: false,
  properties: {
    candidate_name: s, company_name: s, designation: s, department: s, location: s,
    annual_ctc: n, fixed_compensation: n, variable_compensation: n, joining_bonus: n, annual_bonus: n,
    joining_date: { ...s, description: "YYYY-MM-DD" }, issue_date: { ...s, description: "YYYY-MM-DD" },
    authorized_signatory: s, offer_reference: s, issuer_email: s,
    full_text: { type: "string", description: "Plain transcription of the letter's text" },
  },
  required: ["candidate_name","company_name","designation","department","location","annual_ctc","fixed_compensation","variable_compensation","joining_bonus","annual_bonus","joining_date","issue_date","authorized_signatory","offer_reference","issuer_email","full_text"],
};

export type ExtractionOutcome = { ok: true; fields: ExtractedFields } | { ok: false; reason: string };

export async function extractOfferFields(bytes: Uint8Array, mime: string, fileName: string): Promise<ExtractionOutcome> {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b64 = btoa(bin);
  const media = mime === "application/pdf"
    ? { type: "input_file" as const, filename: fileName, file_data: `data:${mime};base64,${b64}` }
    : { type: "input_image" as const, detail: "high" as const, image_url: `data:${mime};base64,${b64}` };
  try {
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions: "You extract fields from employment offer letters. Report only values printed in the document; use null when absent. Amounts are annual numbers in the letter's currency without symbols or commas. Dates as YYYY-MM-DD. Do not judge authenticity.",
      input: [{ role: "user", content: [{ type: "input_text", text: "Extract the offer details from this letter." }, media] }],
      text: { format: { type: "json_schema", name: "offer_details", schema, strict: true } },
    });
    let out = "";
    for (const item of res.output ?? []) {
      if (item.type === "message") for (const c of item.content) if (c.type === "output_text") out += c.text;
    }
    if (!out) return { ok: false, reason: "The extraction service returned no data." };
    return { ok: true, fields: JSON.parse(out) as ExtractedFields };
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("extraction gateway error", e.code, e.httpStatus);
      return { ok: false, reason: e.httpStatus === 402 ? "Extraction is unavailable: AI credits are exhausted." : e.httpStatus === 429 ? "Extraction is busy. Try again in a minute." : "Extraction service is unavailable right now." };
    }
    console.error("extraction failed", e instanceof Error ? e.message : "unknown");
    return { ok: false, reason: "Could not read this document." };
  }
}
