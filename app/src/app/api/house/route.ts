import { house } from "@/lib/server";

/** Public address of the house wallet, so the UI can tell house-hosted races apart. */
export async function GET() {
  try {
    return Response.json({ address: house().keypair.publicKey.toBase58() });
  } catch {
    return Response.json({ address: null });
  }
}
