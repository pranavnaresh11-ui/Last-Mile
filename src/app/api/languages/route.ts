import { LanguagesResponseSchema } from "@/contracts";
import languagesFixture from "@/contracts/fixtures/languages.json";
import { validatedJson } from "@/core/util/apiResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return validatedJson(LanguagesResponseSchema, languagesFixture);
}
