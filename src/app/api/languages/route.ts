import { CONTRACT_VERSION, LanguagesResponseSchema } from "@/contracts";
import { listLanguageInfos } from "@/core/languages";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return validatedJson(LanguagesResponseSchema, {
    contractVersion: CONTRACT_VERSION,
    languages: listLanguageInfos(),
  });
}
