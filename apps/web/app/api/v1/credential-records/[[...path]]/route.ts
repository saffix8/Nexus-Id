// Authored by Hussain Abdullah
import { backendProxy } from "@/lib/backendProxy";

// IF-002 credential records: API-014 register metadata (FR-007), API-015
// revocation status (FR-018), API-016 invalidate (FR-013). IDs and times only.
const handler = backendProxy("credential-records");

export const POST = handler;
