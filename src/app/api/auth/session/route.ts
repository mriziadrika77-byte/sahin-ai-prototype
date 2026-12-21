import { NextRequest, NextResponse } from "next/server";
import { isDashboardAuthConfigured, isRequestAuthenticated } from "@/lib/auth";

export async function GET(req: NextRequest) {
  void req.url;
  const configured = isDashboardAuthConfigured();
  const authenticated = configured ? await isRequestAuthenticated() : false;

  return NextResponse.json(
    {
      authConfigured: configured,
      authenticated,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
