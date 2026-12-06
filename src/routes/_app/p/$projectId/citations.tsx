import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/client/components/PageHeader";
import { pageHead } from "@/client/lib/pageHead";
import { CitationPage } from "@/client/features/citations/CitationPage";

export const Route = createFileRoute("/_app/p/$projectId/citations")({
  head: () => pageHead("Citations"),
  component: CitationsRoute,
});
function CitationsRoute() {
  const { projectId } = Route.useParams();
  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:py-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <PageHeader
          title="Citations"
          description="Track your business details across US directories"
        />
        <CitationPage projectId={projectId} />
      </div>
    </div>
  );
}
