import { NextResponse } from "next/server";
import { claudeStatus } from "@/lib/llm/claude";
import { ollamaStatus } from "@/lib/llm/ollama";

export const dynamic = "force-dynamic";

/**
 * Reports which providers can be used. Only booleans and model names.
 */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ ollama: await ollamaStatus(), claude: claudeStatus() });
}
