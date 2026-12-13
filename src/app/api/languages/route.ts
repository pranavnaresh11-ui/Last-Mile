import { CONTRACT_VERSION, LanguagesResponseSchema } from "@/contracts";
import { listLanguageInfos } from "@/core/languages";
import { apiError, validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return validatedJson(LanguagesResponseSchema, {
      contractVersion: CONTRACT_VERSION,
      languages: listLanguageInfos(),
    });
  } catch {
    return apiError("internal", "The language list could not be loaded on the server.", 500);
  }
}
