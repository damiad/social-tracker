import { requireIdentity } from "../../../../../cursor/identity";
import { deleteContact, updateContact } from "../../../../lib/contacts";
import type { ContactInput } from "../../../../lib/types";

export const dynamic = "force-dynamic";

function validateInput(body: unknown): ContactInput | string {
  if (!body || typeof body !== "object") return "invalid_body";
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  const city = typeof b.city === "string" ? b.city.trim() : "";
  const countryCode =
    typeof b.countryCode === "string" ? b.countryCode.trim() : "";
  const countryName =
    typeof b.countryName === "string" ? b.countryName.trim() : "";
  const lat = Number(b.lat);
  const lon = Number(b.lon);
  if (!name) return "name_required";
  if (!city || !countryCode || !countryName) return "location_required";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "coords_required";
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return "coords_invalid";
  return {
    name,
    city,
    countryCode,
    countryName,
    lat,
    lon,
    rating: b.rating == null ? null : Number(b.rating),
    note: typeof b.note === "string" ? b.note : null,
    links: Array.isArray(b.links) ? (b.links as ContactInput["links"]) : [],
  };
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "invalid_json" },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }

  const input = validateInput(body);
  if (typeof input === "string") {
    return Response.json(
      { error: input },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }

  const contact = await updateContact(identity.sub, id, input);
  if (!contact) {
    return Response.json(
      { error: "not_found" },
      { status: 404, headers: { "cache-control": "private, no-store" } },
    );
  }
  return Response.json(
    { contact },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await requireIdentity(_request);
  if (identity instanceof Response) return identity;

  const { id } = await context.params;
  const ok = await deleteContact(identity.sub, id);
  if (!ok) {
    return Response.json(
      { error: "not_found" },
      { status: 404, headers: { "cache-control": "private, no-store" } },
    );
  }
  return new Response(null, {
    status: 204,
    headers: { "cache-control": "private, no-store" },
  });
}
