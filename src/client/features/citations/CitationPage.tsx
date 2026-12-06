import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { QueryState } from "@/client/components/QueryState";
import {
  createCitationLocation,
  listCitationDirectories,
  listCitationLocations,
  setCitationManualState,
} from "@/serverFunctions/citations";

type LocationInput = Parameters<typeof createCitationLocation>[0]["data"];
const fields: {
  key: keyof LocationInput;
  label: string;
  placeholder?: string;
}[] = [
  { key: "name", label: "Business name" },
  { key: "address", label: "Street address" },
  { key: "city", label: "City" },
  { key: "region", label: "State", placeholder: "NY" },
  { key: "postcode", label: "ZIP code" },
  { key: "phone", label: "Phone" },
  { key: "website", label: "Website", placeholder: "https://example.com" },
  { key: "primaryCategory", label: "Primary category" },
  { key: "latitude", label: "Latitude" },
  { key: "longitude", label: "Longitude" },
];

function formText(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}

export function CitationPage({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [locationId, setLocationId] = useState("");
  const [adding, setAdding] = useState(false);
  const locations = useQuery({
    queryKey: ["citations", projectId, "locations"],
    queryFn: () => listCitationLocations({ data: { projectId } }),
  });
  const activeId = locations.data?.some(
    (location) => location.id === locationId,
  )
    ? locationId
    : locations.data?.[0]?.id;
  const directories = useQuery({
    queryKey: ["citations", projectId, "directories", activeId],
    queryFn: () =>
      listCitationDirectories({ data: { projectId, locationId: activeId! } }),
    enabled: Boolean(activeId),
  });
  const create = useMutation({
    mutationFn: (data: LocationInput) => createCitationLocation({ data }),
    onSuccess: async (location) => {
      await queryClient.invalidateQueries({
        queryKey: ["citations", projectId, "locations"],
      });
      setLocationId(location.id);
      setAdding(false);
      toast.success("Business location added");
    },
    onError: () =>
      toast.error(
        "Could not add this location. Check its details and try again.",
      ),
  });
  function submitLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    create.mutate({
      projectId,
      country: "US",
      name: formText(data, "name"),
      address: formText(data, "address"),
      city: formText(data, "city"),
      region: formText(data, "region"),
      postcode: formText(data, "postcode"),
      phone: formText(data, "phone"),
      website: formText(data, "website"),
      primaryCategory: formText(data, "primaryCategory"),
      latitude: Number(formText(data, "latitude")),
      longitude: Number(formText(data, "longitude")),
    });
  }
  return (
    <div className="space-y-5">
      <section
        className="rounded-xl border bg-card p-5"
        aria-labelledby="locations-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="locations-heading" className="font-semibold">
              Business locations
            </h2>
            <p className="text-sm text-muted-foreground">
              Add the canonical details used for future citation checks.
            </p>
          </div>
          <Button
            size="sm"
            className="min-h-11"
            onClick={() => setAdding((value) => !value)}
            aria-expanded={adding}
          >
            {adding ? "Cancel" : "Add location"}
          </Button>
        </div>
        {adding && (
          <form
            onSubmit={submitLocation}
            className="mt-5 grid gap-4 border-t pt-5 sm:grid-cols-2"
          >
            {fields.map(({ key, label, placeholder }) => (
              <label key={key} className="space-y-1 text-sm font-medium">
                {label}
                <Input
                  name={key}
                  placeholder={placeholder}
                  required
                  type={
                    key === "latitude" || key === "longitude"
                      ? "number"
                      : key === "website"
                        ? "url"
                        : key === "phone"
                          ? "tel"
                          : "text"
                  }
                  step={
                    key === "latitude" || key === "longitude"
                      ? "any"
                      : undefined
                  }
                />
              </label>
            ))}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={create.isPending}>
                Save location
              </Button>
            </div>
          </form>
        )}
        <QueryState
          query={locations}
          errorFallback="Could not load business locations"
        >
          {(items) =>
            items.length === 0 ? (
              <p className="mt-5 border-t pt-5 text-sm text-muted-foreground">
                No locations yet. Add one to see the directory registry.
              </p>
            ) : (
              <label className="mt-5 block max-w-sm space-y-1 text-sm font-medium">
                Location
                <select
                  className="h-11 w-full rounded-lg border bg-background px-3"
                  value={activeId}
                  onChange={(event) => setLocationId(event.target.value)}
                >
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — {item.city}, {item.region}
                    </option>
                  ))}
                </select>
              </label>
            )
          }
        </QueryState>
      </section>
      {activeId && (
        <section
          className="rounded-xl border bg-card"
          aria-labelledby="directories-heading"
        >
          <div className="p-5">
            <h2 id="directories-heading" className="font-semibold">
              US citation directories
            </h2>
            <p className="text-sm text-muted-foreground">
              Manual URLs are pending until a future evidence check verifies the
              listing. No directory is marked live from a URL alone.
            </p>
          </div>
          <QueryState
            query={directories}
            errorFallback="Could not load citation directories"
          >
            {(rows) => (
              <div>
                <table className="block w-full border-collapse text-left text-sm md:table">
                  <thead className="hidden border-y bg-muted/40 text-muted-foreground md:table-header-group">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Directory
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Type
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Cost
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3 font-medium">
                        Listing / claim
                      </th>
                    </tr>
                  </thead>
                  <tbody className="block divide-y md:table-row-group">
                    {rows.map((row) => (
                      <DirectoryRow
                        key={row.id}
                        row={row}
                        projectId={projectId}
                        locationId={activeId}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </QueryState>
        </section>
      )}
    </div>
  );
}

type DirectoryRowData = Awaited<
  ReturnType<typeof listCitationDirectories>
>[number];
function DirectoryRow({
  row,
  projectId,
  locationId,
}: {
  row: DirectoryRowData;
  projectId: string;
  locationId: string;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const save = useMutation({
    mutationFn: (data: {
      status: "pending" | "ignored";
      listingUrl: string | null;
    }) =>
      setCitationManualState({
        data: { projectId, locationId, directoryId: row.id, ...data },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["citations", projectId, "directories", locationId],
      });
      setEditing(false);
      toast.success("Directory updated");
    },
    onError: () => toast.error("Could not save the directory details."),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save.mutate({
      status: data.get("status") === "ignored" ? "ignored" : "pending",
      listingUrl: formText(data, "listingUrl").trim() || null,
    });
  }
  return (
    <tr className="block space-y-3 p-5 align-top md:table-row md:space-y-0 md:p-0">
      <th
        scope="row"
        className="block font-medium md:table-cell md:px-5 md:py-4"
      >
        {row.name}
      </th>
      <td className="block md:table-cell md:px-5 md:py-4">
        <span className="font-medium text-muted-foreground md:hidden">
          Type:{" "}
        </span>
        {row.directoryType}
      </td>
      <td className="block capitalize md:table-cell md:px-5 md:py-4">
        <span className="font-medium text-muted-foreground md:hidden">
          Cost:{" "}
        </span>
        {row.costType}
      </td>
      <td className="block capitalize md:table-cell md:px-5 md:py-4">
        <span className="font-medium text-muted-foreground md:hidden">
          Status:{" "}
        </span>
        {row.status}
      </td>
      <td className="block space-y-1 md:table-cell md:px-5 md:py-4">
        {row.listingUrl && (
          <a
            className="flex min-h-11 items-center break-all text-primary underline"
            href={row.listingUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open supplied listing
          </a>
        )}
        <a
          className="flex min-h-11 items-center text-primary underline"
          href={row.claimUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Create or claim
        </a>
        <button
          type="button"
          className="min-h-11 text-primary underline"
          onClick={() => setEditing((value) => !value)}
          aria-expanded={editing}
        >
          {editing ? "Cancel edit" : "Edit manual details"}
        </button>
        {editing && (
          <form onSubmit={submit} className="space-y-2">
            <label className="block space-y-1">
              Listing URL
              <Input
                name="listingUrl"
                type="url"
                defaultValue={row.listingUrl ?? ""}
                placeholder={`https://${row.domain}/...`}
              />
            </label>
            <label className="block space-y-1">
              Manual state
              <select
                name="status"
                defaultValue={row.status === "ignored" ? "ignored" : "pending"}
                className="h-11 w-full rounded-lg border bg-background px-3"
              >
                <option value="pending">Pending</option>
                <option value="ignored">Ignored</option>
              </select>
            </label>
            <Button
              size="sm"
              className="min-h-11"
              type="submit"
              disabled={save.isPending}
            >
              Save
            </Button>
          </form>
        )}
      </td>
    </tr>
  );
}
