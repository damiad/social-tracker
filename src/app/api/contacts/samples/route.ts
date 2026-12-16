import { requireIdentity } from "../../../../../cursor/identity";
import {
  SAMPLE_PEOPLE,
  clearSampleContacts,
  createContact,
  listContacts,
} from "../../../../lib/contacts";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await clearSampleContacts(identity.sub);
  const contacts = await listContacts(identity.sub);
  return Response.json(
    { contacts },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await clearSampleContacts(identity.sub);
  for (const person of SAMPLE_PEOPLE) {
    await createContact(identity.sub, person, true);
  }
  const contacts = await listContacts(identity.sub);
  return Response.json(
    { contacts },
    { headers: { "cache-control": "private, no-store" } },
  );
}
