import { createFileRoute } from "@tanstack/react-router";
import {
  CommandBlock,
  helpLinkClassName,
  SecretHelpPage,
} from "@/client/features/help/SecretHelpPage";
import { pageHead } from "@/client/lib/pageHead";

const DATAFORSEO_API_ACCESS_URL = "https://app.dataforseo.com/api-access";
const MONID_KEYS_URL = "https://app.monid.ai/access/api-keys";

export const Route = createFileRoute("/_app/help/dataforseo-api-key")({
  head: () => pageHead("DataForSEO API key"),
  component: DataforseoApiKeyHelpPage,
});

function DataforseoApiKeyHelpPage() {
  const requestStep = (
    <li>
      Go to{" "}
      <a
        className={helpLinkClassName}
        href={DATAFORSEO_API_ACCESS_URL}
        target="_blank"
        rel="noreferrer"
      >
        DataForSEO API Access
      </a>{" "}
      and request API credentials by email.
    </li>
  );
  const encodeStep = (
    <li>
      Base64 encode your DataForSEO login and API password in this format:
      <CommandBlock command="printf '%s' 'YOUR_LOGIN:YOUR_PASSWORD' | base64" />
    </li>
  );
  return (
    <SecretHelpPage
      title="Set up your DataForSEO API key"
      everyAppTitle="Set up Monid"
      intro={
        <>
          OpenSEO needs the <code>DATAFORSEO_API_KEY</code> secret before
          keyword, domain, and SEO data workflows can run.
        </>
      }
      everyAppIntro="OpenSEO runs its DataForSEO tools through Monid. The Every App gateway holds one Monid key and never exposes it to this app."
      secretName="DATAFORSEO_API_KEY"
      steps={
        <>
          {requestStep}
          {encodeStep}
          <li>
            Save the output as the <code>DATAFORSEO_API_KEY</code> secret in
            your environment.
          </li>
        </>
      }
      everyAppSteps={
        <>
          <li>
            Create or copy a key from{" "}
            <a
              className={helpLinkClassName}
              href={MONID_KEYS_URL}
              target="_blank"
              rel="noreferrer"
            >
              Monid API keys
            </a>
            .
          </li>
          <li>
            An owner or admin registers the <code>monid</code> provider on the
            Every App gateway for <code>api.monid.ai</code>, using bearer auth
            from <code>MONID_API_KEY</code>.
          </li>
          <li>Approve OpenSEO&apos;s write access to Monid when prompted.</li>
          <li>Reload OpenSEO: it uses Monid on its next SEO request.</li>
        </>
      }
      dashboardPasteStep="Paste the base64 value from the terminal command above and save."
      terminalPromptHint={
        <>
          Use the base64 value of <code>login:password</code> when prompted.
        </>
      }
    />
  );
}
